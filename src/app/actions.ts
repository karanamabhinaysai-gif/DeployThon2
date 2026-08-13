"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";

import { prisma } from "@/lib/db";
import { regenerateDeals } from "@/lib/deals";
import { ORDER_STATUSES } from "@/lib/kitchen";
import { applyDiscount } from "@/lib/pricing";
import { getCurrentStudent, STUDENT_COOKIE } from "@/lib/session";
import { minuteToDate, parseTimetableCsv } from "@/lib/timetable";

export type ActionResult = { ok: boolean; message: string };

export async function selectStudent(formData: FormData): Promise<void> {
  const studentId = String(formData.get("studentId") ?? "");
  if (studentId) cookies().set(STUDENT_COOKIE, studentId, { path: "/", maxAge: 60 * 60 * 24 * 90 });
  revalidatePath("/");
  revalidatePath("/timetable");
}

export async function uploadTimetable(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const student = await getCurrentStudent();
  if (!student) return { ok: false, message: "No student is selected." };

  const file = formData.get("file");
  const pasted = String(formData.get("csv") ?? "");
  const csv = file instanceof File && file.size > 0 ? await file.text() : pasted;
  if (!csv.trim()) return { ok: false, message: "Upload a CSV file or paste timetable rows." };

  const { classes, errors } = parseTimetableCsv(csv);
  if (classes.length === 0) {
    return { ok: false, message: errors[0] ?? "No classes could be read from that file." };
  }

  await prisma.$transaction([
    prisma.classSession.deleteMany({ where: { studentId: student.id } }),
    prisma.classSession.createMany({
      data: classes.map((c) => ({ ...c, studentId: student.id })),
    }),
  ]);

  revalidatePath("/");
  revalidatePath("/timetable");
  const skipped = errors.length > 0 ? ` ${errors.length} row(s) skipped.` : "";
  return { ok: true, message: `Imported ${classes.length} classes.${skipped}` };
}

const orderSchema = z.object({
  pickupMinute: z.coerce.number().int().min(0).max(24 * 60),
  courseContext: z.string().optional(),
  items: z.record(z.coerce.number().int().min(0).max(20)),
});

export async function placeOrder(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const student = await getCurrentStudent();
  if (!student) return { ok: false, message: "No student is selected." };

  const items: Record<string, number> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith("qty_")) items[key.slice(4)] = Number(value);
  }
  const parsed = orderSchema.safeParse({
    pickupMinute: formData.get("pickupMinute"),
    courseContext: formData.get("courseContext") ?? undefined,
    items,
  });
  if (!parsed.success) return { ok: false, message: "Pick a valid pickup slot and quantities." };

  const wanted = Object.entries(parsed.data.items).filter(([, qty]) => qty > 0);
  if (wanted.length === 0) return { ok: false, message: "Add at least one item to your order." };

  const now = new Date();
  const menuItems = await prisma.menuItem.findMany({
    where: { id: { in: wanted.map(([id]) => id) }, available: true },
    include: { deals: { where: { expiresAt: { gt: now }, portionsLeft: { gt: 0 } } } },
  });
  if (menuItems.length !== wanted.length) return { ok: false, message: "Some items are no longer available." };

  const lines = wanted.map(([menuItemId, quantity]) => {
    const item = menuItems.find((m) => m.id === menuItemId)!;
    const deal = item.deals[0] ?? null;
    const claimable = deal ? Math.min(quantity, deal.portionsLeft) : 0;
    const unitPriceCents = claimable > 0 ? applyDiscount(item.priceCents, deal!.discountBps) : item.priceCents;
    return { item, deal, quantity, claimable, unitPriceCents, dealReason: claimable > 0 ? deal!.reason : null };
  });

  const totalCents = lines.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0);
  const pickupAt = minuteToDate(parsed.data.pickupMinute, now);

  await prisma.$transaction(async (tx) => {
    await tx.order.create({
      data: {
        studentId: student.id,
        pickupAt,
        courseContext: parsed.data.courseContext || null,
        totalCents,
        items: {
          create: lines.map((line) => ({
            menuItemId: line.item.id,
            quantity: line.quantity,
            unitPriceCents: line.unitPriceCents,
            dealReason: line.dealReason,
          })),
        },
      },
    });
    for (const line of lines) {
      if (line.claimable > 0 && line.deal) {
        await tx.deal.update({
          where: { id: line.deal.id },
          data: { portionsLeft: { decrement: line.claimable } },
        });
      }
    }
  });

  revalidatePath("/");
  revalidatePath("/deals");
  revalidatePath("/staff");
  return { ok: true, message: `Order placed for pickup — ${lines.length} item(s).` };
}

export async function tagIngredientExpiry(formData: FormData): Promise<void> {
  const ingredientId = String(formData.get("ingredientId") ?? "");
  const hours = Number(formData.get("hours") ?? 0);
  if (!ingredientId || !Number.isFinite(hours)) return;
  await prisma.ingredient.update({
    where: { id: ingredientId },
    data: { expiresAt: new Date(Date.now() + hours * 3_600_000) },
  });
  await regenerateDeals();
  revalidatePath("/staff");
  revalidatePath("/deals");
  revalidatePath("/");
}

export async function refreshDeals(): Promise<void> {
  await regenerateDeals();
  revalidatePath("/staff");
  revalidatePath("/deals");
  revalidatePath("/");
}

export async function advanceOrder(formData: FormData): Promise<void> {
  const orderId = String(formData.get("orderId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!orderId || !(ORDER_STATUSES as readonly string[]).includes(status)) return;
  await prisma.order.update({ where: { id: orderId }, data: { status } });
  revalidatePath("/staff");
  revalidatePath("/");
}

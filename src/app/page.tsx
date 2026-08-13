import Link from "next/link";

import { OrderForm, type MenuCard } from "@/components/OrderForm";
import { prisma } from "@/lib/db";
import { pricedMenu } from "@/lib/deals";
import { estimatedWaitMinutes, isStation, stationLoads, type QueuedWork } from "@/lib/kitchen";
import { formatCents } from "@/lib/pricing";
import { getCurrentStudent } from "@/lib/session";
import { buildPickupSlots, formatMinutes } from "@/lib/timetable";

export const dynamic = "force-dynamic";

export default async function OrderPage() {
  const now = new Date();
  const student = await getCurrentStudent();
  if (!student) {
    return <p>No students found. Run `npm run db:seed` to load demo data.</p>;
  }

  const [classes, menu, pendingItems, myOrders] = await Promise.all([
    prisma.classSession.findMany({ where: { studentId: student.id } }),
    pricedMenu(now),
    prisma.orderItem.findMany({
      where: { order: { status: { in: ["QUEUED", "PREPARING"] } } },
      include: { menuItem: true, order: true },
    }),
    prisma.order.findMany({
      where: { studentId: student.id, status: { in: ["QUEUED", "PREPARING", "READY"] } },
      include: { items: { include: { menuItem: true } } },
      orderBy: { pickupAt: "asc" },
    }),
  ]);

  const work: QueuedWork[] = pendingItems
    .filter((item) => isStation(item.menuItem.station))
    .map((item) => ({
      station: item.menuItem.station as QueuedWork["station"],
      prepMinutes: item.menuItem.prepMinutes,
      quantity: item.quantity,
      pickupAt: item.order.pickupAt,
    }));
  const loads = stationLoads(work, now);

  const cards: MenuCard[] = menu.map((item) => ({
    id: item.id,
    name: item.name,
    description: item.description,
    station: item.station,
    priceCents: item.priceCents,
    basePriceCents: item.basePriceCents,
    waitMinutes: isStation(item.station)
      ? estimatedWaitMinutes(loads, item.station, item.prepMinutes)
      : item.prepMinutes,
    deal: item.deal
      ? { reason: item.deal.reason, discountBps: item.deal.discountBps, portionsLeft: item.deal.portionsLeft }
      : null,
  }));

  const fastestWait = cards.reduce((min, card) => Math.min(min, card.waitMinutes), Number.POSITIVE_INFINITY);
  const slots = buildPickupSlots(classes, now, Number.isFinite(fastestWait) ? fastestWait : 5);
  const nowMinute = now.getHours() * 60 + now.getMinutes();

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-2xl font-semibold">Order around your classes</h1>
        <p className="mt-1 text-stone-600">
          {slots.length > 0 ? (
            <>
              Next free window: <strong>{slots[0].label}</strong>. Prices already include today&apos;s rescue
              discounts.
            </>
          ) : (
            <>
              No upcoming class break today.{" "}
              <Link href="/timetable" className="text-orange-600 underline">
                Upload your timetable
              </Link>{" "}
              to get pickup slots that match your schedule.
            </>
          )}
        </p>
      </section>

      {myOrders.length > 0 && (
        <section className="rounded-lg border border-stone-200 bg-white p-4">
          <h2 className="font-semibold">Your orders</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {myOrders.map((order) => (
              <li key={order.id} className="flex flex-wrap justify-between gap-2">
                <span>
                  {order.items.map((item) => `${item.quantity}× ${item.menuItem.name}`).join(", ")}
                  {order.courseContext && <span className="text-stone-500"> · after {order.courseContext}</span>}
                </span>
                <span className="text-stone-600">
                  {order.status} · pickup{" "}
                  {formatMinutes(order.pickupAt.getHours() * 60 + order.pickupAt.getMinutes())} ·{" "}
                  {formatCents(order.totalCents)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <OrderForm items={cards} slots={slots} nowMinute={nowMinute} />
    </div>
  );
}

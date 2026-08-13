import { prisma } from "@/lib/db";
import { applyDiscount, expiryDiscountBps, hoursBetween } from "@/lib/pricing";

export type GeneratedDeal = {
  menuItemId: string;
  menuItemName: string;
  reason: string;
  discountBps: number;
  portionsLeft: number;
  expiresAt: Date;
};

/** How many portions we push at once for a single expiring ingredient. */
const PORTIONS_PER_DEAL = 6;

/**
 * Looks at ingredients expiring within the window and creates a discounted deal for
 * every menu item that uses them, so the stock is sold instead of binned. Existing
 * live deals for the same item are refreshed rather than duplicated.
 */
export async function regenerateDeals(now = new Date(), windowHours = 48): Promise<GeneratedDeal[]> {
  const horizon = new Date(now.getTime() + windowHours * 3_600_000);
  const expiring = await prisma.ingredient.findMany({
    where: { expiresAt: { not: null, gt: now, lte: horizon }, quantity: { gt: 0 } },
    include: { menuItems: { include: { menuItem: true } } },
  });

  const best = new Map<string, GeneratedDeal>();
  for (const ingredient of expiring) {
    if (!ingredient.expiresAt) continue;
    const hours = hoursBetween(now, ingredient.expiresAt);
    const discountBps = expiryDiscountBps(hours);
    if (discountBps === 0) continue;
    for (const link of ingredient.menuItems) {
      if (!link.menuItem.available) continue;
      const candidate: GeneratedDeal = {
        menuItemId: link.menuItemId,
        menuItemName: link.menuItem.name,
        reason: `Uses ${ingredient.name} expiring in ${Math.max(1, Math.round(hours))}h`,
        discountBps,
        portionsLeft: PORTIONS_PER_DEAL,
        expiresAt: ingredient.expiresAt,
      };
      const current = best.get(link.menuItemId);
      if (!current || candidate.discountBps > current.discountBps) best.set(link.menuItemId, candidate);
    }
  }

  await prisma.deal.deleteMany({ where: { OR: [{ expiresAt: { lte: now } }, { portionsLeft: { lte: 0 } }] } });

  const deals = [...best.values()];
  for (const deal of deals) {
    const existing = await prisma.deal.findFirst({ where: { menuItemId: deal.menuItemId } });
    if (existing) {
      await prisma.deal.update({
        where: { id: existing.id },
        data: { reason: deal.reason, discountBps: deal.discountBps, expiresAt: deal.expiresAt },
      });
    } else {
      await prisma.deal.create({
        data: {
          menuItemId: deal.menuItemId,
          reason: deal.reason,
          discountBps: deal.discountBps,
          portionsLeft: deal.portionsLeft,
          expiresAt: deal.expiresAt,
        },
      });
    }
  }
  return deals;
}

export type PricedMenuItem = {
  id: string;
  name: string;
  description: string;
  station: string;
  prepMinutes: number;
  basePriceCents: number;
  priceCents: number;
  deal: { reason: string; discountBps: number; portionsLeft: number; expiresAt: Date } | null;
};

export async function pricedMenu(now = new Date()): Promise<PricedMenuItem[]> {
  const items = await prisma.menuItem.findMany({
    where: { available: true },
    include: { deals: { where: { expiresAt: { gt: now }, portionsLeft: { gt: 0 } } } },
    orderBy: { name: "asc" },
  });
  return items.map((item) => {
    const deal = item.deals[0] ?? null;
    return {
      id: item.id,
      name: item.name,
      description: item.description,
      station: item.station,
      prepMinutes: item.prepMinutes,
      basePriceCents: item.priceCents,
      priceCents: deal ? applyDiscount(item.priceCents, deal.discountBps) : item.priceCents,
      deal: deal
        ? {
            reason: deal.reason,
            discountBps: deal.discountBps,
            portionsLeft: deal.portionsLeft,
            expiresAt: deal.expiresAt,
          }
        : null,
    };
  });
}

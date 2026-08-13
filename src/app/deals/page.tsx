import Link from "next/link";

import { refreshDeals } from "@/app/actions";
import { prisma } from "@/lib/db";
import { applyDiscount, discountLabel, formatCents, hoursBetween } from "@/lib/pricing";

export const dynamic = "force-dynamic";

export default async function DealsPage() {
  const now = new Date();
  const deals = await prisma.deal.findMany({
    where: { expiresAt: { gt: now }, portionsLeft: { gt: 0 } },
    include: { menuItem: true },
    orderBy: { expiresAt: "asc" },
  });

  const wastedIfUnsold = deals.reduce(
    (sum, deal) => sum + deal.menuItem.priceCents * deal.portionsLeft,
    0,
  );

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Rescue deals</h1>
          <p className="mt-1 text-stone-600">
            Dishes made from ingredients that expire today or tomorrow. The closer to expiry, the deeper the
            discount — {formatCents(wastedIfUnsold)} of stock is on the line right now.
          </p>
        </div>
        <form action={refreshDeals}>
          <button type="submit" className="rounded border border-stone-300 px-3 py-2 text-sm hover:bg-stone-100">
            Refresh deals
          </button>
        </form>
      </section>

      {deals.length === 0 ? (
        <p className="rounded-lg border border-dashed border-stone-300 p-6 text-center text-stone-500">
          Nothing near expiry. Staff can tag ingredients on the{" "}
          <Link href="/staff" className="text-orange-600 underline">
            kitchen page
          </Link>
          .
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {deals.map((deal) => {
            const hours = hoursBetween(now, deal.expiresAt);
            const price = applyDiscount(deal.menuItem.priceCents, deal.discountBps);
            const lastChance = hours <= 2;
            return (
              <li
                key={deal.id}
                className={`rounded-lg border bg-white p-4 ${lastChance ? "border-red-300" : "border-stone-200"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-medium">{deal.menuItem.name}</h2>
                  <span className="rounded bg-emerald-100 px-2 py-0.5 text-sm font-medium text-emerald-800">
                    {discountLabel(deal.discountBps)}
                  </span>
                </div>
                <p className="mt-1 text-sm text-stone-600">{deal.menuItem.description}</p>
                <p className="mt-2 text-sm text-stone-500">{deal.reason}</p>
                <p className="mt-1 text-sm">
                  <span className="font-semibold">{formatCents(price)}</span>{" "}
                  <span className="text-stone-400 line-through">{formatCents(deal.menuItem.priceCents)}</span>{" "}
                  · {deal.portionsLeft} portions left
                </p>
                {lastChance && (
                  <p className="mt-2 rounded bg-red-50 p-2 text-sm text-red-700">
                    Last chance — expires in under {Math.max(1, Math.ceil(hours))}h.
                  </p>
                )}
                <Link href="/" className="mt-3 inline-block text-sm text-orange-600 underline">
                  Add from the menu
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

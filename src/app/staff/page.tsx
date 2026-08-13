import { advanceOrder, refreshDeals, tagIngredientExpiry } from "@/app/actions";
import { prisma } from "@/lib/db";
import { isStation, prioritise, stationLoads, type QueuedWork } from "@/lib/kitchen";
import { formatCents, hoursBetween } from "@/lib/pricing";
import { formatMinutes } from "@/lib/timetable";

export const dynamic = "force-dynamic";

const EXPIRY_CHOICES = [2, 6, 12, 24, 48];

export default async function StaffPage() {
  const now = new Date();
  const [orders, ingredients] = await Promise.all([
    prisma.order.findMany({
      where: { status: { in: ["QUEUED", "PREPARING", "READY"] } },
      include: { items: { include: { menuItem: true } }, student: true },
      orderBy: { pickupAt: "asc" },
    }),
    prisma.ingredient.findMany({ orderBy: { name: "asc" } }),
  ]);

  const work: QueuedWork[] = orders.flatMap((order) =>
    order.items
      .filter((item) => isStation(item.menuItem.station))
      .map((item) => ({
        station: item.menuItem.station as QueuedWork["station"],
        prepMinutes: item.menuItem.prepMinutes,
        quantity: item.quantity,
        pickupAt: order.pickupAt,
      })),
  );
  const loads = stationLoads(work, now);

  const queue = prioritise(
    orders.map((order) => ({
      order,
      pickupAt: order.pickupAt,
      prepMinutes: order.items.reduce(
        (max, item) => Math.max(max, item.menuItem.prepMinutes),
        0,
      ),
    })),
    now,
  );

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-2xl font-semibold">Kitchen pulse</h1>
        <p className="mt-1 text-stone-600">
          Station backlog, orders ordered by how soon a class break needs them, and ingredient expiry
          tagging that drives the rescue deals.
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-4">
        {loads.map((load) => (
          <div key={load.station} className="rounded-lg border border-stone-200 bg-white p-4">
            <h2 className="text-sm uppercase tracking-wide text-stone-500">{load.station}</h2>
            <p className="mt-1 text-2xl font-semibold">{load.ordersAhead}</p>
            <p className="text-sm text-stone-600">portions ahead · ~{load.backlogMinutes} min backlog</p>
          </div>
        ))}
      </section>

      <section>
        <h2 className="font-semibold">Order queue</h2>
        {queue.length === 0 ? (
          <p className="mt-2 rounded-lg border border-dashed border-stone-300 p-6 text-center text-stone-500">
            No open orders.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {queue.map(({ order }) => {
              const minutesToPickup = Math.round((order.pickupAt.getTime() - now.getTime()) / 60000);
              const urgent = minutesToPickup <= 10;
              return (
                <li
                  key={order.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-white p-4 ${
                    urgent ? "border-red-300" : "border-stone-200"
                  }`}
                >
                  <div>
                    <p className="font-medium">
                      {order.items.map((item) => `${item.quantity}× ${item.menuItem.name}`).join(", ")}
                    </p>
                    <p className="text-sm text-stone-500">
                      {order.student.name} · pickup{" "}
                      {formatMinutes(order.pickupAt.getHours() * 60 + order.pickupAt.getMinutes())} (
                      {minutesToPickup} min)
                      {order.courseContext ? ` · after ${order.courseContext}` : ""} ·{" "}
                      {formatCents(order.totalCents)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-stone-100 px-2 py-1 text-xs uppercase text-stone-600">
                      {order.status}
                    </span>
                    {order.status !== "COLLECTED" && (
                      <form action={advanceOrder}>
                        <input type="hidden" name="orderId" value={order.id} />
                        <input
                          type="hidden"
                          name="status"
                          value={
                            order.status === "QUEUED"
                              ? "PREPARING"
                              : order.status === "PREPARING"
                                ? "READY"
                                : "COLLECTED"
                          }
                        />
                        <button
                          type="submit"
                          className="rounded bg-stone-900 px-3 py-1 text-sm text-white hover:bg-stone-700"
                        >
                          Mark{" "}
                          {order.status === "QUEUED"
                            ? "preparing"
                            : order.status === "PREPARING"
                              ? "ready"
                              : "collected"}
                        </button>
                      </form>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Inventory &amp; expiry</h2>
          <form action={refreshDeals}>
            <button type="submit" className="rounded border border-stone-300 px-3 py-2 text-sm hover:bg-stone-100">
              Regenerate rescue deals
            </button>
          </form>
        </div>
        <ul className="mt-2 space-y-2">
          {ingredients.map((ingredient) => {
            const hours = ingredient.expiresAt ? hoursBetween(now, ingredient.expiresAt) : null;
            return (
              <li
                key={ingredient.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 bg-white p-4"
              >
                <div>
                  <p className="font-medium">{ingredient.name}</p>
                  <p className="text-sm text-stone-500">
                    {ingredient.quantity} {ingredient.unit} ·{" "}
                    {hours === null
                      ? "no expiry set"
                      : hours <= 0
                        ? "expired"
                        : `expires in ${Math.max(1, Math.round(hours))}h`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-stone-500">Expires in</span>
                  {EXPIRY_CHOICES.map((choice) => (
                    <form key={choice} action={tagIngredientExpiry}>
                      <input type="hidden" name="ingredientId" value={ingredient.id} />
                      <input type="hidden" name="hours" value={choice} />
                      <button
                        type="submit"
                        className="rounded border border-stone-300 px-2 py-1 hover:bg-stone-100"
                      >
                        {choice}h
                      </button>
                    </form>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

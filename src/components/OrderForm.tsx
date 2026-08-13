"use client";

import { useMemo, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";

import { placeOrder, type ActionResult } from "@/app/actions";
import { discountLabel, formatCents } from "@/lib/pricing";
import { formatMinutes, type PickupSlot } from "@/lib/timetable";

export type MenuCard = {
  id: string;
  name: string;
  description: string;
  station: string;
  priceCents: number;
  basePriceCents: number;
  waitMinutes: number;
  deal: { reason: string; discountBps: number; portionsLeft: number } | null;
};

const initialState: ActionResult = { ok: false, message: "" };

function SubmitButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className="rounded bg-orange-600 px-4 py-2 font-medium text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-stone-300"
    >
      {pending ? "Placing order…" : "Place order"}
    </button>
  );
}

export function OrderForm({
  items,
  slots,
  nowMinute,
}: {
  items: MenuCard[];
  slots: PickupSlot[];
  nowMinute: number;
}) {
  const [state, formAction] = useFormState(placeOrder, initialState);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [slotIndex, setSlotIndex] = useState(0);
  const slot = slots[slotIndex];

  const total = useMemo(
    () =>
      items.reduce((sum, item) => sum + (quantities[item.id] ?? 0) * item.priceCents, 0),
    [items, quantities],
  );
  const readyMinute = useMemo(() => {
    const longest = items
      .filter((item) => (quantities[item.id] ?? 0) > 0)
      .reduce((max, item) => Math.max(max, item.waitMinutes), 0);
    return nowMinute + longest;
  }, [items, quantities, nowMinute]);

  const setQuantity = (id: string, next: number) =>
    setQuantities((current) => ({ ...current, [id]: Math.max(0, Math.min(20, next)) }));

  const fitsSlot = (item: MenuCard) => !slot || nowMinute + item.waitMinutes <= slot.breakEndMinute;
  const orderFitsSlot = !slot || readyMinute <= slot.breakEndMinute;

  return (
    <form action={formAction} className="grid gap-6 lg:grid-cols-[2fr,1fr]">
      <div className="space-y-3">
        {items.map((item) => {
          const quantity = quantities[item.id] ?? 0;
          return (
            <div
              key={item.id}
              className="flex items-start gap-4 rounded-lg border border-stone-200 bg-white p-4"
            >
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-medium">{item.name}</h3>
                  <span className="rounded bg-stone-100 px-2 py-0.5 text-xs uppercase text-stone-500">
                    {item.station}
                  </span>
                  {item.deal && (
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                      {discountLabel(item.deal.discountBps)} · {item.deal.reason}
                    </span>
                  )}
                  {!fitsSlot(item) && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
                      Won&apos;t be ready before this break ends
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-stone-600">{item.description}</p>
                <p className="mt-1 text-sm text-stone-500">
                  Ready in ~{item.waitMinutes} min (includes current {item.station.toLowerCase()} queue)
                </p>
              </div>
              <div className="text-right">
                <div className="font-medium">
                  {formatCents(item.priceCents)}
                  {item.deal && (
                    <span className="ml-2 text-sm text-stone-400 line-through">
                      {formatCents(item.basePriceCents)}
                    </span>
                  )}
                </div>
                <div className="mt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    aria-label={`Remove one ${item.name}`}
                    onClick={() => setQuantity(item.id, quantity - 1)}
                    className="h-8 w-8 rounded border border-stone-300 text-lg leading-none"
                  >
                    −
                  </button>
                  <span aria-live="polite" className="w-6 text-center">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label={`Add one ${item.name}`}
                    onClick={() => setQuantity(item.id, quantity + 1)}
                    className="h-8 w-8 rounded border border-stone-300 text-lg leading-none"
                  >
                    +
                  </button>
                </div>
                <input type="hidden" name={`qty_${item.id}`} value={quantity} />
              </div>
            </div>
          );
        })}
      </div>

      <aside className="h-fit space-y-4 rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="font-semibold">Pickup slot</h2>
        {slots.length === 0 ? (
          <p className="text-sm text-stone-600">
            No class breaks left today. Upload your timetable to get schedule-aware slots.
          </p>
        ) : (
          <div className="space-y-2">
            {slots.map((option, index) => (
              <label
                key={option.label}
                className={`flex cursor-pointer gap-2 rounded border p-2 text-sm ${
                  index === slotIndex ? "border-orange-500 bg-orange-50" : "border-stone-200"
                }`}
              >
                <input
                  type="radio"
                  name="slot"
                  checked={index === slotIndex}
                  onChange={() => setSlotIndex(index)}
                  className="mt-1"
                />
                <span>
                  <span className="block font-medium">{option.label}</span>
                  <span className="text-stone-500">
                    {option.minutesUntilBreak > 0
                      ? `Starts in ${option.minutesUntilBreak} min`
                      : "Happening now"}
                  </span>
                </span>
              </label>
            ))}
          </div>
        )}

        <input type="hidden" name="pickupMinute" value={slot ? Math.max(slot.pickupMinute, readyMinute) : readyMinute} />
        <input type="hidden" name="courseContext" value={slot?.afterCourse ?? ""} />

        <dl className="space-y-1 border-t border-stone-200 pt-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-stone-500">Ready by</dt>
            <dd>{formatMinutes(readyMinute)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-stone-500">Total</dt>
            <dd className="font-semibold">{formatCents(total)}</dd>
          </div>
        </dl>

        {!orderFitsSlot && (
          <p className="rounded bg-amber-50 p-2 text-sm text-amber-800">
            This order finishes after your break ends. Drop the slowest item or pick a later slot.
          </p>
        )}
        {state.message && (
          <p className={`rounded p-2 text-sm ${state.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
            {state.message}
          </p>
        )}
        <SubmitButton disabled={total === 0} />
      </aside>
    </form>
  );
}

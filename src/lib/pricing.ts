export const BPS = 10_000;

/**
 * Discount for an ingredient that is approaching expiry. The closer to expiry,
 * the deeper the discount, so stock clears before it is thrown away.
 */
export function expiryDiscountBps(hoursToExpiry: number): number {
  if (hoursToExpiry <= 0) return 0;
  if (hoursToExpiry <= 2) return 6000;
  if (hoursToExpiry <= 6) return 4000;
  if (hoursToExpiry <= 12) return 3000;
  if (hoursToExpiry <= 24) return 2000;
  if (hoursToExpiry <= 48) return 1000;
  return 0;
}

export function hoursBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / 3_600_000;
}

export function applyDiscount(priceCents: number, discountBps: number): number {
  const discounted = Math.round((priceCents * (BPS - discountBps)) / BPS);
  // Never sell below a token amount, and always round to a clean 5 cents.
  return Math.max(50, Math.round(discounted / 5) * 5);
}

export function formatCents(cents: number): string {
  return `₹${(cents / 100).toFixed(2)}`;
}

export function discountLabel(discountBps: number): string {
  return `${Math.round((discountBps / BPS) * 100)}% off`;
}

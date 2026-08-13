import assert from "node:assert/strict";
import { test } from "node:test";

import { applyDiscount, expiryDiscountBps } from "./pricing";

test("discount deepens as expiry approaches", () => {
  const tiers = [72, 48, 24, 12, 6, 2].map(expiryDiscountBps);
  assert.deepEqual(tiers, [0, 1000, 2000, 3000, 4000, 6000]);
  for (let i = 1; i < tiers.length; i++) assert.ok(tiers[i] >= tiers[i - 1]);
});

test("expired stock is not discounted, it is gone", () => {
  assert.equal(expiryDiscountBps(0), 0);
  assert.equal(expiryDiscountBps(-3), 0);
});

test("discounted prices round to 5 cents and keep a floor", () => {
  assert.equal(applyDiscount(14000, 3000), 9800);
  assert.equal(applyDiscount(13300, 6000), 5320);
  assert.equal(applyDiscount(100, 6000), 50);
});

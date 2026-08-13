import assert from "node:assert/strict";
import { test } from "node:test";

import { estimatedWaitMinutes, prioritise, stationLoads, type QueuedWork } from "./kitchen";

const now = new Date(2026, 7, 17, 10, 0, 0, 0);
const inMinutes = (minutes: number) => new Date(now.getTime() + minutes * 60000);

const work: QueuedWork[] = [
  { station: "GRILL", prepMinutes: 10, quantity: 4, pickupAt: inMinutes(20) },
  { station: "GRILL", prepMinutes: 10, quantity: 2, pickupAt: inMinutes(-30) },
  { station: "FRYER", prepMinutes: 6, quantity: 2, pickupAt: inMinutes(15) },
];

test("backlog counts only pending work and accounts for parallel cooking", () => {
  const loads = stationLoads(work, now);
  assert.deepEqual(
    loads.map((l) => [l.station, l.ordersAhead, l.backlogMinutes]),
    [
      ["GRILL", 4, 20],
      ["FRYER", 2, 6],
      ["COLD", 0, 0],
      ["BEVERAGE", 0, 0],
    ],
  );
});

test("wait for a new item includes the station backlog", () => {
  const loads = stationLoads(work, now);
  assert.equal(estimatedWaitMinutes(loads, "GRILL", 9), 29);
  assert.equal(estimatedWaitMinutes(loads, "COLD", 4), 4);
});

test("orders closest to missing their pickup are cooked first", () => {
  const queue = [
    { id: "relaxed", pickupAt: inMinutes(60), prepMinutes: 5 },
    { id: "tight", pickupAt: inMinutes(12), prepMinutes: 11 },
    { id: "soon", pickupAt: inMinutes(20), prepMinutes: 5 },
  ];
  assert.deepEqual(prioritise(queue, now).map((o) => o.id), ["tight", "soon", "relaxed"]);
});

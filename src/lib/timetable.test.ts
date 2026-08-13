import assert from "node:assert/strict";
import { test } from "node:test";

import { buildPickupSlots, findBreaks, parseTimeToMinutes, parseTimetableCsv } from "./timetable";

test("parses common time formats", () => {
  assert.equal(parseTimeToMinutes("09:00"), 540);
  assert.equal(parseTimeToMinutes("9.00"), 540);
  assert.equal(parseTimeToMinutes("0900"), 540);
  assert.equal(parseTimeToMinutes("2:15 PM"), 855);
  assert.equal(parseTimeToMinutes("12:00 AM"), 0);
  assert.equal(parseTimeToMinutes("nonsense"), null);
});

test("parses a timetable csv and reports bad rows", () => {
  const { classes, errors } = parseTimetableCsv(
    [
      "course_code,title,day,start,end,location",
      "cs101,Intro to Computing,Mon,09:00,09:50,LT-1",
      "MA201,Linear Algebra,Tue,11:00,10:00,LT-3",
      "BIOL202,Cell Biology Lab,Wednesday,2:00 PM,3:30 PM,Lab-2",
    ].join("\n"),
  );
  assert.equal(classes.length, 2);
  assert.deepEqual(
    classes.map((c) => [c.courseCode, c.dayOfWeek, c.startMinute, c.endMinute]),
    [
      ["CS101", 1, 540, 590],
      ["BIOL202", 3, 840, 930],
    ],
  );
  assert.equal(errors.length, 1);
});

test("rejects a csv without the required columns", () => {
  const { classes, errors } = parseTimetableCsv("a,b\n1,2");
  assert.equal(classes.length, 0);
  assert.equal(errors.length, 1);
});

const monday = [
  { courseCode: "CS101", dayOfWeek: 1, startMinute: 540, endMinute: 590 },
  { courseCode: "MA201", dayOfWeek: 1, startMinute: 660, endMinute: 710 },
  { courseCode: "BIOL202", dayOfWeek: 1, startMinute: 840, endMinute: 930 },
];

test("finds gaps between consecutive classes", () => {
  const breaks = findBreaks(monday, 1);
  assert.deepEqual(
    breaks.map((b) => [b.afterCourse, b.beforeCourse, b.startMinute, b.endMinute]),
    [
      ["CS101", "MA201", 590, 660],
      ["MA201", "BIOL202", 710, 840],
      ["BIOL202", null, 930, 1080],
    ],
  );
});

test("ignores gaps too short to collect food in", () => {
  const backToBack = [
    { courseCode: "A", dayOfWeek: 1, startMinute: 540, endMinute: 590 },
    { courseCode: "B", dayOfWeek: 1, startMinute: 595, endMinute: 650 },
  ];
  assert.deepEqual(findBreaks(backToBack, 1).map((b) => b.afterCourse), ["B"]);
});

/** 2026-08-17 is a Monday. */
const at = (hour: number, minute: number) => new Date(2026, 7, 17, hour, minute, 0, 0);

test("offers only breaks that are still reachable today", () => {
  const slots = buildPickupSlots(monday, at(12, 0), 10);
  assert.deepEqual(slots.map((s) => s.afterCourse), ["MA201", "BIOL202"]);
});

test("pickup is never earlier than the break or than the kitchen can manage", () => {
  const [slot] = buildPickupSlots(monday, at(9, 30), 10);
  assert.equal(slot.afterCourse, "CS101");
  assert.equal(slot.pickupMinute, 590);

  const [rushed] = buildPickupSlots(monday, at(10, 40), 15);
  assert.equal(rushed.afterCourse, "CS101");
  assert.equal(rushed.pickupMinute, 655);
});

test("drops a break the kitchen cannot deliver into", () => {
  const slots = buildPickupSlots(monday, at(10, 55), 20);
  assert.deepEqual(slots.map((s) => s.afterCourse), ["MA201", "BIOL202"]);
});

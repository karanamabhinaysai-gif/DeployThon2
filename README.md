# QuickBite

Campus canteen ordering built around two ideas that generic food apps miss:

1. **Class-schedule-aware ordering** — students upload their timetable, and QuickBite only offers pickup
   slots that fall in a real gap between lectures *and* that the kitchen can actually hit given the current
   station backlog.
2. **Waste-to-value marketplace** — staff tag ingredients that are close to expiry, and QuickBite
   automatically discounts every dish that uses them, deepening the discount as expiry approaches.

## Stack

Next.js 14 (App Router, server actions), TypeScript, Tailwind, Prisma + SQLite.

## Getting started

```bash
npm install
cp .env.example .env
npm run db:migrate   # creates prisma/dev.db
npm run db:seed      # demo menu, ingredients, timetable
npm run dev          # http://localhost:3000
```

## Pages

| Route        | Who      | What                                                                        |
| ------------ | -------- | --------------------------------------------------------------------------- |
| `/`          | Student  | Menu with live per-item wait times, break-aware pickup slots, rescue pricing |
| `/timetable` | Student  | CSV timetable import and the free windows derived from it                    |
| `/deals`     | Student  | Rescue deals, sorted by how soon the stock expires                           |
| `/staff`     | Canteen  | Station backlog, deadline-ordered order queue, ingredient expiry tagging     |

## Timetable CSV

Header columns: `course_code, title, day, start, end, location` (`title` and `location` optional). Days
accept `Mon`/`Monday`/`1`; times accept `09:00`, `9.00`, `0900` or `9:00 AM`. A sample lives in
[`samples/timetable.csv`](samples/timetable.csv). Importing replaces the student's existing timetable.

## How the two features work

**Pickup slots** (`src/lib/timetable.ts`) — classes for the current weekday are sorted, gaps of at least
10 minutes become breaks, and each break becomes a slot only if `now + prep + station backlog` still lands
inside it. The order form flags individual items that would overrun the break.

**Kitchen load** (`src/lib/kitchen.ts`) — pending order items are grouped per station; backlog is total prep
minutes divided by that station's parallelism, so a grill with four burgers ahead pushes every new grill item
back. The staff queue sorts by slack (`time until pickup − prep time`), so the order closest to missing a
class break is cooked first.

**Rescue pricing** (`src/lib/pricing.ts`, `src/lib/deals.ts`) — an ingredient expiring within 48h maps to a
discount tier (10% at 48h up to 60% under 2h). Every available dish using that ingredient gets a deal at the
deepest applicable tier, with a fixed portion pool that is decremented as orders claim it.

## Checks

```bash
npm test        # unit tests for schedule, kitchen load and pricing logic
npm run lint
npm run typecheck
npm run build
```

## Not in this MVP

Course-based group ordering with bill splitting, professor-endorsed nutrition tags, real authentication and
payments, and live push to the student view (the staff dashboard is refresh-based).

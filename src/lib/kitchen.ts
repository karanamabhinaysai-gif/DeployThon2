export const STATIONS = ["GRILL", "FRYER", "COLD", "BEVERAGE"] as const;
export type Station = (typeof STATIONS)[number];

export const ORDER_STATUSES = ["QUEUED", "PREPARING", "READY", "COLLECTED", "CANCELLED"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export function isStation(value: string): value is Station {
  return (STATIONS as readonly string[]).includes(value);
}

export type QueuedWork = {
  station: Station;
  prepMinutes: number;
  quantity: number;
  pickupAt: Date;
};

export type StationLoad = {
  station: Station;
  ordersAhead: number;
  backlogMinutes: number;
};

/** How many parallel portions a station can work on at once. */
const STATION_PARALLELISM: Record<Station, number> = {
  GRILL: 2,
  FRYER: 2,
  COLD: 3,
  BEVERAGE: 4,
};

/**
 * Backlog per station, counting only work that is still due (pickup in the future).
 * Backlog is prep work divided by how much the station can do in parallel.
 */
export function stationLoads(work: QueuedWork[], now: Date): StationLoad[] {
  return STATIONS.map<StationLoad>((station) => {
    const pending = work.filter((w) => w.station === station && w.pickupAt.getTime() >= now.getTime());
    const prepMinutes = pending.reduce((sum, w) => sum + w.prepMinutes * w.quantity, 0);
    return {
      station,
      ordersAhead: pending.reduce((sum, w) => sum + w.quantity, 0),
      backlogMinutes: Math.round(prepMinutes / STATION_PARALLELISM[station]),
    };
  });
}

/** Wait for a new item at a station: its own prep time plus the current backlog. */
export function estimatedWaitMinutes(
  loads: StationLoad[],
  station: Station,
  prepMinutes: number,
): number {
  const load = loads.find((l) => l.station === station);
  return prepMinutes + (load?.backlogMinutes ?? 0);
}

/**
 * Orders the kitchen queue by how soon the food is needed. Items whose pickup is
 * already overdue relative to their prep time come first.
 */
export function prioritise<T extends { pickupAt: Date; prepMinutes: number }>(
  orders: T[],
  now: Date,
): T[] {
  const slack = (o: T) => (o.pickupAt.getTime() - now.getTime()) / 60000 - o.prepMinutes;
  return [...orders].sort((a, b) => slack(a) - slack(b));
}

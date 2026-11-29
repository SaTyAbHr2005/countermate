import { daysBetween } from './dates.js';
import type { Category, Item } from './schema.js';

export type Lane = 'expired' | 'return' | 'clear' | 'reorder' | 'dead' | 'overstock' | 'healthy';

/** Display order on the board: most urgent first. */
export const LANES: Lane[] = [
  'expired',
  'return',
  'clear',
  'reorder',
  'dead',
  'overstock',
  'healthy',
];

/** How close to expiry an item must be before it is considered for clearance. */
const EXPIRY_WINDOW_DAYS: Record<Category, number> = {
  bakery: 2,
  dairy: 3,
  produce: 3,
  grocery: 30,
  pharmacy_otc: 60,
  pharmacy_rx: 90,
  personal_care: 30,
  apparel: 0,
  other: 14,
};

const RX_RETURN_WINDOW_DAYS = 90;
const DEAD_STOCK_DAYS = 30;
const OVERSTOCK_COVER_DAYS = 60;
const REORDER_TARGET_COVER_DAYS = 7;

export interface TriageContext {
  today: string;
  defaultLeadDays: number;
}

export interface TriageResult {
  item: Item;
  lane: Lane;
  /** One line a shop owner can act on. */
  reason: string;
  /** Units sold per day, from the last 7 days. */
  velocity: number;
  daysLeft?: number;
  daysOfCover?: number;
  /** Units that will not sell before they expire (or at all, for dead stock). */
  unitsAtRisk: number;
  /** unitsAtRisk valued at cost, or at selling price when cost is unknown. */
  moneyAtRisk: number;
  reorderQty?: number;
}

const unitValue = (item: Item) => item.costPrice ?? item.sellPrice;
const round2 = (n: number) => Math.round(n * 100) / 100;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Sorts one item into a lane. Rules run in a fixed order and the first match
 * wins; ARCHITECTURE.md explains each threshold.
 */
export function triageItem(item: Item, ctx: TriageContext): TriageResult {
  const velocity = item.soldLast7Days / 7;
  const daysLeft = item.expiryDate ? daysBetween(ctx.today, item.expiryDate) : undefined;
  const daysOfCover = velocity > 0 ? item.qty / velocity : undefined;
  const base = { item, velocity, daysLeft, daysOfCover, unitsAtRisk: 0, moneyAtRisk: 0 };
  const atRisk = (units: number) => ({
    unitsAtRisk: units,
    moneyAtRisk: round2(units * unitValue(item)),
  });

  if (item.qty > 0 && daysLeft !== undefined && daysLeft < 0) {
    return {
      ...base,
      ...atRisk(item.qty),
      lane: 'expired',
      reason: `Expired ${plural(-daysLeft, 'day')} ago. Take it off the shelf.`,
    };
  }

  // The expiry date itself is still a selling day, hence daysLeft + 1.
  const unsoldByExpiry =
    daysLeft === undefined ? 0 : Math.max(0, Math.ceil(item.qty - velocity * (daysLeft + 1)));

  // Prescription medicine is never discounted or advertised. Stock that will
  // not sell in time goes back to the distributor instead.
  if (
    item.category === 'pharmacy_rx' &&
    daysLeft !== undefined &&
    daysLeft <= RX_RETURN_WINDOW_DAYS &&
    unsoldByExpiry > 0
  ) {
    return {
      ...base,
      ...atRisk(unsoldByExpiry),
      lane: 'return',
      reason: `Prescription medicine expiring in ${plural(daysLeft, 'day')}. Return what will not sell to the distributor; never advertise it.`,
    };
  }

  if (
    item.category !== 'pharmacy_rx' &&
    daysLeft !== undefined &&
    daysLeft <= EXPIRY_WINDOW_DAYS[item.category] &&
    unsoldByExpiry > 0
  ) {
    return {
      ...base,
      ...atRisk(unsoldByExpiry),
      lane: 'clear',
      reason: `${unsoldByExpiry} of ${item.qty} will not sell before expiry in ${plural(daysLeft, 'day')}.`,
    };
  }

  const leadDays = item.leadTimeDays ?? ctx.defaultLeadDays;
  if (velocity > 0 && item.qty / velocity < leadDays + 1) {
    const reorderQty = Math.max(
      1,
      Math.ceil(velocity * (leadDays + REORDER_TARGET_COVER_DAYS) - item.qty),
    );
    const cover = Math.floor(item.qty / velocity);
    const left = cover < 1 ? 'Less than a day' : `About ${plural(cover, 'day')}`;
    return {
      ...base,
      lane: 'reorder',
      reorderQty,
      reason:
        item.qty === 0
          ? `Out of stock while selling ${round2(velocity)} a day. Order ${reorderQty}.`
          : `${left} of stock left and restock takes ${plural(leadDays, 'day')}. Order ${reorderQty}.`,
    };
  }

  if (item.qty > 0 && item.soldLast7Days === 0) {
    const idleDays = item.lastSoldDate ? daysBetween(item.lastSoldDate, ctx.today) : undefined;
    if (idleDays === undefined || idleDays >= DEAD_STOCK_DAYS) {
      return {
        ...base,
        ...atRisk(item.qty),
        lane: 'dead',
        reason:
          idleDays === undefined
            ? 'No sales recorded. Bundle it with a fast seller.'
            : `No sale in ${idleDays} days. Bundle it with a fast seller.`,
      };
    }
    return {
      ...base,
      lane: 'overstock',
      reason: `No sales this week; last sold ${plural(idleDays, 'day')} ago.`,
    };
  }

  if (daysOfCover !== undefined && daysOfCover > OVERSTOCK_COVER_DAYS) {
    return {
      ...base,
      lane: 'overstock',
      reason: `${Math.round(daysOfCover)} days of stock at the current pace. Hold off on reordering.`,
    };
  }

  return { ...base, lane: 'healthy', reason: 'Selling at a healthy pace.' };
}

export function triageAll(items: Item[], ctx: TriageContext): TriageResult[] {
  return items.map((item) => triageItem(item, ctx));
}

export interface TriageSummary {
  counts: Record<Lane, number>;
  /** Clearable and dead stock that can still be turned into cash. */
  moneyAtRisk: number;
  /** Already expired: a loss unless the supplier takes it back. */
  writtenOff: number;
  /** Prescription stock to send back to the distributor. */
  toReturn: number;
  /** Up to three items worth acting on first. */
  topActions: TriageResult[];
}

const ACTIONABLE: Lane[] = ['clear', 'reorder', 'dead', 'return'];

/** Rupees at stake: stock that may be lost, or sales a stockout would lose. */
const stake = (r: TriageResult) =>
  r.lane === 'reorder' ? (r.reorderQty ?? 0) * r.item.sellPrice : r.moneyAtRisk;

export function summarize(results: TriageResult[]): TriageSummary {
  const counts = Object.fromEntries(LANES.map((l) => [l, 0])) as Record<Lane, number>;
  let moneyAtRisk = 0;
  let writtenOff = 0;
  let toReturn = 0;
  for (const r of results) {
    counts[r.lane] += 1;
    if (r.lane === 'clear' || r.lane === 'dead') moneyAtRisk += r.moneyAtRisk;
    else if (r.lane === 'expired') writtenOff += r.moneyAtRisk;
    else if (r.lane === 'return') toReturn += r.moneyAtRisk;
  }
  const topActions = results
    .filter((r) => ACTIONABLE.includes(r.lane))
    .sort((a, b) => stake(b) - stake(a))
    .slice(0, 3);
  return {
    counts,
    moneyAtRisk: round2(moneyAtRisk),
    writtenOff: round2(writtenOff),
    toReturn: round2(toReturn),
    topActions,
  };
}

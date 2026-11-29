import { daysBetween } from './dates.js';
import type { Item } from './schema.js';

/**
 * Decision support from a shop's own history: real sales speed from daily
 * stock snapshots, sales trends and what promotions actually recovered.
 */

export interface Snapshot {
  date: string;
  items: Item[];
}

export interface PromotionOutcome {
  unitPrice: number;
  unitsOffered: number;
  soldUnits: number;
}

export interface DailySale {
  date: string;
  sold: number;
}

/** Days of history needed before history replaces the sheet's sales column. */
export const MIN_HISTORY_DAYS = 3;
const VELOCITY_WINDOW = 14;

export const itemKey = (name: string) => name.trim().toLowerCase();

function totals(items: Item[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const item of items)
    map.set(itemKey(item.name), (map.get(itemKey(item.name)) ?? 0) + item.qty);
  return map;
}

/**
 * Units sold per day for each item, from consecutive snapshots. A rise in
 * stock means a delivery arrived, so that day is skipped rather than counted
 * as negative sales. Gaps of several days are spread evenly.
 */
export function dailySales(snapshots: Snapshot[]): Map<string, DailySale[]> {
  const sorted = [...snapshots].sort((a, b) => a.date.localeCompare(b.date));
  const sales = new Map<string, DailySale[]>();
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]!;
    const cur = sorted[i]!;
    const gap = daysBetween(prev.date, cur.date);
    if (gap <= 0) continue;
    const after = totals(cur.items);
    for (const [key, qtyBefore] of totals(prev.items)) {
      const qtyAfter = after.get(key);
      if (qtyAfter === undefined || qtyAfter > qtyBefore) continue;
      const list = sales.get(key) ?? [];
      list.push({ date: cur.date, sold: (qtyBefore - qtyAfter) / gap });
      sales.set(key, list);
    }
  }
  return sales;
}

/** Average units per day over the most recent days of history. */
export function velocityFromHistory(snapshots: Snapshot[]): Map<string, number> {
  const velocity = new Map<string, number>();
  for (const [key, days] of dailySales(snapshots)) {
    if (days.length < MIN_HISTORY_DAYS) continue;
    const recent = days.slice(-VELOCITY_WINDOW);
    velocity.set(key, recent.reduce((s, d) => s + d.sold, 0) / recent.length);
  }
  return velocity;
}

/**
 * Replaces each item's "sold last 7 days" with what the history shows, once
 * there is enough history. Owners then no longer need to track sales by hand.
 */
export function applyHistory(items: Item[], snapshots: Snapshot[]): Item[] {
  const velocity = velocityFromHistory(snapshots);
  return items.map((item) => {
    const v = velocity.get(itemKey(item.name));
    return v === undefined ? item : { ...item, soldLast7Days: Math.round(v * 7 * 10) / 10 };
  });
}

export type TrendDirection = 'up' | 'down' | 'steady' | 'unknown';

export interface Trend {
  direction: TrendDirection;
  /** Percentage change of the last 7 days against the 7 before. */
  changePct?: number;
}

/** Compares the latest week of sales with the week before it. */
export function salesTrend(days: DailySale[]): Trend {
  if (days.length < 10) return { direction: 'unknown' };
  const avg = (list: DailySale[]) => list.reduce((s, d) => s + d.sold, 0) / list.length;
  const recent = avg(days.slice(-7));
  const previous = avg(days.slice(-14, -7));
  if (previous === 0) return recent > 0 ? { direction: 'up' } : { direction: 'steady' };
  const changePct = Math.round(((recent - previous) / previous) * 100);
  const direction = changePct >= 15 ? 'up' : changePct <= -15 ? 'down' : 'steady';
  return { direction, changePct };
}

export interface PromotionSummary {
  sent: number;
  unitsOffered: number;
  unitsSold: number;
  /** Rupees taken in from promoted stock that would otherwise have been at risk. */
  recovered: number;
  /** Share of promoted units that sold, 0 to 100. */
  sellThroughPct: number;
}

export function summarizePromotions(promotions: PromotionOutcome[]): PromotionSummary {
  let unitsOffered = 0;
  let unitsSold = 0;
  let recovered = 0;
  for (const p of promotions) {
    unitsOffered += p.unitsOffered;
    const sold = Math.min(p.soldUnits, p.unitsOffered);
    unitsSold += sold;
    recovered += sold * p.unitPrice;
  }
  return {
    sent: promotions.length,
    unitsOffered,
    unitsSold,
    recovered: Math.round(recovered * 100) / 100,
    sellThroughPct: unitsOffered === 0 ? 0 : Math.round((unitsSold / unitsOffered) * 100),
  };
}

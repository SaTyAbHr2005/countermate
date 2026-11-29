import { addDays, todayIso } from '../core/dates.js';
import type { PromotionOutcome, Snapshot } from '../core/history.js';
import { loadSampleShop, type SampleShopId } from './sampleShops.js';

/**
 * A believable 30 days of history for the demo shops, so trends and
 * history-based sales speed show without signing in.
 *
 * Built backwards from today's sample stock: each earlier day held the next
 * day's stock plus what sold in between. When that climbs past a shelf limit,
 * a delivery is assumed to have arrived instead.
 */

/** Small deterministic generator so the demo looks the same on every visit. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash = (s: string) =>
  [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);

export function sampleHistory(
  id: SampleShopId,
  today: string = todayIso(),
  days = 30,
): { snapshots: Snapshot[]; promotions: PromotionOutcome[] } {
  const { items } = loadSampleShop(id, today);
  const qty = items.map((i) => i.qty);
  const snapshots: Snapshot[] = [{ date: today, items: items.map((i) => ({ ...i })) }];

  for (let back = 1; back < days; back++) {
    const date = addDays(today, -back);
    // Sales between this day and the next; weekends sell more.
    const saleDay = new Date(`${addDays(date, 1)}T00:00:00Z`).getUTCDay();
    const weekend = saleDay === 0 || saleDay === 6 ? 1.3 : 1;
    // Festive months (Diwali season) sell more across the board.
    const month = Number(date.slice(5, 7));
    const season = month === 10 || month === 11 ? 1.2 : month === 3 ? 1.1 : 1;
    items.forEach((item, i) => {
      const perDay = item.soldLast7Days / 7;
      if (perDay === 0) return;
      const rand = seeded(hash(`${item.id}:${date}`));
      // Sales were slightly lower further back, so recent trends point up.
      const drift = 1 - Math.min(back, 400) * 0.0012;
      const sold = Math.max(
        0,
        Math.round(perDay * weekend * season * drift * (0.6 + rand() * 0.8)),
      );
      let earlier = qty[i]! + sold;
      const shelfLimit = Math.max(item.qty, Math.ceil(perDay * 12)) + 5;
      if (earlier > shelfLimit) earlier = Math.max(0, earlier - Math.ceil(perDay * 9));
      qty[i] = earlier;
    });
    snapshots.unshift({ date, items: items.map((item, i) => ({ ...item, qty: qty[i]! })) });
  }

  const promotions: PromotionOutcome[] = [
    { unitPrice: 35, unitsOffered: 14, soldUnits: 11 },
    { unitPrice: 150, unitsOffered: 10, soldUnits: 6 },
    { unitPrice: 70, unitsOffered: 8, soldUnits: 8 },
    { unitPrice: 210, unitsOffered: 6, soldUnits: 2 },
  ];
  return { snapshots, promotions };
}

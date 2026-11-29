import type { Item } from './schema.js';
import type { Lane, TriageResult } from './triage.js';

export interface Offer {
  offerPrice: number;
  discountPct: number;
  /** True when the cost floor, not the discount ladder, set the price. */
  floorApplied: boolean;
}

/** Deeper discounts as expiry gets closer. */
export function discountForDaysLeft(daysLeft: number): number {
  if (daysLeft <= 0) return 40;
  if (daysLeft === 1) return 30;
  if (daysLeft <= 3) return 20;
  if (daysLeft <= 7) return 15;
  return 10;
}

/** Without a known cost, never discount more than this share of the price. */
const MAX_DISCOUNT_WITHOUT_COST = 0.25;
/** On the final selling day, selling at 70% of cost beats a full write-off. */
const LAST_DAY_COST_FLOOR = 0.7;

/**
 * Rounds down to a price a shopkeeper would write on a board: multiples of 5
 * from ₹50, whole rupees below that, but never under the floor.
 */
export function friendlyPrice(price: number, floor: number): number {
  const rounded = price >= 50 ? Math.floor(price / 5) * 5 : Math.floor(price);
  return rounded >= floor ? rounded : Math.ceil(floor);
}

function floorFor(item: Item, daysLeft: number): number {
  if (item.costPrice === undefined) return item.sellPrice * (1 - MAX_DISCOUNT_WITHOUT_COST);
  return daysLeft <= 0 ? item.costPrice * LAST_DAY_COST_FLOOR : item.costPrice;
}

/**
 * Clearance price for an item that will not sell before expiry. Returns null
 * when no discount makes sense, e.g. when cost is already above the price.
 */
export function clearanceOffer(item: Item, daysLeft: number): Offer | null {
  if (item.sellPrice <= 0) return null;
  const floor = floorFor(item, daysLeft);
  if (floor >= item.sellPrice) return null;

  const target = item.sellPrice * (1 - discountForDaysLeft(daysLeft) / 100);
  const offerPrice = friendlyPrice(Math.max(target, floor), floor);
  if (offerPrice >= item.sellPrice) return null;

  return {
    offerPrice,
    discountPct: Math.round(((item.sellPrice - offerPrice) / item.sellPrice) * 100),
    floorApplied: target < floor,
  };
}

/** Pairs that sell together in Indian neighbourhood shops. */
const COMPLEMENTS: [string[], string[]][] = [
  [
    ['bread', 'pav', 'bun'],
    ['butter', 'jam', 'cheese', 'egg'],
  ],
  [
    ['jam', 'butter', 'cheese'],
    ['bread', 'pav'],
  ],
  [
    ['chips', "lay's", 'lays', 'bhujia', 'namkeen', 'kurkure'],
    ['cola', 'coke', 'pepsi', 'sprite', 'soda', 'cold drink', 'thums'],
  ],
  [
    ['oil', 'ghee'],
    ['atta', 'rice', 'dal'],
  ],
  [
    ['cookies', 'biscuit', 'rusk'],
    ['tea', 'milk', 'coffee'],
  ],
  [
    ['cake', 'pastry'],
    ['coffee', 'cold drink', 'cola'],
  ],
  [['shampoo'], ['soap', 'conditioner']],
  [['face wash'], ['cream', 'moisturiser', 'moisturizer']],
  [
    ['vaporub', 'balm'],
    ['honey', 'tea', 'ors'],
  ],
];

/** Partners must be selling and comfortably in stock. */
const PARTNER_LANES: Lane[] = ['healthy', 'overstock'];

function matches(name: string, words: string[]): boolean {
  const lower = name.toLowerCase();
  return words.some((w) => lower.includes(w));
}

/**
 * Picks a fast-selling item to pair with a slow one: a known complement first,
 * then the fastest seller in the same category, then the fastest overall.
 */
export function findBundlePartner(slow: TriageResult, all: TriageResult[]): TriageResult | null {
  const candidates = all
    .filter(
      (r) =>
        r.item.id !== slow.item.id &&
        PARTNER_LANES.includes(r.lane) &&
        r.item.qty > 0 &&
        r.velocity > 0 &&
        r.item.category !== 'pharmacy_rx',
    )
    .sort((a, b) => b.velocity - a.velocity);

  const complementWords = COMPLEMENTS.filter(([from]) => matches(slow.item.name, from)).flatMap(
    ([, to]) => to,
  );
  return (
    candidates.find((r) => matches(r.item.name, complementWords)) ??
    candidates.find((r) => r.item.category === slow.item.category) ??
    candidates[0] ??
    null
  );
}

export interface Bundle {
  slow: Item;
  partner: Item;
  bundlePrice: number;
  saving: number;
}

/**
 * Prices a bundle so the discount comes out of the slow item's margin only.
 * The fast seller is never sold below its own price.
 */
export function bundleOffer(slow: Item, partner: Item): Bundle | null {
  const full = slow.sellPrice + partner.sellPrice;
  const margin = slow.costPrice === undefined ? undefined : slow.sellPrice - slow.costPrice;
  if (margin !== undefined && margin <= 0) return null;

  const discount =
    margin === undefined ? slow.sellPrice * 0.15 : Math.min(margin * 0.8, slow.sellPrice * 0.3);
  const floor =
    (slow.costPrice ?? slow.sellPrice * (1 - MAX_DISCOUNT_WITHOUT_COST)) + partner.sellPrice;
  const bundlePrice = friendlyPrice(full - discount, floor);
  const saving = Math.round((full - bundlePrice) * 100) / 100;
  return saving > 0 ? { slow, partner, bundlePrice, saving } : null;
}

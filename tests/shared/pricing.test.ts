import {
  bundleOffer,
  clearanceOffer,
  discountForDaysLeft,
  findBundlePartner,
  friendlyPrice,
} from '../../shared/core/pricing';
import type { Item } from '../../shared/core/schema';
import { triageAll } from '../../shared/core/triage';
import { loadSampleShop } from '../../shared/data/sampleShops';

const item = (over: Partial<Item>): Item => ({
  id: 'x',
  name: 'Item',
  category: 'grocery',
  qty: 10,
  unit: 'pcs',
  costPrice: 40,
  sellPrice: 50,
  soldLast7Days: 0,
  ...over,
});

describe('discount ladder', () => {
  it('deepens as expiry gets closer', () => {
    expect([10, 5, 3, 1, 0].map(discountForDaysLeft)).toEqual([10, 15, 20, 30, 40]);
  });
});

describe('friendlyPrice', () => {
  it('rounds to multiples of 5 from ₹50 and whole rupees below', () => {
    expect(friendlyPrice(157.3, 0)).toBe(155);
    expect(friendlyPrice(37.9, 0)).toBe(37);
  });

  it('never goes below the floor', () => {
    expect(friendlyPrice(152, 153.2)).toBe(154);
  });
});

describe('clearanceOffer', () => {
  it('applies the ladder when margin allows', () => {
    // 10% off ₹200 with cost ₹100.
    expect(clearanceOffer(item({ costPrice: 100, sellPrice: 200 }), 10)).toEqual({
      offerPrice: 180,
      discountPct: 10,
      floorApplied: false,
    });
  });

  it('never sells below cost before the last day', () => {
    const offer = clearanceOffer(item({ costPrice: 38, sellPrice: 50 }), 1);
    expect(offer!.offerPrice).toBeGreaterThanOrEqual(38);
    expect(offer!.floorApplied).toBe(true);
  });

  it('allows 70% of cost on the final selling day', () => {
    const offer = clearanceOffer(item({ costPrice: 38, sellPrice: 50 }), 0);
    expect(offer!.offerPrice).toBe(30);
    expect(offer!.offerPrice).toBeGreaterThanOrEqual(38 * 0.7);
  });

  it('caps the discount at 25% when cost is unknown', () => {
    const offer = clearanceOffer(item({ costPrice: undefined, sellPrice: 100 }), 0);
    expect(offer!.offerPrice).toBe(75);
  });

  it('offers nothing when cost is at or above the price', () => {
    expect(clearanceOffer(item({ costPrice: 60, sellPrice: 50 }), 5)).toBeNull();
    expect(clearanceOffer(item({ costPrice: 50, sellPrice: 50 }), 5)).toBeNull();
    expect(clearanceOffer(item({ sellPrice: 0, costPrice: 0 }), 1)).toBeNull();
  });
});

describe('bundles', () => {
  const results = triageAll(loadSampleShop('kirana', '2026-11-29').items, {
    today: '2026-11-29',
    defaultLeadDays: 2,
  });
  const byName = (name: string) => results.find((r) => r.item.name.startsWith(name))!;

  it('pairs a slow snack with a cold drink', () => {
    expect(findBundlePartner(byName("Haldiram's"), results)?.item.name).toBe('Coca-Cola 750ml');
  });

  it('never pairs with an item that is running low or a prescription drug', () => {
    const partner = findBundlePartner(byName('Saffola'), results);
    expect(partner?.lane).toMatch(/healthy|overstock/);
  });

  it('returns null when nothing is selling', () => {
    expect(findBundlePartner(byName('Saffola'), [byName('Saffola')])).toBeNull();
  });

  it('takes the discount from the slow item margin only', () => {
    const slow = item({ costPrice: 88, sellPrice: 110 });
    const partner = item({ id: 'p', sellPrice: 40, costPrice: 34 });
    const b = bundleOffer(slow, partner)!;
    expect(b.bundlePrice).toBeGreaterThanOrEqual(88 + 40);
    expect(b.bundlePrice + b.saving).toBe(150);
    expect(b.saving).toBeGreaterThan(0);
  });

  it('refuses a bundle when the slow item has no margin', () => {
    expect(bundleOffer(item({ costPrice: 50, sellPrice: 50 }), item({ id: 'p' }))).toBeNull();
  });
});

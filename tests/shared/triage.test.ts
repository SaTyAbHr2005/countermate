import type { Item } from '../../shared/core/schema';
import { summarize, triageAll, triageItem, type Lane } from '../../shared/core/triage';
import { loadSampleShop } from '../../shared/data/sampleShops';

const TODAY = '2026-11-29';
const ctx = { today: TODAY, defaultLeadDays: 2 };

const item = (over: Partial<Item>): Item => ({
  id: 'x',
  name: 'Test item',
  category: 'grocery',
  qty: 10,
  unit: 'pcs',
  costPrice: 40,
  sellPrice: 50,
  soldLast7Days: 7,
  ...over,
});

describe('triageItem', () => {
  it('flags expired stock and counts all of it as lost', () => {
    const r = triageItem(item({ expiryDate: '2026-11-27', qty: 4 }), ctx);
    expect(r.lane).toBe('expired');
    expect(r.moneyAtRisk).toBe(160);
    expect(r.reason).toContain('2 days ago');
  });

  it('still sells on the expiry date itself', () => {
    const r = triageItem(item({ category: 'bakery', expiryDate: TODAY, qty: 1 }), ctx);
    expect(r.lane).not.toBe('expired');
  });

  it('clears only the units that will not sell before expiry', () => {
    // 3 a day over 2 selling days (today and tomorrow) = 6 sold, 12 left over.
    const r = triageItem(
      item({ category: 'bakery', qty: 18, soldLast7Days: 21, expiryDate: '2026-11-30' }),
      ctx,
    );
    expect(r.lane).toBe('clear');
    expect(r.unitsAtRisk).toBe(12);
    expect(r.moneyAtRisk).toBe(480);
  });

  it('leaves near-expiry stock alone when it will sell out in time', () => {
    const r = triageItem(
      item({ category: 'bakery', qty: 5, soldLast7Days: 28, expiryDate: '2026-11-30' }),
      ctx,
    );
    expect(r.lane).not.toBe('clear');
  });

  it('ignores items outside the category expiry window', () => {
    const r = triageItem(
      item({ category: 'dairy', qty: 30, soldLast7Days: 7, expiryDate: '2026-12-09' }),
      ctx,
    );
    expect(r.lane).not.toBe('clear');
  });

  it('sends prescription medicine back instead of promoting it', () => {
    const r = triageItem(
      item({ category: 'pharmacy_rx', qty: 25, soldLast7Days: 1, expiryDate: '2027-01-28' }),
      ctx,
    );
    expect(r.lane).toBe('return');
    expect(r.reason).toContain('never advertise');
  });

  it('never puts prescription medicine in the clearance lane', () => {
    const r = triageItem(
      item({ category: 'pharmacy_rx', qty: 2, soldLast7Days: 70, expiryDate: '2026-12-01' }),
      ctx,
    );
    expect(r.lane).not.toBe('clear');
    expect(r.lane).not.toBe('return');
  });

  it('reorders fast sellers that will run out before restock arrives', () => {
    const r = triageItem(item({ qty: 6, soldLast7Days: 35 }), ctx);
    expect(r.lane).toBe('reorder');
    // 5 a day for 2 lead days + 7 days of cover, minus 6 in hand.
    expect(r.reorderQty).toBe(39);
  });

  it('uses the item lead time over the shop default', () => {
    expect(triageItem(item({ qty: 20, soldLast7Days: 35, leadTimeDays: 5 }), ctx).lane).toBe(
      'reorder',
    );
    expect(triageItem(item({ qty: 20, soldLast7Days: 35 }), ctx).lane).toBe('healthy');
  });

  it('says less than a day instead of 0 days when stock is nearly gone', () => {
    const r = triageItem(item({ qty: 3, soldLast7Days: 35 }), ctx);
    expect(r.reason).toMatch(/^Less than a day of stock left/);
    expect(triageItem(item({ qty: 6, soldLast7Days: 35 }), ctx).reason).toMatch(/^About 1 day /);
  });

  it('reorders items that are out of stock but selling', () => {
    const r = triageItem(item({ qty: 0, soldLast7Days: 14 }), ctx);
    expect(r.lane).toBe('reorder');
    expect(r.reason).toContain('Out of stock');
  });

  it('treats zero stock and zero sales as healthy, without dividing by zero', () => {
    const r = triageItem(item({ qty: 0, soldLast7Days: 0 }), ctx);
    expect(r.lane).toBe('healthy');
    expect(r.daysOfCover).toBeUndefined();
  });

  it('marks stock with no sale in 30 days as dead', () => {
    const r = triageItem(item({ soldLast7Days: 0, lastSoldDate: '2026-10-15', qty: 9 }), ctx);
    expect(r.lane).toBe('dead');
    expect(r.moneyAtRisk).toBe(360);
  });

  it('marks stock with no recorded sales as dead', () => {
    expect(triageItem(item({ soldLast7Days: 0 }), ctx).lane).toBe('dead');
  });

  it('calls a recent but quiet item overstock, not dead', () => {
    const r = triageItem(item({ soldLast7Days: 0, lastSoldDate: '2026-11-20' }), ctx);
    expect(r.lane).toBe('overstock');
  });

  it('flags more than 60 days of cover as overstock', () => {
    expect(triageItem(item({ qty: 80, soldLast7Days: 8 }), ctx).lane).toBe('overstock');
  });

  it('values risk at selling price when cost is unknown', () => {
    const r = triageItem(item({ costPrice: undefined, soldLast7Days: 0, qty: 2 }), ctx);
    expect(r.moneyAtRisk).toBe(100);
  });
});

describe('sample shops land in the expected lanes', () => {
  const lanesOf = (id: 'kirana' | 'bakery' | 'chemist', lead: number) => {
    const { items } = loadSampleShop(id, TODAY);
    return Object.fromEntries(
      triageAll(items, { today: TODAY, defaultLeadDays: lead }).map((r) => [r.item.name, r.lane]),
    ) as Record<string, Lane>;
  };

  it('kirana', () => {
    expect(lanesOf('kirana', 2)).toMatchObject({
      'Britannia Brown Bread 400g': 'clear',
      'Fresh Paneer 200g': 'clear',
      'Mother Dairy Dahi 400g': 'expired',
      'Kissan Mixed Fruit Jam 500g': 'clear',
      'Parle-G 250g': 'reorder',
      'Maggi Masala Noodles 4-pack': 'reorder',
      'Saffola Gold Oil 1L': 'dead',
      "Haldiram's Aloo Bhujia 400g": 'dead',
      'Tata Salt 1kg': 'overstock',
      'Amul Butter 100g': 'healthy',
      'Coca-Cola 750ml': 'healthy',
    });
  });

  it('chemist', () => {
    expect(lanesOf('chemist', 2)).toMatchObject({
      'Amoxicillin 500mg (strip of 10)': 'return',
      'Crocin Advance (strip of 15)': 'clear',
      'Electral ORS Sachet': 'reorder',
      'Vicks VapoRub 50ml': 'dead',
      'Cetirizine 10mg (strip of 10)': 'healthy',
    });
  });

  it('bakery', () => {
    expect(lanesOf('bakery', 1)).toMatchObject({
      'Milk Bread Loaf': 'clear',
      'Veg Puff': 'reorder',
      'Plum Cake 400g': 'dead',
    });
  });
});

describe('summarize', () => {
  it('totals money by lane and ranks the top three actions', () => {
    const results = triageAll(loadSampleShop('kirana', TODAY).items, ctx);
    const s = summarize(results);
    expect(s.counts.clear).toBe(3);
    expect(s.counts.expired).toBe(1);
    expect(s.writtenOff).toBe(150);
    const expectedAtRisk = results
      .filter((r) => r.lane === 'clear' || r.lane === 'dead')
      .reduce((sum, r) => sum + r.moneyAtRisk, 0);
    expect(s.moneyAtRisk).toBeCloseTo(expectedAtRisk, 2);
    expect(s.topActions).toHaveLength(3);
    expect(s.topActions.every((r) => r.lane !== 'expired' && r.lane !== 'healthy')).toBe(true);
  });

  it('handles an empty shop', () => {
    const s = summarize([]);
    expect(s.moneyAtRisk).toBe(0);
    expect(s.topActions).toEqual([]);
  });
});

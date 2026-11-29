import {
  summarizeSales,
  applyHistory,
  dailySales,
  salesTrend,
  summarizePromotions,
  velocityFromHistory,
  type Snapshot,
} from '../../shared/core/history';
import type { Item } from '../../shared/core/schema';
import { triageAll } from '../../shared/core/triage';
import { sampleHistory } from '../../shared/data/sampleHistory';

const item = (name: string, qty: number): Item => ({
  id: name,
  name,
  category: 'grocery',
  qty,
  unit: 'pcs',
  sellPrice: 10,
  soldLast7Days: 0,
});
const snap = (date: string, qtys: Record<string, number>): Snapshot => ({
  date,
  items: Object.entries(qtys).map(([n, q]) => item(n, q)),
});

describe('dailySales', () => {
  it('counts drops in stock as sales and skips restock days', () => {
    const sales = dailySales([
      snap('2026-11-26', { Milk: 40 }),
      snap('2026-11-27', { Milk: 30 }),
      snap('2026-11-28', { Milk: 60 }), // a delivery arrived
      snap('2026-11-29', { Milk: 52 }),
    ]);
    expect(sales.get('milk')).toEqual([
      { date: '2026-11-27', sold: 10 },
      { date: '2026-11-29', sold: 8 },
    ]);
  });

  it('spreads a multi-day gap evenly and ignores snapshot order', () => {
    const sales = dailySales([snap('2026-11-29', { Rice: 10 }), snap('2026-11-25', { Rice: 30 })]);
    expect(sales.get('rice')).toEqual([{ date: '2026-11-29', sold: 5 }]);
  });

  it('matches names case-insensitively and adds batches together', () => {
    const sales = dailySales([
      { date: '2026-11-28', items: [item('Bread', 5), item('bread ', 5)] },
      { date: '2026-11-29', items: [item('BREAD', 4)] },
    ]);
    expect(sales.get('bread')).toEqual([{ date: '2026-11-29', sold: 6 }]);
  });
});

describe('velocityFromHistory and applyHistory', () => {
  const history = [
    snap('2026-11-25', { Salt: 50, New: 5 }),
    snap('2026-11-26', { Salt: 46, New: 5 }),
    snap('2026-11-27', { Salt: 42 }),
    snap('2026-11-28', { Salt: 38 }),
  ];

  it('needs at least three days before trusting history', () => {
    const v = velocityFromHistory(history);
    expect(v.get('salt')).toBe(4);
    expect(v.has('new')).toBe(false);
  });

  it('replaces the sheet sales figure only for items with enough history', () => {
    const [salt, fresh] = applyHistory(
      [item('Salt', 38), { ...item('Fresh', 3), soldLast7Days: 9 }],
      history,
    );
    expect(salt!.soldLast7Days).toBe(28);
    expect(fresh!.soldLast7Days).toBe(9);
  });
});

describe('salesTrend', () => {
  const days = (values: number[]) => values.map((sold, i) => ({ date: `d${i}`, sold }));

  it('needs ten days of data', () => {
    expect(salesTrend(days([1, 2, 3])).direction).toBe('unknown');
  });

  it('detects rising, falling and steady sales', () => {
    expect(salesTrend(days([...Array(7).fill(4), ...Array(7).fill(6)]))).toEqual({
      direction: 'up',
      changePct: 50,
    });
    expect(salesTrend(days([...Array(7).fill(10), ...Array(7).fill(5)])).direction).toBe('down');
    expect(salesTrend(days([...Array(7).fill(10), ...Array(7).fill(11)])).direction).toBe('steady');
    expect(salesTrend(days([...Array(7).fill(0), ...Array(7).fill(3)])).direction).toBe('up');
  });
});

describe('summarizePromotions', () => {
  it('totals rupees recovered and sell-through, never counting more than was offered', () => {
    expect(
      summarizePromotions([
        { unitPrice: 35, unitsOffered: 10, soldUnits: 8 },
        { unitPrice: 100, unitsOffered: 2, soldUnits: 5 },
      ]),
    ).toEqual({ sent: 2, unitsOffered: 12, unitsSold: 10, recovered: 480, sellThroughPct: 83 });
    expect(summarizePromotions([]).sellThroughPct).toBe(0);
  });
});

describe('sample history', () => {
  const { snapshots } = sampleHistory('kirana', '2026-11-29');

  it('covers 30 days ending today', () => {
    expect(snapshots).toHaveLength(30);
    expect(snapshots.at(-1)!.date).toBe('2026-11-29');
    expect(snapshots[0]!.date).toBe('2026-10-31');
  });

  it('is the same on every visit', () => {
    expect(sampleHistory('kirana', '2026-11-29')).toEqual(sampleHistory('kirana', '2026-11-29'));
  });

  it('gives sales speeds close to the sheet, so triage stays consistent', () => {
    const v = velocityFromHistory(snapshots);
    const parle = v.get('parle-g 250g')!;
    expect(parle).toBeGreaterThan(3);
    expect(parle).toBeLessThan(7);
    expect(v.get('saffola gold oil 1l') ?? 0).toBe(0);

    const lanes = triageAll(applyHistory(snapshots.at(-1)!.items, snapshots), {
      today: '2026-11-29',
      defaultLeadDays: 2,
    }).map((r) => r.lane);
    expect(lanes).toContain('reorder');
    expect(lanes).toContain('dead');
    expect(lanes).toContain('clear');
  });
});

describe('summarizeSales', () => {
  const days = [
    snap('2026-10-30', { tea: 10, rice: 20 }),
    snap('2026-10-31', { tea: 7, rice: 18 }),
    // Rice delivery: stock went up, so it is not a sale.
    snap('2026-11-01', { tea: 5, rice: 30 }),
  ];

  it('turns drops in stock into units and rupees per day and month', () => {
    const s = summarizeSales(days);
    expect(s.days).toEqual([
      { date: '2026-10-31', units: 5, turnover: 50, stockValue: 250 },
      { date: '2026-11-01', units: 2, turnover: 20, stockValue: 350 },
    ]);
    expect(s.months).toEqual([
      { month: '2026-10', units: 5, turnover: 50 },
      { month: '2026-11', units: 2, turnover: 20 },
    ]);
    expect(s.turnover).toBe(70);
    expect(s.top[0]).toEqual({ name: 'tea', units: 5, turnover: 50 });
  });

  it('only counts days from the start of the range', () => {
    expect(summarizeSales(days, '2026-11-01').days.map((d) => d.date)).toEqual(['2026-11-01']);
  });

  it('gives the demo shop a full year with sales in every month', () => {
    const year = summarizeSales(sampleHistory('kirana', '2026-11-29', 366).snapshots);
    expect(year.months).toHaveLength(13);
    expect(year.months.every((m) => m.turnover > 0)).toBe(true);
  });
});

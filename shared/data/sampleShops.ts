import { addDays, todayIso } from '../core/dates.js';
import type { Category, Item, Shop } from '../core/schema.js';

/**
 * Demo shops. Dates are stored as offsets from today so the demo always shows
 * near-expiry stock, whenever it is opened.
 */
interface SampleRow {
  name: string;
  category: Category;
  qty: number;
  unit: string;
  cost: number;
  sell: number;
  sold7: number;
  expiresIn?: number;
  lastSoldDaysAgo?: number;
  lead?: number;
}

export type SampleShopId = 'kirana' | 'bakery' | 'chemist';

interface SampleShop {
  shop: Shop;
  rows: SampleRow[];
}

const SAMPLES: Record<SampleShopId, SampleShop> = {
  kirana: {
    shop: {
      name: 'Laxmi General Store',
      locality: 'Sector 14 market',
      language: 'hi-Latn',
      defaultLeadDays: 2,
    },
    rows: [
      {
        name: 'Britannia Brown Bread 400g',
        category: 'bakery',
        qty: 18,
        unit: 'pkt',
        cost: 38,
        sell: 50,
        sold7: 21,
        expiresIn: 1,
      },
      {
        name: 'Fresh Paneer 200g',
        category: 'dairy',
        qty: 10,
        unit: 'pkt',
        cost: 72,
        sell: 90,
        sold7: 7,
        expiresIn: 2,
      },
      {
        name: 'Mother Dairy Dahi 400g',
        category: 'dairy',
        qty: 5,
        unit: 'cup',
        cost: 30,
        sell: 35,
        sold7: 9,
        expiresIn: -1,
      },
      {
        name: 'Kissan Mixed Fruit Jam 500g',
        category: 'grocery',
        qty: 14,
        unit: 'jar',
        cost: 140,
        sell: 175,
        sold7: 1,
        expiresIn: 20,
      },
      {
        name: 'Parle-G 250g',
        category: 'grocery',
        qty: 6,
        unit: 'pkt',
        cost: 22,
        sell: 25,
        sold7: 35,
        expiresIn: 120,
      },
      {
        name: 'Maggi Masala Noodles 4-pack',
        category: 'grocery',
        qty: 4,
        unit: 'pkt',
        cost: 48,
        sell: 56,
        sold7: 42,
        expiresIn: 200,
      },
      {
        name: 'Saffola Gold Oil 1L',
        category: 'grocery',
        qty: 9,
        unit: 'btl',
        cost: 165,
        sell: 199,
        sold7: 0,
        expiresIn: 150,
        lastSoldDaysAgo: 45,
      },
      {
        name: "Haldiram's Aloo Bhujia 400g",
        category: 'grocery',
        qty: 12,
        unit: 'pkt',
        cost: 88,
        sell: 110,
        sold7: 0,
        expiresIn: 75,
      },
      {
        name: 'Tata Salt 1kg',
        category: 'grocery',
        qty: 80,
        unit: 'pkt',
        cost: 24,
        sell: 28,
        sold7: 8,
      },
      {
        name: 'Amul Butter 100g',
        category: 'dairy',
        qty: 20,
        unit: 'pkt',
        cost: 50,
        sell: 58,
        sold7: 28,
        expiresIn: 25,
      },
      {
        name: 'Coca-Cola 750ml',
        category: 'grocery',
        qty: 24,
        unit: 'btl',
        cost: 34,
        sell: 40,
        sold7: 30,
        expiresIn: 90,
      },
      {
        name: "Lay's Classic Salted 52g",
        category: 'grocery',
        qty: 30,
        unit: 'pkt',
        cost: 16,
        sell: 20,
        sold7: 2,
        expiresIn: 40,
      },
    ],
  },
  bakery: {
    shop: {
      name: 'Sweet Crumb Bakery',
      locality: 'Station Road',
      language: 'en',
      defaultLeadDays: 1,
    },
    rows: [
      {
        name: 'Milk Bread Loaf',
        category: 'bakery',
        qty: 22,
        unit: 'loaf',
        cost: 28,
        sell: 40,
        sold7: 56,
        expiresIn: 1,
      },
      {
        name: 'Pav (pack of 6)',
        category: 'bakery',
        qty: 15,
        unit: 'pkt',
        cost: 18,
        sell: 30,
        sold7: 70,
        expiresIn: 1,
        lead: 0,
      },
      {
        name: 'Chocolate Truffle Pastry',
        category: 'bakery',
        qty: 14,
        unit: 'pc',
        cost: 45,
        sell: 80,
        sold7: 21,
        expiresIn: 2,
      },
      {
        name: 'Black Forest Cake 500g',
        category: 'bakery',
        qty: 3,
        unit: 'pc',
        cost: 260,
        sell: 450,
        sold7: 4,
        expiresIn: 3,
      },
      {
        name: 'Atta Cookies 200g',
        category: 'bakery',
        qty: 40,
        unit: 'box',
        cost: 55,
        sell: 90,
        sold7: 3,
        expiresIn: 30,
      },
      {
        name: 'Veg Puff',
        category: 'bakery',
        qty: 6,
        unit: 'pc',
        cost: 12,
        sell: 25,
        sold7: 60,
        expiresIn: 1,
      },
      {
        name: 'Plum Cake 400g',
        category: 'bakery',
        qty: 18,
        unit: 'pc',
        cost: 150,
        sell: 240,
        sold7: 0,
        expiresIn: 45,
        lastSoldDaysAgo: 34,
      },
    ],
  },
  chemist: {
    shop: {
      name: 'CarePlus Chemist',
      locality: 'Gandhi Chowk',
      language: 'en',
      defaultLeadDays: 2,
    },
    rows: [
      {
        name: 'Amoxicillin 500mg (strip of 10)',
        category: 'pharmacy_rx',
        qty: 25,
        unit: 'strip',
        cost: 62,
        sell: 85,
        sold7: 1,
        expiresIn: 60,
      },
      {
        name: 'Crocin Advance (strip of 15)',
        category: 'pharmacy_otc',
        qty: 40,
        unit: 'strip',
        cost: 22,
        sell: 30,
        sold7: 6,
        expiresIn: 40,
      },
      {
        name: 'Electral ORS Sachet',
        category: 'pharmacy_otc',
        qty: 8,
        unit: 'sachet',
        cost: 18,
        sell: 22,
        sold7: 35,
        expiresIn: 300,
      },
      {
        name: 'Vicks VapoRub 50ml',
        category: 'pharmacy_otc',
        qty: 16,
        unit: 'jar',
        cost: 120,
        sell: 155,
        sold7: 0,
        expiresIn: 400,
        lastSoldDaysAgo: 52,
      },
      {
        name: 'Dettol Antiseptic 250ml',
        category: 'personal_care',
        qty: 12,
        unit: 'btl',
        cost: 140,
        sell: 175,
        sold7: 5,
        expiresIn: 500,
      },
      {
        name: 'Himalaya Neem Face Wash 100ml',
        category: 'personal_care',
        qty: 10,
        unit: 'tube',
        cost: 110,
        sell: 150,
        sold7: 2,
        expiresIn: 25,
      },
      {
        name: 'Cetirizine 10mg (strip of 10)',
        category: 'pharmacy_rx',
        qty: 30,
        unit: 'strip',
        cost: 14,
        sell: 20,
        sold7: 12,
        expiresIn: 365,
      },
    ],
  },
};

export const SAMPLE_SHOP_IDS = Object.keys(SAMPLES) as SampleShopId[];

export function loadSampleShop(
  id: SampleShopId,
  today: string = todayIso(),
): { shop: Shop; items: Item[] } {
  const { shop, rows } = SAMPLES[id];
  const items = rows.map((r, i): Item => ({
    id: `${id}-${i + 1}`,
    name: r.name,
    category: r.category,
    qty: r.qty,
    unit: r.unit,
    costPrice: r.cost,
    sellPrice: r.sell,
    expiryDate: r.expiresIn === undefined ? undefined : addDays(today, r.expiresIn),
    soldLast7Days: r.sold7,
    lastSoldDate: r.lastSoldDaysAgo === undefined ? undefined : addDays(today, -r.lastSoldDaysAgo),
    leadTimeDays: r.lead,
  }));
  return { shop: { ...shop }, items };
}

import { ItemSchema, ShopSchema } from '../../shared/core/schema';
import { loadSampleShop, SAMPLE_SHOP_IDS } from '../../shared/data/sampleShops';

describe('sample shops', () => {
  it.each(SAMPLE_SHOP_IDS)('%s is valid data', (id) => {
    const { shop, items } = loadSampleShop(id, '2026-11-29');
    expect(ShopSchema.safeParse(shop).success).toBe(true);
    for (const item of items) expect(ItemSchema.safeParse(item).success).toBe(true);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });

  it('dates move with today so the demo never goes stale', () => {
    const a = loadSampleShop('kirana', '2026-11-29').items[0];
    const b = loadSampleShop('kirana', '2027-03-01').items[0];
    expect(a?.expiryDate).toBe('2026-11-30');
    expect(b?.expiryDate).toBe('2027-03-02');
  });
});

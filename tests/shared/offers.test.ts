import { buildPromoOffers } from '../../shared/core/offers';
import { PromoRequestSchema } from '../../shared/core/promo';
import { triageAll } from '../../shared/core/triage';
import { loadSampleShop } from '../../shared/data/sampleShops';

const TODAY = '2026-11-29';

describe('buildPromoOffers', () => {
  const kirana = loadSampleShop('kirana', TODAY);
  const results = triageAll(kirana.items, { today: TODAY, defaultLeadDays: 2 });
  const offers = buildPromoOffers(results);

  it('offers clearance prices for near-expiry stock and bundles for dead stock', () => {
    const clearance = offers.filter((o) => o.kind === 'clearance').map((o) => o.id);
    const bundles = offers.filter((o) => o.kind === 'bundle').map((o) => o.id);
    expect(clearance).toHaveLength(3);
    expect(bundles).toHaveLength(2);
  });

  it('never offers expired stock', () => {
    const expired = results.find((r) => r.lane === 'expired')!;
    expect(offers.some((o) => o.id === expired.item.id)).toBe(false);
  });

  it('never promotes prescription medicine', () => {
    const chemist = loadSampleShop('chemist', TODAY);
    const chemistOffers = buildPromoOffers(
      triageAll(chemist.items, { today: TODAY, defaultLeadDays: 2 }),
    );
    const rxIds = chemist.items.filter((i) => i.category === 'pharmacy_rx').map((i) => i.id);
    expect(chemistOffers.some((o) => rxIds.includes(o.id))).toBe(false);
  });

  it('produces a request the API accepts', () => {
    const parsed = PromoRequestSchema.safeParse({
      shop: { name: kirana.shop.name, locality: kirana.shop.locality },
      language: kirana.shop.language,
      offers,
    });
    expect(parsed.success).toBe(true);
  });
});

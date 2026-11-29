import type { PromoRequest } from '../../shared/core/promo';
import { requestPromos } from '../../frontend/src/services/promoClient';

const req: PromoRequest = {
  shop: { name: 'Sweet Crumb Bakery', locality: 'Station Road' },
  language: 'en',
  offers: [
    {
      kind: 'clearance',
      id: 'a',
      itemName: 'Milk Bread',
      unit: 'loaf',
      unitsLeft: 6,
      mrp: 40,
      offerPrice: 28,
      daysLeft: 1,
    },
    {
      kind: 'bundle',
      id: 'b',
      slowName: 'Plum Cake',
      partnerName: 'Milk Bread',
      bundlePrice: 255,
      saving: 25,
    },
  ],
};

describe('requestPromos', () => {
  it('returns server messages in request order', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            messages: [
              { id: 'b', text: 'Cake and bread ₹255', source: 'ai' },
              { id: 'a', text: 'Bread ₹28', source: 'ai' },
            ],
          }),
        ),
    );
    const res = await requestPromos(req, { fetchImpl });
    expect(res.messages.map((m) => m.id)).toEqual(['a', 'b']);
    expect(res.messages[0]).toMatchObject({ text: 'Bread ₹28', source: 'ai' });
  });

  it('fills a missing message with a local template', async () => {
    const fetchImpl = vi.fn(
      async () => new Response(JSON.stringify({ messages: [{ id: 'a', text: 'Bread ₹28' }] })),
    );
    const res = await requestPromos(req, { fetchImpl });
    expect(res.messages[1]).toMatchObject({ id: 'b', source: 'template' });
  });

  it('falls back to templates on server errors, bad JSON and network failures', async () => {
    const cases = [
      vi.fn(async () => new Response('nope', { status: 429 })),
      vi.fn(async () => new Response('not json')),
      vi.fn(async () => {
        throw new TypeError('offline');
      }),
    ];
    for (const fetchImpl of cases) {
      const res = await requestPromos(req, { fetchImpl });
      expect(res.messages.every((m) => m.source === 'template')).toBe(true);
      expect(res.messages[0]!.text).toContain('₹28');
    }
  });
});

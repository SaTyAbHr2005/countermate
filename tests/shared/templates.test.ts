import {
  bundleMessage,
  clearanceMessage,
  reserveMessage,
  rupees,
  supplierOrderMessage,
} from '../../shared/core/templates';

const shop = { shopName: 'Laxmi General Store', locality: 'Sector 14 market' };
const clearance = {
  ...shop,
  itemName: 'Brown Bread',
  unit: 'pkt',
  unitsLeft: 12,
  mrp: 50,
  offerPrice: 38,
  daysLeft: 1,
};

describe('templates', () => {
  it('formats rupees the Indian way', () => {
    expect(rupees(125000)).toBe('₹1,25,000');
    expect(rupees(37.5)).toBe('₹37.5');
  });

  it('writes clearance copy with the exact computed numbers in each language', () => {
    for (const lang of ['en', 'hi', 'hi-Latn'] as const) {
      const text = clearanceMessage(clearance, lang);
      expect(text).toContain('₹38');
      expect(text).toContain('₹50');
      expect(text).toContain('12');
      expect(text).toContain('Laxmi General Store');
    }
    expect(clearanceMessage(clearance, 'en')).toContain('tomorrow');
    expect(clearanceMessage(clearance, 'hi')).toContain('कल');
    expect(clearanceMessage({ ...clearance, daysLeft: 0 }, 'hi-Latn')).toContain('aaj');
  });

  it('falls back to English for languages without a hand-written template', () => {
    expect(clearanceMessage(clearance, 'ta')).toBe(clearanceMessage(clearance, 'en'));
  });

  it('writes bundle, reserve and supplier messages', () => {
    expect(
      bundleMessage(
        { ...shop, slowName: 'Bhujia', partnerName: 'Coca-Cola', bundlePrice: 130, saving: 20 },
        'en',
      ),
    ).toContain('save ₹20');
    expect(reserveMessage('Laxmi General Store', 'Brown Bread', 38, 'hi-Latn')).toContain(
      'rakh dijiye',
    );
    const order = supplierOrderMessage(
      'Laxmi General Store',
      [
        { name: 'Parle-G 250g', qty: 39, unit: 'pkt' },
        { name: 'Maggi 4-pack', qty: 50, unit: 'pkt' },
      ],
      'en',
    );
    expect(order).toBe(
      'Order from Laxmi General Store:\n1. Parle-G 250g: 39 pkt\n2. Maggi 4-pack: 50 pkt\nPlease confirm the delivery time.',
    );
  });
});

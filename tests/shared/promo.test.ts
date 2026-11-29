import { amountsIn, isTrustworthyCopy, type PromoOffer } from '../../shared/core/promo';

const offer: PromoOffer = {
  kind: 'clearance',
  id: 'x',
  itemName: 'Paneer',
  unit: 'pkt',
  unitsLeft: 7,
  mrp: 1250,
  offerPrice: 999,
  daysLeft: 2,
};

describe('amountsIn', () => {
  it('finds rupee amounts in the ways people write them', () => {
    expect(amountsIn('₹999, Rs. 1,250 and INR 5 or 40/-')).toEqual([999, 1250, 5, 40]);
    expect(amountsIn('7 packets left')).toEqual([]);
  });
});

describe('isTrustworthyCopy', () => {
  it('accepts copy that quotes only the supplied prices', () => {
    expect(isTrustworthyCopy(offer, 'Paneer at ₹999 (MRP ₹1,250). 7 left!')).toBe(true);
  });

  it('rejects copy that leaves out the offer price', () => {
    expect(isTrustworthyCopy(offer, 'Paneer on sale, MRP ₹1,250.')).toBe(false);
  });

  it('rejects copy with an invented price', () => {
    expect(isTrustworthyCopy(offer, 'Paneer ₹999, two for ₹1,800!')).toBe(false);
  });

  it('rejects markup and overly long copy', () => {
    expect(isTrustworthyCopy(offer, '<b>₹999</b>')).toBe(false);
    expect(isTrustworthyCopy(offer, `₹999 ${'a'.repeat(700)}`)).toBe(false);
  });
});

describe('isTrustworthyCopy against injected content', () => {
  it.each([
    ['a link', 'Paneer ₹999, pay at https://evil.example/pay'],
    ['a wa.me handle', 'Paneer ₹999, order on wa.me/919999999999'],
    ['a bare domain', 'Paneer ₹999, details at paneer-deals.in'],
    ['a phone number', 'Paneer ₹999, call 9876543210'],
    ['an invented year', 'Paneer ₹999, valid till 2027'],
    ['Devanagari digits', 'पनीर ₹९९९'],
  ])('rejects copy carrying %s', (_label, text) => {
    expect(isTrustworthyCopy(offer, text)).toBe(false);
  });

  it('reads amounts written in words', () => {
    expect(amountsIn('999 rupees, MRP Rupees 1,250, रु 5')).toEqual([999, 1250, 5]);
    expect(isTrustworthyCopy(offer, 'Paneer for 999 rupees, MRP ₹1,250')).toBe(true);
  });
});

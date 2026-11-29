import {
  clampMessage,
  MAX_MESSAGE_LENGTH,
  normalizeIndianMobile,
  whatsappLink,
} from '../../shared/core/whatsapp';

describe('normalizeIndianMobile', () => {
  it.each([
    ['9876543210', '919876543210'],
    ['+91 98765 43210', '919876543210'],
    ['098765-43210', '919876543210'],
    ['91 6123456789', '916123456789'],
  ])('normalizes %s', (raw, expected) => {
    expect(normalizeIndianMobile(raw)).toBe(expected);
  });

  it.each(['12345', '5876543210', '+1 415 555 0100', '', 'call me'])('rejects %j', (raw) => {
    expect(normalizeIndianMobile(raw)).toBeNull();
  });
});

describe('whatsappLink', () => {
  it('encodes the message, including Hindi and the rupee sign', () => {
    const link = whatsappLink('ब्रेड ₹35 & more', '9876543210');
    expect(link.startsWith('https://wa.me/919876543210?text=')).toBe(true);
    expect(decodeURIComponent(link.split('text=')[1]!)).toBe('ब्रेड ₹35 & more');
  });

  it('opens the contact picker when there is no valid number', () => {
    expect(whatsappLink('hi')).toBe('https://wa.me/?text=hi');
    expect(whatsappLink('hi', 'not a number')).toBe('https://wa.me/?text=hi');
  });

  it('caps long messages without splitting characters', () => {
    const long = '₹'.repeat(MAX_MESSAGE_LENGTH + 50);
    const clamped = clampMessage(long);
    expect(Array.from(clamped)).toHaveLength(MAX_MESSAGE_LENGTH);
    expect(clamped.endsWith('…')).toBe(true);
  });
});

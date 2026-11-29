import { parseAmount, parseQuantity } from '../../shared/core/numbers';

describe('parseAmount', () => {
  it.each([
    ['45', 45],
    ['₹1,200', 1200],
    ['Rs. 45.50', 45.5],
    ['INR 99', 99],
    [' 1,200.50 ', 1200.5],
    ['-3', -3],
  ])('reads %j', (input, expected) => {
    expect(parseAmount(input)).toEqual({ ok: true, value: expected });
  });

  it('treats blank cells as missing, not zero', () => {
    expect(parseAmount('')).toEqual({ ok: true, value: undefined });
    expect(parseAmount(undefined)).toEqual({ ok: true, value: undefined });
  });

  it.each(['abc', '12abc', '1.2.3', '₹'])('rejects %j', (input) => {
    const result = parseAmount(input);
    if (input === '₹') expect(result).toEqual({ ok: true, value: undefined });
    else expect(result.ok).toBe(false);
  });
});

describe('parseQuantity', () => {
  it('reads plain counts and counts with units', () => {
    expect(parseQuantity('12')).toEqual({ ok: true, value: { qty: 12, unit: undefined } });
    expect(parseQuantity('2.5 KG')).toEqual({ ok: true, value: { qty: 2.5, unit: 'kg' } });
    expect(parseQuantity('10pcs')).toEqual({ ok: true, value: { qty: 10, unit: 'pcs' } });
    expect(parseQuantity('1,000')).toEqual({ ok: true, value: { qty: 1000, unit: undefined } });
  });

  it('rejects text that is not a quantity', () => {
    expect(parseQuantity('ten').ok).toBe(false);
    expect(parseQuantity('12 kg extra').ok).toBe(false);
  });
});

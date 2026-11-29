export type Parsed<T> = { ok: true; value: T | undefined } | { ok: false };

const CURRENCY = /₹|\brs\.?|\binr\b/gi;

/**
 * Reads a money or count cell such as "₹1,200", "Rs. 45.50" or " 12 ".
 * Blank cells are valid and return undefined; anything else that is not a
 * plain number is rejected.
 */
export function parseAmount(raw: string | undefined): Parsed<number> {
  const s = (raw ?? '').replace(CURRENCY, '').replace(/[,\s]/g, '');
  if (s === '') return { ok: true, value: undefined };
  if (!/^-?\d+(\.\d+)?$/.test(s)) return { ok: false };
  return { ok: true, value: Number(s) };
}

/** Reads a quantity cell that may carry a unit, e.g. "12", "2.5 kg", "10pcs". */
export function parseQuantity(raw: string | undefined): Parsed<{ qty: number; unit?: string }> {
  const s = (raw ?? '').replace(/,/g, '').trim();
  if (s === '') return { ok: true, value: undefined };
  const m = /^(-?\d+(?:\.\d+)?)\s*([a-z]{1,12})?$/i.exec(s);
  if (!m) return { ok: false };
  return { ok: true, value: { qty: Number(m[1]), unit: m[2]?.toLowerCase() } };
}

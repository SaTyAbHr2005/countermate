import { z } from 'zod';
import { LangSchema } from './schema.js';
import { bundleMessage, clearanceMessage } from './templates.js';

/**
 * The contract between the browser and /api/promo. Prices are computed in the
 * browser by the triage and pricing code; the API only writes words around them.
 */

// Built from escapes so no invisible character ends up in the source.
export const SAFE_TEXT = new RegExp(
  String.raw`^[^<>\p{Cc}\p{Co}\p{Cs}\p{Cn}\u200B\u202A-\u202E\u2066-\u2069\uFEFF]*$`,
  'u',
);

const shortText = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    // Plain text only: no angle brackets, control or private-use characters,
    // bidi overrides or zero-width spaces. ZWJ/ZWNJ (U+200C/D) stay allowed
    // because Indic scripts need them.
    .regex(SAFE_TEXT, 'Unsupported characters');

const money = z.number().finite().min(0).max(1_000_000);

export const ClearanceOfferSchema = z.object({
  kind: z.literal('clearance'),
  id: shortText(120),
  itemName: shortText(80),
  unit: shortText(16),
  unitsLeft: z.number().int().min(1).max(100_000),
  mrp: money,
  offerPrice: money,
  daysLeft: z.number().int().min(0).max(365),
});

export const BundleOfferSchema = z.object({
  kind: z.literal('bundle'),
  id: shortText(120),
  slowName: shortText(80),
  partnerName: shortText(80),
  bundlePrice: money,
  saving: money,
});

export const PromoOfferSchema = z.discriminatedUnion('kind', [
  ClearanceOfferSchema,
  BundleOfferSchema,
]);

export const PromoRequestSchema = z
  .object({
    shop: z.object({ name: shortText(60), locality: shortText(60) }),
    language: LangSchema,
    offers: z.array(PromoOfferSchema).min(1).max(20),
  })
  .strict();

export type PromoOffer = z.infer<typeof PromoOfferSchema>;
export type PromoRequest = z.infer<typeof PromoRequestSchema>;

export interface PromoMessage {
  id: string;
  text: string;
  /** "ai" when written by the model, "template" when the built-in copy was used. */
  source: 'ai' | 'template';
}

export interface PromoResponse {
  messages: PromoMessage[];
}

/** The prompt asks for 300 characters; allow some slack for Indic scripts. */
export const MAX_PROMO_TEXT = 400;

export function templateFor(
  offer: PromoOffer,
  req: Pick<PromoRequest, 'shop' | 'language'>,
): string {
  const shop = { shopName: req.shop.name, locality: req.shop.locality };
  return offer.kind === 'clearance'
    ? clearanceMessage({ ...shop, ...offer }, req.language)
    : bundleMessage({ ...shop, ...offer }, req.language);
}

export function templateResponse(req: PromoRequest): PromoResponse {
  return {
    messages: req.offers.map((o) => ({ id: o.id, text: templateFor(o, req), source: 'template' })),
  };
}

function allowedAmounts(offer: PromoOffer): number[] {
  return offer.kind === 'clearance'
    ? [offer.mrp, offer.offerPrice]
    : [offer.bundlePrice, offer.saving];
}

const NUMBER = String.raw`(\d[\d,]*(?:\.\d+)?)`;
const AMOUNT = new RegExp(
  String.raw`(?:₹|\brs\.?|\binr|\brupees?|रु\.?|रुपये)\s*${NUMBER}|${NUMBER}\s*(?:\/-|rupees?\b|रुपये)`,
  'gi',
);

/** Rupee amounts written in a message, e.g. "₹1,250", "Rs. 38", "38/-", "38 rupees". */
export function amountsIn(text: string): number[] {
  const found: number[] = [];
  for (const m of text.matchAll(AMOUNT)) {
    const raw = (m[1] ?? m[2] ?? '').replace(/,/g, '');
    if (raw) found.push(Number(raw));
  }
  return found;
}

/** Links, web addresses and anything shaped like a domain or a wa.me handle. */
const LINK = /https?:|www\.|wa\.me|\b[a-z0-9-]+\.(?:com|in|net|org|io|co|me|ly|xyz|app)\b/i;

/**
 * Accepts model-written copy only if it quotes the offer price, mentions no
 * rupee amount we did not supply, and carries no links, phone numbers or other
 * long numbers. A product name containing instructions cannot smuggle a
 * payment link or a contact number past this check. Anything else falls back
 * to the template.
 */
export function isTrustworthyCopy(offer: PromoOffer, text: string): boolean {
  if (!text || text.length > MAX_PROMO_TEXT || /[<>]/.test(text) || LINK.test(text)) return false;
  // Non-Western digits (e.g. Devanagari) cannot be checked, so they fail safe.
  if (/[०-९০-৯୦-୯௦-௯౦-౯]/.test(text)) {
    return false;
  }
  const allowed = allowedAmounts(offer);
  const amounts = amountsIn(text);
  const mainPrice = offer.kind === 'clearance' ? offer.offerPrice : offer.bundlePrice;
  if (!amounts.includes(mainPrice) || !amounts.every((a) => allowed.includes(a))) return false;

  // Any other number of four or more digits (a phone number, an order id, a
  // year) is not something we asked for.
  const longNumbers = [...text.matchAll(/\d[\d,]{3,}/g)].map((m) => Number(m[0].replace(/,/g, '')));
  return longNumbers.every((n) => allowed.includes(n));
}

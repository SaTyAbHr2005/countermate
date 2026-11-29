import { z } from 'zod';

// No eval-based fast path: the site's CSP forbids eval, and skipping zod's probe keeps the console clean.
z.config({ jitless: true });

export const CATEGORIES = [
  'grocery',
  'bakery',
  'dairy',
  'produce',
  'pharmacy_otc',
  'pharmacy_rx',
  'personal_care',
  'apparel',
  'other',
] as const;

export const LANGUAGES = ['en', 'hi', 'hi-Latn', 'mr', 'bn', 'ta', 'te', 'or'] as const;

/** A yyyy-mm-dd string that is also a real calendar date (no 2026-13-45). */
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected a yyyy-mm-dd date')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
  }, 'Not a real calendar date');

/** Digits with an optional leading +, as typed for an Indian mobile number. */
const phone = z.string().regex(/^\+?\d{8,15}$/, 'Expected a phone number');

export const CategorySchema = z.enum(CATEGORIES);
export const LangSchema = z.enum(LANGUAGES);

export const ItemSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().trim().min(1).max(80),
  category: CategorySchema,
  qty: z.number().finite().min(0).max(1_000_000),
  unit: z.string().trim().min(1).max(16),
  costPrice: z.number().finite().min(0).max(10_000_000).optional(),
  sellPrice: z.number().finite().min(0).max(10_000_000),
  expiryDate: isoDate.optional(),
  soldLast7Days: z.number().finite().min(0).max(1_000_000),
  lastSoldDate: isoDate.optional(),
  leadTimeDays: z.number().int().min(0).max(90).optional(),
});

export const ShopSchema = z.object({
  name: z.string().trim().min(1).max(60),
  locality: z.string().trim().max(60),
  whatsapp: phone.optional(),
  supplierWhatsapp: phone.optional(),
  language: LangSchema,
  defaultLeadDays: z.number().int().min(0).max(90),
});

export type Category = z.infer<typeof CategorySchema>;
export type Lang = z.infer<typeof LangSchema>;
export type Item = z.infer<typeof ItemSchema>;
export type Shop = z.infer<typeof ShopSchema>;

export const LANGUAGE_LABELS: Record<Lang, string> = {
  en: 'English',
  hi: 'हिन्दी (Hindi)',
  'hi-Latn': 'Hinglish',
  mr: 'मराठी (Marathi)',
  bn: 'বাংলা (Bengali)',
  ta: 'தமிழ் (Tamil)',
  te: 'తెలుగు (Telugu)',
  or: 'ଓଡ଼ିଆ (Odia)',
};

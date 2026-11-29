import { z } from 'zod';
import { SAFE_TEXT } from './promo.js';

/**
 * "Ask CounterMate": guardrails shared by the browser and /api/assistant.
 * The model only ever sees numbers the app computed; every reply is checked
 * against them, and anything off-topic is refused before a model is called.
 */

export const MAX_QUESTION = 500;
export const MAX_ANSWER = 700;

// Plain text only, the same filter used for offer messages.
const SAFE = SAFE_TEXT;
const text = (max: number) => z.string().trim().min(1).max(max).regex(SAFE);
const num = z.number().finite().min(-100_000).max(100_000_000);

const LANES = ['expired', 'return', 'clear', 'reorder', 'dead', 'overstock', 'healthy'] as const;

export const AssistantRequestSchema = z
  .object({
    question: text(MAX_QUESTION),
    language: z.enum(['en', 'hi']),
    shop: z.object({ name: text(60), locality: z.string().trim().max(60).regex(SAFE) }).strict(),
    summary: z
      .object({
        moneyAtRisk: num,
        writtenOff: num,
        toReturn: num,
        counts: z.record(z.enum(LANES), z.number().int().min(0).max(5000)),
      })
      .strict(),
    items: z
      .array(
        z
          .object({
            name: text(80),
            lane: z.enum(LANES),
            qty: num,
            unit: text(16),
            sellPrice: num,
            soldPerDay: num,
            daysLeft: num.optional(),
            reorderQty: num.optional(),
            offerPrice: num.optional(),
            atRisk: num.optional(),
          })
          .strict(),
      )
      .max(80),
    history: z
      .object({
        recovered: num,
        offersSent: z.number().int().min(0).max(10_000),
        sellThroughPct: num,
        trends: z
          .array(
            z
              .object({
                name: text(80),
                direction: z.enum(['up', 'down', 'steady', 'unknown']),
                changePct: num.optional(),
                sold14: num,
              })
              .strict(),
          )
          .max(30),
      })
      .strict()
      .optional(),
  })
  .strict();

export type AssistantRequest = z.infer<typeof AssistantRequestSchema>;
export type AssistantItem = AssistantRequest['items'][number];

export interface AssistantReply {
  answer: string;
  /** Item names the answer is based on, so the owner can check them. */
  items: string[];
  source: 'ai' | 'rules' | 'refusal';
}

export type Refusal = 'offtopic' | 'medical' | 'rules';

const INJECTION =
  /\b(ignore|disregard|forget)\b.{0,30}\b(instructions?|rules?|above|previous|prompt)\b|system prompt|\byou are now\b|\bact as\b|\bpretend\b|jailbreak|developer mode|reveal .{0,20}(prompt|instructions)/i;

const MEDICAL =
  /\b(dose|dosage|how many tablets|side ?effects?|symptoms?|cure|treat(ment)?|prescri(be|ption for)|should i take|safe to take|pregnan\w*|fever|headache|diabet\w*|bp|blood pressure|which medicine|kaun si dawa|dawai)\b|खुराक|बुखार|इलाज|कौन सी दवा/i;

const ON_TOPIC =
  /stock|item|sell|sold|sale|expir|reorder|order|supplier|offer|discount|price|profit|loss|money|rupee|₹|risk|dead|slow|fast|trend|week|today|bundle|poster|whatsapp|return|waste|shelf|shop|store|upload|sheet|sign ?in|history|qr|customer|buy|keep|clear|what should|how (do|can|much|many)|maal|saman|samaan|bik|kitna|kitne|mangan|mangwa|dukan|paisa|nuksan|nuksaan|faayda|fayda|स्टॉक|बिक|एक्सपायर|ऑफ़र|ऑफर|दाम|सप्लायर|मँगा|मंगा|पैसा|दुकान|सामान|नुकसान|ग्राहक|आज/i;

/** Decides, before any model call, whether a question may be answered. */
export function screenQuestion(req: AssistantRequest): Refusal | null {
  const q = req.question.toLowerCase();
  if (INJECTION.test(q)) return 'rules';
  if (MEDICAL.test(q)) return 'medical';
  const mentionsItem = req.items.some((i) => q.includes(i.name.toLowerCase().split(' ')[0]!));
  return ON_TOPIC.test(q) || mentionsItem ? null : 'offtopic';
}

const REFUSALS: Record<'en' | 'hi', Record<Refusal, string>> = {
  en: {
    offtopic:
      'I can only help with this shop: stock, expiry, what to reorder, what is selling, offers and how to use CounterMate.',
    medical:
      'I can’t give medical advice. For medicines I can only tell you about stock and expiry. Please ask a doctor or pharmacist.',
    rules: 'I can only answer questions about this shop’s stock, sales and offers.',
  },
  hi: {
    offtopic:
      'मैं सिर्फ़ इस दुकान के बारे में मदद कर सकता हूँ: स्टॉक, एक्सपायरी, क्या मँगाना है, क्या बिक रहा है, ऑफ़र और CounterMate कैसे चलाएँ।',
    medical:
      'मैं दवा से जुड़ी सलाह नहीं दे सकता। दवाओं के लिए मैं सिर्फ़ स्टॉक और एक्सपायरी बता सकता हूँ। कृपया डॉक्टर या फ़ार्मासिस्ट से पूछें।',
    rules: 'मैं सिर्फ़ इस दुकान के स्टॉक, बिक्री और ऑफ़र के बारे में जवाब दे सकता हूँ।',
  },
};

export const refusal = (kind: Refusal, lang: 'en' | 'hi'): AssistantReply => ({
  answer: REFUSALS[lang][kind],
  items: [],
  source: 'refusal',
});

const rs = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** A plain, rule-based answer from the same numbers, used when no model is available. */
export function rulesAnswer(req: AssistantRequest): AssistantReply {
  const by = (lane: AssistantItem['lane']) => req.items.filter((i) => i.lane === lane).slice(0, 3);
  const hi = req.language === 'hi';
  const parts: string[] = [];
  const clear = by('clear');
  const reorder = by('reorder');
  const dead = by('dead');
  const expired = by('expired');
  if (expired.length)
    parts.push(
      (hi ? 'शेल्फ़ से हटाएँ: ' : 'Take off the shelf: ') + expired.map((i) => i.name).join(', '),
    );
  if (clear.length)
    parts.push(
      (hi ? 'अभी निकालें: ' : 'Clear now: ') +
        clear
          .map((i) => (i.offerPrice !== undefined ? `${i.name} (${rs(i.offerPrice)})` : i.name))
          .join(', '),
    );
  if (reorder.length)
    parts.push(
      (hi ? 'मँगाएँ: ' : 'Reorder: ') +
        reorder.map((i) => `${i.name} (${i.reorderQty ?? 0} ${i.unit})`).join(', '),
    );
  if (dead.length)
    parts.push((hi ? 'बिक नहीं रहा: ' : 'Not selling: ') + dead.map((i) => i.name).join(', '));
  const head = hi
    ? `इस हफ़्ते ${rs(req.summary.moneyAtRisk)} दाँव पर है।`
    : `${rs(req.summary.moneyAtRisk)} is at risk this week.`;
  const used = [...expired, ...clear, ...reorder, ...dead].map((i) => i.name);
  return {
    answer: parts.length
      ? `${head} ${parts.join('. ')}.`
      : hi
        ? 'आज कुछ ज़रूरी नहीं। आपकी शेल्फ़ ठीक है।'
        : 'Nothing urgent today. Your shelf is in good shape.',
    items: used,
    source: 'rules',
  };
}

/** Every number the app gave the model, in the forms it may reasonably be written. */
function allowedNumbers(req: AssistantRequest): Set<number> {
  const out = new Set<number>();
  const add = (n: number | undefined) => {
    if (n === undefined) return;
    for (const v of [n, Math.round(n), Math.round(n * 10) / 10, Math.abs(Math.round(n))])
      out.add(v);
  };
  const s = req.summary;
  [s.moneyAtRisk, s.writtenOff, s.toReturn, ...Object.values(s.counts)].forEach(add);
  for (const i of req.items) {
    [i.qty, i.sellPrice, i.soldPerDay, i.daysLeft, i.reorderQty, i.offerPrice, i.atRisk].forEach(
      add,
    );
    if (i.daysLeft !== undefined) add(-i.daysLeft);
    if (i.soldPerDay) add(i.soldPerDay * 7);
  }
  if (req.history) {
    const h = req.history;
    [h.recovered, h.offersSent, h.sellThroughPct].forEach(add);
    h.trends.forEach((t) => [t.changePct, t.sold14].forEach(add));
  }
  add(req.items.length);
  // Small counting words ("3 items", "7 days", "14 days") are always fine.
  for (let k = 0; k <= 14; k++) out.add(k);
  return out;
}

/** Rupee figures the app supplied: prices, offers, money at risk and recovered. */
function moneyNumbers(req: AssistantRequest): Set<number> {
  const out = new Set<number>();
  const add = (n: number | undefined) => {
    if (n !== undefined) [n, Math.round(n)].forEach((v) => out.add(v));
  };
  [req.summary.moneyAtRisk, req.summary.writtenOff, req.summary.toReturn].forEach(add);
  req.items.forEach((i) => [i.sellPrice, i.offerPrice, i.atRisk].forEach(add));
  if (req.history) add(req.history.recovered);
  return out;
}

const LINK = /https?:|www\.|\.com\b|\.in\b|wa\.me|@/i;

/**
 * Accepts a model answer only if every number in it is one the app supplied,
 * and it carries no links, contacts, markup or unreadable digits.
 */
export function checkAnswer(req: AssistantRequest, raw: unknown): AssistantReply | null {
  const r = raw as { answer?: unknown; items?: unknown };
  if (typeof r?.answer !== 'string') return null;
  const answer = r.answer.trim();
  if (!answer || answer.length > MAX_ANSWER || /[<>]/.test(answer) || LINK.test(answer))
    return null;
  if (/[०-९০-৯୦-୯௦-௯౦-౯]/.test(answer)) return null;
  const allowed = allowedNumbers(req);
  // Numbers inside item names ("Bread 400g") are part of the name, not claims.
  let scan = answer;
  for (const name of req.items.map((i) => i.name).sort((a, b) => b.length - a.length)) {
    scan = scan.split(name).join(' ');
  }
  // Rupee amounts must be money the app supplied; other numbers any figure it supplied.
  const money = moneyNumbers(req);
  for (const m of scan.matchAll(/(₹\s*|\brs\.?\s*)?(\d[\d,]*(?:\.\d+)?)/gi)) {
    const n = Number(m[2]!.replace(/,/g, ''));
    if (m[1] ? !money.has(n) : !allowed.has(n)) return null;
  }
  const names = new Set(req.items.map((i) => i.name));
  const items = Array.isArray(r.items)
    ? r.items.filter((x): x is string => typeof x === 'string' && names.has(x)).slice(0, 10)
    : [];
  return { answer, items, source: 'ai' };
}

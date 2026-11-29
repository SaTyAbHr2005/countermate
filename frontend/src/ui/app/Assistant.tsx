import { useEffect, useId, useRef, useState } from 'react';
import { MessageCircleQuestion, Send } from 'lucide-react';
import {
  MAX_QUESTION,
  rulesAnswer,
  type AssistantReply,
  type AssistantRequest,
} from '../../../../shared/core/assistant';
import {
  dailySales,
  itemKey,
  salesTrend,
  summarizePromotions,
} from '../../../../shared/core/history';
import type { PromoOffer } from '../../../../shared/core/promo';
import type { Shop } from '../../../../shared/core/schema';
import type { TriageResult, TriageSummary } from '../../../../shared/core/triage';
import { useLang } from '../i18n';
import type { HistoryData } from './useAccount';
import { Sheet } from './Sheet';

const r1 = (n: number) => Math.round(n * 10) / 10;

/** The compact, computed view of the shop the assistant is allowed to use. */
export function buildContext(
  question: string,
  language: 'en' | 'hi',
  shop: Shop,
  results: TriageResult[],
  summary: TriageSummary,
  offers: Map<string, PromoOffer>,
  history: HistoryData | null,
): AssistantRequest {
  const urgency = ['expired', 'return', 'clear', 'reorder', 'dead', 'overstock', 'healthy'];
  const items = [...results]
    .sort((a, b) => urgency.indexOf(a.lane) - urgency.indexOf(b.lane))
    .slice(0, 80)
    .map((r) => {
      const o = offers.get(r.item.id);
      return {
        name: r.item.name,
        lane: r.lane,
        qty: r.item.qty,
        unit: r.item.unit,
        sellPrice: r.item.sellPrice,
        soldPerDay: r1(r.velocity),
        ...(r.daysLeft !== undefined && { daysLeft: r.daysLeft }),
        ...(r.reorderQty !== undefined && { reorderQty: r.reorderQty }),
        ...(o?.kind === 'clearance' && { offerPrice: o.offerPrice }),
        ...(o?.kind === 'bundle' && { offerPrice: o.bundlePrice }),
        ...(r.moneyAtRisk > 0 && { atRisk: Math.round(r.moneyAtRisk) }),
      };
    });

  let hist: AssistantRequest['history'];
  if (history && history.snapshots.length > 1) {
    const p = summarizePromotions(history.promotions);
    const latest = history.snapshots[history.snapshots.length - 1]!.items;
    const names = new Map(latest.map((i) => [itemKey(i.name), i.name]));
    const trends = [...dailySales(history.snapshots).entries()]
      .map(([k, days]) => ({
        name: names.get(k) ?? k,
        trend: salesTrend(days),
        sold14: days.slice(-14).reduce((s, d) => s + d.sold, 0),
      }))
      .filter((t) => t.sold14 > 0)
      .sort((a, b) => b.sold14 - a.sold14)
      .slice(0, 30)
      .map((t) => ({
        name: t.name.slice(0, 80),
        direction: t.trend.direction,
        ...(t.trend.changePct !== undefined && { changePct: t.trend.changePct }),
        sold14: t.sold14,
      }));
    hist = {
      recovered: p.recovered,
      offersSent: p.sent,
      sellThroughPct: p.sellThroughPct,
      trends,
    };
  }

  return {
    question: question.trim().slice(0, MAX_QUESTION),
    language,
    shop: { name: shop.name, locality: shop.locality },
    summary: {
      moneyAtRisk: Math.round(summary.moneyAtRisk),
      writtenOff: Math.round(summary.writtenOff),
      toReturn: Math.round(summary.toReturn),
      counts: summary.counts,
    },
    items,
    ...(hist && { history: hist }),
  };
}

async function ask(req: AssistantRequest): Promise<AssistantReply> {
  try {
    const res = await fetch('/api/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
      signal: AbortSignal.timeout(20_000),
    });
    if (res.ok) {
      const body = (await res.json()) as Partial<AssistantReply>;
      if (typeof body.answer === 'string') {
        return {
          answer: body.answer,
          items: Array.isArray(body.items) ? body.items.filter((x) => typeof x === 'string') : [],
          source: body.source ?? 'ai',
        };
      }
    }
  } catch {
    /* offline or server down: answer from the rules below */
  }
  return rulesAnswer(req);
}

const COPY = {
  en: {
    ask: 'Ask',
    title: 'Ask CounterMate',
    intro:
      'Ask about this shop’s stock, expiry, reorders, sales or offers. Answers use only your own numbers.',
    label: 'Your question',
    send: 'Ask',
    thinking: 'Looking at your stock…',
    basedOn: 'Based on',
    rules: 'Answered from your stock rules.',
    you: 'You',
    suggestions: [
      'What should I do today?',
      'What should I reorder?',
      'Which items are not selling?',
      'How much did my offers bring back?',
    ],
  },
  hi: {
    ask: 'पूछें',
    title: 'CounterMate से पूछें',
    intro: 'इस दुकान के स्टॉक, एक्सपायरी, ऑर्डर, बिक्री या ऑफ़र के बारे में पूछें। जवाब सिर्फ़ आपके अपने आँकड़ों से।',
    label: 'आपका सवाल',
    send: 'पूछें',
    thinking: 'आपका स्टॉक देख रहे हैं…',
    basedOn: 'इन पर आधारित',
    rules: 'स्टॉक के नियमों से जवाब।',
    you: 'आप',
    suggestions: [
      'आज क्या करना चाहिए?',
      'क्या मँगाना है?',
      'कौन सा सामान नहीं बिक रहा?',
      'ऑफ़र से कितना पैसा आया?',
    ],
  },
} as const;

interface Turn {
  q: string;
  a?: AssistantReply;
}

interface AssistantProps {
  build: (question: string, language: 'en' | 'hi') => AssistantRequest | null;
}

export function Assistant({ build }: AssistantProps) {
  const lang = useLang();
  const c = COPY[lang];
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const busy = turns.length > 0 && !turns[turns.length - 1]!.a;
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' });
  }, [turns]);

  const submit = (question: string) => {
    const q = question.trim();
    const req = q && !busy ? build(q, lang) : null;
    if (!req) return;
    setDraft('');
    setTurns((t) => [...t.slice(-9), { q }]);
    void ask(req).then((a) =>
      setTurns((t) => t.map((turn, i) => (i === t.length - 1 ? { ...turn, a } : turn))),
    );
  };

  return (
    <>
      <button type="button" className="ask-fab" onClick={() => setOpen(true)}>
        <MessageCircleQuestion size={22} strokeWidth={1.75} aria-hidden="true" />
        {c.ask}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={c.title}>
        <p className="src-note">{c.intro}</p>
        <div className="chat" aria-live="polite">
          {turns.map((t, i) => (
            <div key={i} className="chat-turn">
              <p className="chat-q">
                <span className="sr-only">{c.you}: </span>
                {t.q}
              </p>
              {t.a ? (
                <div className="chat-a" data-source={t.a.source}>
                  <p>{t.a.answer}</p>
                  {t.a.items.length > 0 && (
                    <p className="src-note">
                      {c.basedOn}: {t.a.items.join(', ')}
                    </p>
                  )}
                  {t.a.source === 'rules' && <p className="src-note">{c.rules}</p>}
                </div>
              ) : (
                <p className="chat-a" aria-busy="true">
                  {c.thinking}
                </p>
              )}
            </div>
          ))}
          <div ref={end} />
        </div>
        {turns.length === 0 && (
          <div className="chips">
            {c.suggestions.map((s) => (
              <button key={s} type="button" className="chip" onClick={() => submit(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        <form
          className="chat-form"
          onSubmit={(e) => {
            e.preventDefault();
            submit(draft);
          }}
        >
          <label htmlFor={inputId} className="sr-only">
            {c.label}
          </label>
          <input
            id={inputId}
            value={draft}
            maxLength={MAX_QUESTION}
            placeholder={c.suggestions[0]}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={!draft.trim() || busy}>
            <Send size={18} strokeWidth={2} aria-hidden="true" />
            {c.send}
          </button>
        </form>
      </Sheet>
    </>
  );
}

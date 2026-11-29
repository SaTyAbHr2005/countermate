import { useMemo, useState, type ReactNode } from 'react';
import { TrendingDown, TrendingUp, Minus } from 'lucide-react';
import {
  type SalesSummary,
  dailySales,
  itemKey,
  salesTrend,
  summarizePromotions,
  type DailySale,
  type PromotionOutcome,
  type Snapshot,
} from '../../../../shared/core/history';
import { rupees } from '../../../../shared/core/templates';
import type { PromotionRecord } from '../../services/accountClient';
import type { Lane } from '../../../../shared/core/triage';
import { useT } from '../i18n';
import { RiskByLane } from './Charts';
import { SalesOverview } from './SalesOverview';

/** Last 14 days of sales as a small line; the numbers are also given as text. */
function Sparkline({ days }: { days: DailySale[] }) {
  const last = days.slice(-14);
  const max = Math.max(1, ...last.map((d) => d.sold));
  const step = last.length > 1 ? 100 / (last.length - 1) : 0;
  const points = last.map(
    (d, i) => `${(i * step).toFixed(1)},${(28 - (d.sold / max) * 26).toFixed(1)}`,
  );
  return (
    <svg className="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <polyline
        points={points.join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

interface HistoryProps {
  snapshots: Snapshot[];
  promotions: (PromotionOutcome & Partial<PromotionRecord>)[];
  /** Present when the promotions belong to a signed-in shop and can be updated. */
  onSold?: (id: string, sold: number) => Promise<void>;
  /** Today's money at risk per lane, from the live board. */
  riskByLane: Partial<Record<Lane, number>>;
  /** Sales over a chosen period; missing for guests, who get a sign-in prompt instead. */
  loadSales?: (days: number) => Promise<SalesSummary>;
  /** Shown to guests in place of the sales overview. */
  guestPrompt?: ReactNode;
}

export function History({
  snapshots,
  promotions,
  onSold,
  riskByLane,
  loadSales,
  guestPrompt,
}: HistoryProps) {
  const t = useT();
  const summary = summarizePromotions(promotions);

  const rows = useMemo(() => {
    const sales = dailySales(snapshots);
    const latest = snapshots[snapshots.length - 1]?.items ?? [];
    const names = new Map(latest.map((i) => [itemKey(i.name), i.name]));
    return [...sales.entries()]
      .map(([key, days]) => ({
        name: names.get(key) ?? key,
        days,
        total: days.slice(-14).reduce((s, d) => s + d.sold, 0),
        trend: salesTrend(days),
      }))
      .filter((r) => r.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 15);
  }, [snapshots]);

  const top = (
    <>
      {loadSales ? <SalesOverview load={loadSales} /> : guestPrompt}
      <RiskByLane byLane={riskByLane} title={t.chartRisk} />
    </>
  );
  if (snapshots.length < 2) {
    return (
      <>
        {top}
        {loadSales && <p>{t.historyEmpty}</p>}
      </>
    );
  }

  return (
    <>
      {top}
      <section aria-labelledby="h-offers" className="hist-block">
        <h3 id="h-offers">{t.historyOffers}</h3>
        {summary.sent === 0 ? (
          <p>{t.historyNoOffers}</p>
        ) : (
          <p className="hist-big">
            <strong>{rupees(summary.recovered)}</strong> {t.historyRecovered} {summary.sent}{' '}
            {t.historyOffersSent}. {summary.sellThroughPct}% {t.historySellThrough}.
          </p>
        )}
        {onSold && promotions.length > 0 && (
          <ul className="hist-promos">
            {promotions.slice(0, 10).map((p) => (
              <PromoRow key={p.id} promo={p} onSold={onSold} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="h-sales" className="hist-block">
        <h3 id="h-sales">{t.historySales}</h3>
        <ul className="hist-items">
          {rows.map((r) => (
            <li key={r.name}>
              <span className="hist-name">{r.name}</span>
              <Sparkline days={r.days} />
              <span className="hist-num">
                {r.total} {t.historyIn14}
              </span>
              <span className="hist-trend" data-dir={r.trend.direction}>
                {r.trend.direction === 'up' ? (
                  <TrendingUp size={18} strokeWidth={2} aria-hidden="true" />
                ) : r.trend.direction === 'down' ? (
                  <TrendingDown size={18} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Minus size={18} strokeWidth={2} aria-hidden="true" />
                )}
                {r.trend.direction === 'up'
                  ? `${t.trendUp}${r.trend.changePct !== undefined ? ` ${r.trend.changePct}%` : ''}`
                  : r.trend.direction === 'down'
                    ? `${t.trendDown} ${Math.abs(r.trend.changePct ?? 0)}%`
                    : r.trend.direction === 'steady'
                      ? t.trendSteady
                      : t.trendUnknown}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function PromoRow({
  promo,
  onSold,
}: {
  promo: PromotionOutcome & Partial<PromotionRecord>;
  onSold: (id: string, sold: number) => Promise<void>;
}) {
  const t = useT();
  const [sold, setSold] = useState(String(promo.soldUnits));
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const n = Number(sold);
  const valid = Number.isInteger(n) && n >= 0 && n <= promo.unitsOffered;
  return (
    <li>
      <span className="hist-name">
        {promo.itemName} · {rupees(promo.unitPrice)} · {promo.unitsOffered} {t.historyOffered}
      </span>
      <label className="hist-sold">
        {t.historySoldLabel}
        <input
          inputMode="numeric"
          value={sold}
          aria-invalid={!valid}
          onChange={(e) => {
            setSold(e.target.value.replace(/\D/g, ''));
            setState('idle');
          }}
        />
      </label>
      <button
        type="button"
        className="btn"
        disabled={!valid || state === 'saving' || !promo.id}
        onClick={() => {
          setState('saving');
          onSold(promo.id!, n).then(
            () => setState('saved'),
            () => setState('error'),
          );
        }}
      >
        {state === 'saved' ? t.saved : t.save}
      </button>
      {state === 'error' && (
        <span className="notice" data-tone="error" role="alert">
          {t.saveFailed}
        </span>
      )}
    </li>
  );
}

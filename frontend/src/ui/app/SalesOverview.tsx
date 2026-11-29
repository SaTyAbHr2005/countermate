import { useEffect, useState } from 'react';
import type { SalesSummary } from '../../../../shared/core/history';
import { rupees } from '../../../../shared/core/templates';
import { useLang } from '../i18n';

/** Days from the 1st of the month `back` months ago up to today, so 12 whole months show. */
function daysSinceMonthStart(back: number): number {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - back, 1);
  return Math.round((now.getTime() - start.getTime()) / 86_400_000) + 1;
}

/** Days covered by each view; "This month" runs from the 1st to today. */
const RANGES = [
  { key: 'week', days: () => 7, en: '7 days', hi: '7 दिन' },
  { key: 'month', days: () => new Date().getDate(), en: 'This month', hi: 'इस महीने' },
  { key: 'quarter', days: () => 90, en: '3 months', hi: '3 महीने' },
  { key: 'year', days: () => daysSinceMonthStart(11), en: '12 months', hi: '12 महीने' },
] as const;
type RangeKey = (typeof RANGES)[number]['key'];

const COPY = {
  en: {
    turnover: 'Sales turnover',
    units: 'Units sold',
    perDay: 'Average per day',
    chartDaily: 'Turnover per day',
    chartMonthly: 'Turnover per month',
    stock: 'Stock value on the shelf',
    top: 'Top items by turnover',
    loading: 'Adding up your sales…',
    empty: 'No sales recorded in this period yet.',
    failed: 'Could not load sales. Try again shortly.',
    note: 'Estimated from daily stock counts × selling price.',
    range: 'Period',
    byMonth: 'Month by month',
    month: 'Month',
  },
  hi: {
    turnover: 'बिक्री (टर्नओवर)',
    units: 'बिके नग',
    perDay: 'रोज़ का औसत',
    chartDaily: 'रोज़ की बिक्री',
    chartMonthly: 'महीने की बिक्री',
    stock: 'शेल्फ़ पर स्टॉक की कीमत',
    top: 'सबसे ज़्यादा कमाई वाले सामान',
    loading: 'आपकी बिक्री जोड़ी जा रही है…',
    empty: 'इस दौरान अभी कोई बिक्री दर्ज नहीं।',
    failed: 'बिक्री लोड नहीं हुई। थोड़ी देर में फिर कोशिश करें।',
    note: 'रोज़ की स्टॉक गिनती × बिक्री दाम से अनुमान।',
    range: 'अवधि',
    byMonth: 'महीने के हिसाब से',
    month: 'महीना',
  },
} as const;

const W = 320;
const H = 120;
const P = 4;

const label = (iso: string, lang: string, withYear = false) =>
  new Date(`${iso.length === 7 ? `${iso}-01` : iso}T00:00:00Z`).toLocaleDateString(
    lang === 'hi' ? 'hi-IN' : 'en-IN',
    withYear
      ? { month: 'short', year: '2-digit', timeZone: 'UTC' }
      : { day: 'numeric', month: 'short', timeZone: 'UTC' },
  );

function Bars({
  bars,
  caption,
  total,
}: {
  bars: { key: string; value: number }[];
  caption: string;
  total: string;
}) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  const bw = (W - 2 * P) / Math.max(1, bars.length);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`${caption}: ${total}`}
      preserveAspectRatio="none"
    >
      {bars.map((b, i) => {
        const h = (b.value / max) * (H - 2 * P);
        return (
          <rect
            key={b.key}
            x={P + i * bw + bw * 0.15}
            y={H - P - h}
            width={bw * 0.7}
            height={Math.max(1, h)}
            className="chart-bar"
          />
        );
      })}
    </svg>
  );
}

function Line({ values, caption }: { values: number[]; caption: string }) {
  const max = Math.max(1, ...values);
  const x = (i: number) => P + (i * (W - 2 * P)) / Math.max(1, values.length - 1);
  const y = (v: number) => H - P - (v / max) * (H - 2 * P);
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={caption} preserveAspectRatio="none">
      <polygon
        points={`${x(0)},${H - P} ${pts} ${x(values.length - 1)},${H - P}`}
        className="chart-area"
      />
      <polyline points={pts} className="chart-line" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

interface SalesOverviewProps {
  /** Loads the summary for the last N days (computed locally for demos, by the server for accounts). */
  load: (days: number) => Promise<SalesSummary>;
}

export function SalesOverview({ load }: SalesOverviewProps) {
  const lang = useLang();
  const c = COPY[lang];
  const [range, setRange] = useState<RangeKey>('month');
  const days = RANGES.find((r) => r.key === range)!.days();
  const [result, setResult] = useState<{
    days: number;
    summary?: SalesSummary;
    failed?: boolean;
  }>();

  useEffect(() => {
    let live = true;
    load(days).then(
      (summary) => live && setResult({ days, summary }),
      () => live && setResult({ days, failed: true }),
    );
    return () => {
      live = false;
    };
  }, [days, load]);

  const current = result?.days === days ? result : undefined;
  const s = current?.summary;
  const monthly = range === 'year';
  const bars = s
    ? monthly
      ? s.months.map((m) => ({ key: m.month, value: m.turnover }))
      : s.days.map((d) => ({ key: d.date, value: d.turnover }))
    : [];
  const first = s?.days[0]?.date;
  const last = s?.days[s.days.length - 1]?.date;

  return (
    <section className="hist-block" aria-labelledby="sales-h">
      <h3 id="sales-h">{c.turnover}</h3>
      <div className="chips" role="group" aria-label={c.range}>
        {RANGES.map((r) => (
          <button
            key={r.key}
            type="button"
            className="chip"
            aria-pressed={r.key === range}
            onClick={() => setRange(r.key)}
          >
            {lang === 'hi' ? r.hi : r.en}
          </button>
        ))}
      </div>

      <div aria-live="polite" aria-busy={!current}>
        {!current && <p className="src-note">{c.loading}</p>}
        {current?.failed && (
          <p className="notice" data-tone="error">
            {c.failed}
          </p>
        )}
        {s && s.days.length === 0 && <p>{c.empty}</p>}
        {s && s.days.length > 0 && (
          <div className="charts">
            <dl className="kpis">
              <div>
                <dt>{c.turnover}</dt>
                <dd>{rupees(Math.round(s.turnover))}</dd>
              </div>
              <div>
                <dt>{c.units}</dt>
                <dd>{Math.round(s.units).toLocaleString('en-IN')}</dd>
              </div>
              <div>
                <dt>{c.perDay}</dt>
                <dd>{rupees(Math.round(s.turnover / s.days.length))}</dd>
              </div>
            </dl>

            <figure className="chart">
              <figcaption>
                <span>{monthly ? c.chartMonthly : c.chartDaily}</span>
              </figcaption>
              <Bars
                bars={bars}
                caption={monthly ? c.chartMonthly : c.chartDaily}
                total={rupees(Math.round(s.turnover))}
              />
              <div className="chart-axis" aria-hidden="true">
                <span>{monthly ? label(bars[0]!.key, lang, true) : label(first!, lang)}</span>
                <span>
                  {monthly ? label(bars[bars.length - 1]!.key, lang, true) : label(last!, lang)}
                </span>
              </div>
            </figure>

            <figure className="chart">
              <figcaption>
                <span>{c.stock}</span>
                <strong>{rupees(Math.round(s.days[s.days.length - 1]!.stockValue))}</strong>
              </figcaption>
              <Line values={s.days.map((d) => d.stockValue)} caption={c.stock} />
              <div className="chart-axis" aria-hidden="true">
                <span>{label(first!, lang)}</span>
                <span>{label(last!, lang)}</span>
              </div>
            </figure>

            {monthly && (
              <figure className="chart">
                <figcaption>
                  <span>{c.byMonth}</span>
                </figcaption>
                <table className="month-table">
                  <thead>
                    <tr>
                      <th scope="col">{c.month}</th>
                      <th scope="col">{c.units}</th>
                      <th scope="col">{c.turnover}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...s.months].reverse().map((m) => (
                      <tr key={m.month}>
                        <th scope="row">{label(m.month, lang, true)}</th>
                        <td>{Math.round(m.units).toLocaleString('en-IN')}</td>
                        <td>{rupees(Math.round(m.turnover))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </figure>
            )}

            <figure className="chart">
              <figcaption>
                <span>{c.top}</span>
              </figcaption>
              <ol className="top-items">
                {s.top.map((t) => (
                  <li key={t.name}>
                    <span>{t.name}</span>
                    <span className="src-note">{Math.round(t.units)}</span>
                    <strong>{rupees(Math.round(t.turnover))}</strong>
                  </li>
                ))}
              </ol>
            </figure>
            <p className="src-note">{c.note}</p>
          </div>
        )}
      </div>
    </section>
  );
}

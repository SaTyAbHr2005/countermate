import { dailySales, type Snapshot } from '../../../../shared/core/history';
import { rupees } from '../../../../shared/core/templates';
import type { Lane } from '../../../../shared/core/triage';
import { LANE_NAMES, useLang } from '../i18n';

const W = 320;
const H = 120;
const PAD = 4;

const shortDate = (iso: string, lang: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/** Stock value (at selling price) on each saved day, as a filled line. */
export function StockValueChart({ snapshots, title }: { snapshots: Snapshot[]; title: string }) {
  const lang = useLang();
  const points = snapshots.map((s) => ({
    date: s.date,
    value: s.items.reduce((sum, i) => sum + i.qty * i.sellPrice, 0),
  }));
  if (points.length < 2) return null;
  const max = Math.max(1, ...points.map((p) => p.value));
  const x = (i: number) => PAD + (i * (W - 2 * PAD)) / (points.length - 1);
  const y = (v: number) => H - PAD - (v / max) * (H - 2 * PAD);
  const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const label = `${title}: ${rupees(Math.round(first.value))} on ${shortDate(first.date, lang)}, ${rupees(Math.round(last.value))} on ${shortDate(last.date, lang)}, highest ${rupees(Math.round(max))}.`;
  return (
    <figure className="chart">
      <figcaption>
        <span>{title}</span>
        <strong>{rupees(Math.round(last.value))}</strong>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} preserveAspectRatio="none">
        <polygon
          points={`${x(0)},${H - PAD} ${line} ${x(points.length - 1)},${H - PAD}`}
          className="chart-area"
        />
        <polyline points={line} className="chart-line" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="chart-axis" aria-hidden="true">
        <span>{shortDate(first.date, lang)}</span>
        <span>{shortDate(last.date, lang)}</span>
      </div>
    </figure>
  );
}

/** Units sold across the shop each day, as bars. */
export function DailySalesChart({ snapshots, title }: { snapshots: Snapshot[]; title: string }) {
  const lang = useLang();
  const totals = new Map<string, number>();
  for (const days of dailySales(snapshots).values()) {
    for (const d of days) totals.set(d.date, (totals.get(d.date) ?? 0) + d.sold);
  }
  const days = [...totals.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-30);
  if (days.length < 2) return null;
  const max = Math.max(1, ...days.map(([, v]) => v));
  const bw = (W - 2 * PAD) / days.length;
  const total = days.reduce((s, [, v]) => s + v, 0);
  const best = days.reduce((a, b) => (b[1] > a[1] ? b : a));
  const label = `${title}: ${Math.round(total)} units over ${days.length} days, busiest ${shortDate(best[0], lang)} with ${Math.round(best[1])}.`;
  return (
    <figure className="chart">
      <figcaption>
        <span>{title}</span>
        <strong>{Math.round(total)}</strong>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} preserveAspectRatio="none">
        {days.map(([date, v], i) => {
          const h = (v / max) * (H - 2 * PAD);
          return (
            <rect
              key={date}
              x={PAD + i * bw + bw * 0.15}
              y={H - PAD - h}
              width={bw * 0.7}
              height={Math.max(1, h)}
              className="chart-bar"
            />
          );
        })}
      </svg>
      <div className="chart-axis" aria-hidden="true">
        <span>{shortDate(days[0]![0], lang)}</span>
        <span>{shortDate(days[days.length - 1]![0], lang)}</span>
      </div>
    </figure>
  );
}

const LANE_COLOR: Partial<Record<Lane, string>> = {
  expired: '#C8321E',
  return: 'var(--stock-sky)',
  clear: 'var(--stock-canary)',
  dead: 'var(--stock-rose)',
};

/** Today's money at risk, split by what needs doing, as labelled bars. */
export function RiskByLane({
  byLane,
  title,
}: {
  byLane: Partial<Record<Lane, number>>;
  title: string;
}) {
  const lang = useLang();
  const rows = (Object.keys(LANE_COLOR) as Lane[])
    .map((lane) => ({ lane, value: Math.round(byLane[lane] ?? 0) }))
    .filter((r) => r.value > 0);
  if (rows.length === 0) return null;
  const max = Math.max(...rows.map((r) => r.value));
  return (
    <figure className="chart">
      <figcaption>
        <span>{title}</span>
      </figcaption>
      <ul className="risk-bars">
        {rows.map((r) => (
          <li key={r.lane}>
            <span className="risk-bar-name">{LANE_NAMES[lang][r.lane]}</span>
            <span className="risk-bar-track" aria-hidden="true">
              <span
                className="risk-bar-fill"
                style={{ width: `${(r.value / max) * 100}%`, background: LANE_COLOR[r.lane] }}
              />
            </span>
            <span className="risk-bar-value">{rupees(r.value)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

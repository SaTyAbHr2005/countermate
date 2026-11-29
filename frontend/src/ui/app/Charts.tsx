import { rupees } from '../../../../shared/core/templates';
import type { Lane } from '../../../../shared/core/triage';
import { LANE_NAMES, useLang } from '../i18n';
import { LANE_SWATCH } from './lanes';

/** Lanes whose stock can be lost, in the order they are shown. */
const RISK_LANES: Lane[] = ['expired', 'return', 'clear', 'dead'];

/** Today's money at risk, split by what needs doing, as labelled bars. */
export function RiskByLane({
  byLane,
  title,
}: {
  byLane: Partial<Record<Lane, number>>;
  title: string;
}) {
  const lang = useLang();
  const rows = RISK_LANES.map((lane) => ({ lane, value: Math.round(byLane[lane] ?? 0) })).filter(
    (r) => r.value > 0,
  );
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
                style={{ width: `${(r.value / max) * 100}%`, background: LANE_SWATCH[r.lane] }}
              />
            </span>
            <span className="risk-bar-value">{rupees(r.value)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

import type { ReactNode } from 'react';
import { ChevronDown, Truck } from 'lucide-react';
import type { Shop } from '../../../../shared/core/schema';
import { rupees } from '../../../../shared/core/templates';
import { LANES, type TriageResult, type TriageSummary } from '../../../../shared/core/triage';
import { useCountUp } from '../motion';
import { LANE_NAMES, useLang, useT } from '../i18n';
import { LANE_SWATCH } from './lanes';
import { orderLink } from './Slip';

/** The page's headline: money at risk this week, and up to three things to do now. */
export function Today({
  summary,
  renderSlip,
}: {
  summary: TriageSummary;
  renderSlip: (r: TriageResult) => ReactNode;
}) {
  const t = useT();
  const risk = useCountUp(Math.round(summary.moneyAtRisk));
  return (
    <section className="today" aria-labelledby="risk-h">
      <div>
        <h1 id="risk-h" className="risk-label">
          {t.atRisk}
        </h1>
        <p className="risk-figure">
          <span aria-hidden="true">{rupees(risk)}</span>
          <span className="sr-only">{rupees(Math.round(summary.moneyAtRisk))}</span>
        </p>
        <p className="risk-notes">
          {summary.writtenOff > 0 && (
            <span>
              {rupees(summary.writtenOff)} {t.writtenOff}
            </span>
          )}
          {summary.toReturn > 0 && (
            <span>
              {rupees(summary.toReturn)} {t.toReturn}
            </span>
          )}
        </p>
      </div>
      <div className="do-now">
        <h2>{t.doNow}</h2>
        {summary.topActions.length === 0 ? (
          <p>{t.nothingUrgent}</p>
        ) : (
          <ul className="do-now-list">
            {summary.topActions.map((r) => (
              <li key={r.item.id}>{renderSlip(r)}</li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

interface BoardProps {
  shop: Shop;
  results: TriageResult[];
  summary: TriageSummary;
  renderSlip: (r: TriageResult) => ReactNode;
  onClear: () => void;
  onAddSupplier: () => void;
  onOrderSent: () => void;
}

/** Every item, one section per lane in urgency order; empty lanes collapse to one line. */
export function Board({
  shop,
  results,
  summary,
  renderSlip,
  onClear,
  onAddSupplier,
  onOrderSent,
}: BoardProps) {
  const t = useT();
  const lang = useLang();
  const empty = LANES.filter((l) => summary.counts[l] === 0);

  return (
    <>
      <section aria-labelledby="board-h">
        <div className="board-head">
          <h2 id="board-h">{t.board}</h2>
          <button type="button" className="btn btn-ghost" onClick={onClear}>
            {t.newShop}
          </button>
        </div>
        {LANES.map((lane) => {
          const rows = results.filter((r) => r.lane === lane);
          if (rows.length === 0) return null;
          return (
            <details key={lane} className="lane" open={lane !== 'healthy'}>
              <summary>
                <span className="lane-swatch" style={{ background: LANE_SWATCH[lane] }} />
                <span className="lane-title">{LANE_NAMES[lang][lane]}</span>
                <span className="lane-count">{rows.length}</span>
                <ChevronDown
                  className="lane-chev"
                  size={22}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </summary>
              <div className="lane-body">
                {lane === 'reorder' && (
                  <div className="lane-tools actions">
                    {!shop.supplierWhatsapp && (
                      <button type="button" className="btn btn-primary" onClick={onAddSupplier}>
                        {t.addSupplier}
                      </button>
                    )}
                    <a
                      className="btn"
                      href={orderLink(shop, rows)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={onOrderSent}
                    >
                      <Truck size={20} strokeWidth={1.75} aria-hidden="true" />
                      {t.sendSupplier}
                    </a>
                  </div>
                )}
                <ul className="slips">
                  {rows.map((r) => (
                    <li key={r.item.id}>{renderSlip(r)}</li>
                  ))}
                </ul>
              </div>
            </details>
          );
        })}
      </section>
      {empty.length > 0 && (
        <p className="lane-empty">
          {t.nothingIn}: {empty.map((l) => LANE_NAMES[lang][l]).join(', ')}
        </p>
      )}
    </>
  );
}

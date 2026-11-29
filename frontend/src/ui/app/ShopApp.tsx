import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Moon, Plus, Store, Sun, Truck } from 'lucide-react';
import { rupees } from '../../../../shared/core/templates';
import { LANES, type Lane, type TriageResult } from '../../../../shared/core/triage';
import { BrandMark } from '../Brand';
import { LANE_NAMES, UI_LANG_NAMES, UI_LANGS, useLang, useT, type UiLang } from '../i18n';
import { useTheme } from '../prefs';
import { navigate } from '../router';
import { AddStock } from './AddStock';
import { ItemSheet } from './ItemSheet';
import { ShopDetails } from './ShopDetails';
import { Sheet } from './Sheet';
import { orderLink, Slip, type SheetView } from './Slip';
import { useShop } from './useShop';

const SWATCH: Record<Lane, string> = {
  expired: '#C8321E',
  return: 'var(--stock-sky)',
  clear: 'var(--stock-canary)',
  reorder: 'var(--stock-mint)',
  dead: 'var(--stock-rose)',
  overstock: 'var(--stock-buff)',
  healthy: 'var(--stock-white)',
};

const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Rolls a rupee figure up from zero, like an odometer; static for reduced motion. */
function useCountUp(target: number) {
  const [shown, setShown] = useState(0);
  const animate = target > 0 && !reducedMotion();
  useEffect(() => {
    if (!animate) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 900);
      setShown(Math.round(target * (1 - Math.pow(1 - p, 4))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, animate]);
  return animate ? shown : target;
}

interface ShopAppProps {
  onLang: (l: UiLang) => void;
}

export function ShopApp({ onLang }: ShopAppProps) {
  const t = useT();
  const lang = useLang();
  const [theme, toggleTheme] = useTheme();
  const shop = useShop();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [openItem, setOpenItem] = useState<{ id: string; view: SheetView } | null>(null);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const say = (msg: string) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3500);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const remove = (id: string) => {
    if (!confirm(t.confirmRemove)) return;
    shop.removeItem(id);
    setOpenItem(null);
    say(t.removed);
  };

  const d = shop.derived;
  const risk = useCountUp(Math.round(d?.summary.moneyAtRisk ?? 0));
  const current = d && openItem ? d.results.find((r) => r.item.id === openItem.id) : undefined;

  const slip = (r: TriageResult) =>
    shop.shop && (
      <Slip
        result={r}
        offer={d?.offers.get(r.item.id)}
        shop={shop.shop}
        onOpen={(view) => setOpenItem({ id: r.item.id, view })}
        onRemove={() => remove(r.item.id)}
        onSent={say}
      />
    );

  return (
    <>
      <a className="skip" href="#main">
        {t.skip}
      </a>
      <header className="topbar">
        <div className="topbar-in">
          <a
            className="brand"
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
          >
            <BrandMark />
            <span className="brand-text">
              <span className="brand-name">{shop.shop?.name ?? 'CounterMate'}</span>
              <span className="brand-sub">{shop.shop?.locality || 'CounterMate'}</span>
            </span>
          </a>
          <label className="sr-only" htmlFor="ui-lang">
            {t.language}
          </label>
          <select id="ui-lang" value={lang} onChange={(e) => onLang(e.target.value as UiLang)}>
            {UI_LANGS.map((l) => (
              <option key={l} value={l}>
                {UI_LANG_NAMES[l]}
              </option>
            ))}
          </select>
          {shop.shop && (
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => setEditing(true)}
            >
              <Store size={22} strokeWidth={1.75} aria-hidden="true" />
              <span className="sr-only">{t.shopDetails}</span>
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-icon" onClick={toggleTheme}>
            {theme === 'dark' ? (
              <Sun size={22} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Moon size={22} strokeWidth={1.75} aria-hidden="true" />
            )}
            <span className="sr-only">{theme === 'dark' ? t.toLight : t.toDark}</span>
          </button>
          <button
            type="button"
            className="btn btn-primary desk-only"
            onClick={() => setAdding(true)}
          >
            <Plus size={20} strokeWidth={2} aria-hidden="true" />
            {t.addStock}
          </button>
        </div>
      </header>

      <main id="main" className="wrap app-main" tabIndex={-1}>
        {!d || !shop.shop ? (
          <section className="empty">
            <h1>{t.emptyTitle}</h1>
            <p>{t.emptyBody}</p>
            <div className="actions">
              <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
                <Plus size={20} strokeWidth={2} aria-hidden="true" />
                {t.addStock}
              </button>
              <button type="button" className="btn" onClick={() => shop.loadDemo('kirana')}>
                {t.tryDemo}
              </button>
            </div>
          </section>
        ) : (
          <>
            <section className="today" aria-labelledby="risk-h">
              <div>
                <h1 id="risk-h" className="risk-label">
                  {t.atRisk}
                </h1>
                <p className="risk-figure">
                  <span aria-hidden="true">{rupees(risk)}</span>
                  <span className="sr-only">{rupees(Math.round(d.summary.moneyAtRisk))}</span>
                </p>
                <p className="risk-notes">
                  {d.summary.writtenOff > 0 && (
                    <span>
                      {rupees(d.summary.writtenOff)} {t.writtenOff}
                    </span>
                  )}
                  {d.summary.toReturn > 0 && (
                    <span>
                      {rupees(d.summary.toReturn)} {t.toReturn}
                    </span>
                  )}
                </p>
              </div>
              <div className="do-now">
                <h2>{t.doNow}</h2>
                {d.summary.topActions.length === 0 ? (
                  <p>{t.nothingUrgent}</p>
                ) : (
                  <ul className="do-now-list">
                    {d.summary.topActions.map((r) => (
                      <li key={r.item.id}>{slip(r)}</li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            <section aria-labelledby="board-h">
              <div className="board-head">
                <h2 id="board-h">{t.board}</h2>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => confirm(t.confirmClear) && shop.clear()}
                >
                  {t.newShop}
                </button>
              </div>
              {LANES.map((lane) => {
                const rows = d.results.filter((r) => r.lane === lane);
                if (rows.length === 0) return null;
                return (
                  <details key={lane} className="lane" open={lane !== 'healthy'}>
                    <summary>
                      <span className="lane-swatch" style={{ background: SWATCH[lane] }} />
                      <span className="lane-title">{LANE_NAMES[lang][lane]}</span>
                      <span className="lane-count">{rows.length}</span>
                      <ChevronDown
                        className="lane-chev"
                        size={22}
                        strokeWidth={1.75}
                        aria-hidden="true"
                        style={{ marginLeft: 'auto' }}
                      />
                    </summary>
                    <div className="lane-body">
                      {lane === 'reorder' && (
                        <div className="lane-tools actions">
                          {!shop.shop?.supplierWhatsapp && (
                            <button
                              type="button"
                              className="btn btn-primary"
                              onClick={() => setEditing(true)}
                            >
                              {t.addSupplier}
                            </button>
                          )}
                          <a
                            className="btn"
                            href={orderLink(shop.shop!, rows)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => say(t.orderOpened)}
                          >
                            <Truck size={20} strokeWidth={1.75} aria-hidden="true" />
                            {t.sendSupplier}
                          </a>
                        </div>
                      )}
                      <ul className="slips">
                        {rows.map((r) => (
                          <li key={r.item.id}>{slip(r)}</li>
                        ))}
                      </ul>
                    </div>
                  </details>
                );
              })}
            </section>
            {LANES.some((l) => d.summary.counts[l] === 0) && (
              <p className="lane-empty">
                {t.nothingIn}:{' '}
                {LANES.filter((l) => d.summary.counts[l] === 0)
                  .map((l) => LANE_NAMES[lang][l])
                  .join(', ')}
              </p>
            )}
          </>
        )}
      </main>

      <div className="bottom-bar">
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
          <Plus size={20} strokeWidth={2} aria-hidden="true" />
          {t.addStock}
        </button>
      </div>

      <Sheet open={adding} onClose={() => setAdding(false)} title={t.addStock}>
        <AddStock
          onItems={(items) => {
            if (shop.items.length > 0 && !confirm(t.replaceStock)) return;
            shop.setItems(items);
            setAdding(false);
            say(t.loaded);
            if (!shop.shop || shop.shop.name === 'My shop') setEditing(true);
          }}
          onDemo={(id) => {
            shop.loadDemo(id);
            setAdding(false);
            say(t.loaded);
          }}
        />
      </Sheet>

      <Sheet open={!!current} onClose={() => setOpenItem(null)} title={current?.item.name ?? ''}>
        {current && shop.shop && (
          <ItemSheet
            result={current}
            offer={d?.offers.get(current.item.id)}
            shop={shop.shop}
            view={openItem!.view}
            onView={(view) => setOpenItem({ id: current.item.id, view })}
            onRemove={() => remove(current.item.id)}
            onSent={say}
            onShopChange={shop.updateShop}
          />
        )}
      </Sheet>

      <Sheet open={editing} onClose={() => setEditing(false)} title={t.shopDetails}>
        {shop.shop && (
          <ShopDetails
            shop={shop.shop}
            onSave={(patch) => {
              shop.updateShop(patch);
              setEditing(false);
              say(t.saved);
            }}
          />
        )}
      </Sheet>

      <p className="toast" role="status">
        {toast}
      </p>
    </>
  );
}

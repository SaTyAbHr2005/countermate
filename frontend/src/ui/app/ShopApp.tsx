import { useCallback, useEffect, useRef, useState } from 'react';
import { ChartLine, ChevronDown, Moon, Plus, Store, Sun, Truck, UserRound } from 'lucide-react';
import { todayIso } from '../../../../shared/core/dates';
import type { PromoOffer } from '../../../../shared/core/promo';
import { account } from '../../services/accountClient';
import { startGoogleSignIn, takeGoogleReturn } from '../../services/googleRedirect';
import { rupees } from '../../../../shared/core/templates';
import { LANES, type Lane, type TriageResult } from '../../../../shared/core/triage';
import { BrandMark } from '../Brand';
import { LANE_NAMES, UI_LANG_NAMES, UI_LANGS, useLang, useT, type UiLang } from '../i18n';
import { useTheme } from '../prefs';
import { navigate } from '../router';
import { AddStock } from './AddStock';
import { ItemSheet } from './ItemSheet';
import { Assistant, buildContext } from './Assistant';
import { History } from './History';
import { ShopDetails } from './ShopDetails';
import { useAccount, useHistory } from './useAccount';
import { addDays } from '../../../../shared/core/dates';
import { summarizeSales, type SalesSummary } from '../../../../shared/core/history';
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
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [viewingHistory, setViewingHistory] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const acct = useAccount();
  const signedIn = acct.status.kind === 'signedIn';
  const shop = useShop(signedIn);
  const ownShop = signedIn && !shop.demoId;
  const [histVersion, setHistVersion] = useState(0);
  const hist = useHistory(shop.demoId, signedIn, histVersion);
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

  // Signed in with the owner's own stock: save today's list after the owner
  // changes it. What is already on the device when the page opens is not
  // pushed, so an old phone never overwrites today's saved stock.
  const items = shop.items;
  const syncFailed = t.syncFailed;
  const lastSaved = useRef<string | null>(null);
  useEffect(() => {
    if (!ownShop) {
      lastSaved.current = null;
      return;
    }
    const json = JSON.stringify(items);
    if (lastSaved.current === null) {
      lastSaved.current = json;
      return;
    }
    if (json === lastSaved.current || items.length === 0) return;
    const id = setTimeout(() => {
      account
        .saveSnapshot(todayIso(), items)
        .then(() => {
          lastSaved.current = json;
          setHistVersion((v) => v + 1);
        })
        .catch(() => setToast(syncFailed));
    }, 1500);
    return () => clearTimeout(id);
  }, [ownShop, items, syncFailed]);

  const onCredential = async (credential: string, nonce: string) => {
    const serverShop = await acct.signIn(credential, nonce);
    if (!serverShop) return;
    setAccountOpen(false);
    say(t.signedIn);
    // The account's own saved stock comes first.
    const saved = await account.snapshots(7).catch(() => []);
    const latest = saved[saved.length - 1];
    if (latest) {
      if (shop.demoId || shop.items.length === 0 || confirm(t.useAccountStock)) {
        shop.restore(serverShop, latest.items);
      }
      return;
    }
    // A new account: only this device's own (non-demo) stock may be uploaded, and only if asked.
    if (!shop.demoId && shop.items.length > 0 && confirm(t.uploadDeviceStock)) {
      shop.restore(shop.shop?.name === 'My shop' ? serverShop : shop.shop!, shop.items);
      account
        .saveSnapshot(todayIso(), shop.items)
        .then(() => setHistVersion((v) => v + 1))
        .catch(() => say(t.syncFailed));
    }
  };

  // Coming back from Google's sign-in page: finish signing in once.
  const returned = useRef(false);
  useEffect(() => {
    if (returned.current) return;
    returned.current = true;
    const ret = takeGoogleReturn();
    if (!ret) return;
    // Finish after this render, so the board is ready before the sign-in reply.
    setTimeout(() => {
      if (ret.kind === 'credential') void onCredential(ret.credential, ret.nonce);
      else setToast(ret.message);
    }, 0);
    // Runs once on arrival; onCredential reads the latest shop when it resolves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const logOffer = (offer: PromoOffer, qty: number) => {
    if (!ownShop) return;
    account
      .logPromotion({
        offerId: offer.id,
        kind: offer.kind,
        itemName: offer.kind === 'clearance' ? offer.itemName : offer.slowName,
        unitPrice: offer.kind === 'clearance' ? offer.offerPrice : offer.bundlePrice,
        unitsOffered: Math.max(1, Math.round(offer.kind === 'clearance' ? offer.unitsLeft : qty)),
      })
      .then(() => setHistVersion((v) => v + 1))
      .catch(() => say(t.syncFailed));
  };

  const d = shop.derived;
  // Demo shops: computed here from their sample year. Signed-in shops: from the server.
  const demoSnapshots = shop.demoId ? hist.data?.snapshots : undefined;
  const loadSales = useCallback(
    (days: number): Promise<SalesSummary> =>
      demoSnapshots
        ? Promise.resolve(summarizeSales(demoSnapshots, addDays(todayIso(), -days + 1)))
        : account.summary(days),
    [demoSnapshots],
  );
  const canLoadSales = !!demoSnapshots || ownShop;
  const guestPrompt = (
    <div className="guest-card">
      <h3>{t.guestTitle}</h3>
      <p>{t.guestBody}</p>
      {acct.status.kind === 'signedOut' && (
        <button type="button" className="btn btn-primary" onClick={() => setAccountOpen(true)}>
          {t.signIn}
        </button>
      )}
    </div>
  );
  const riskByLane: Partial<Record<Lane, number>> = {};
  for (const r of d?.results ?? []) {
    if (r.moneyAtRisk > 0) riskByLane[r.lane] = (riskByLane[r.lane] ?? 0) + r.moneyAtRisk;
  }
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
          {d && (
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => setViewingHistory(true)}
            >
              <ChartLine size={22} strokeWidth={1.75} aria-hidden="true" />
              <span className="sr-only">{t.history}</span>
            </button>
          )}
          {acct.status.kind === 'signedOut' && (
            <button type="button" className="btn btn-ghost" onClick={() => setAccountOpen(true)}>
              {t.signIn}
            </button>
          )}
          {signedIn && (
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => setAccountOpen(true)}
            >
              <UserRound size={22} strokeWidth={1.75} aria-hidden="true" />
              <span className="sr-only">{t.signOut}</span>
            </button>
          )}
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
            {!signedIn && !shop.demoId && acct.status.kind !== 'loading' && (
              <div className="guest-banner" role="note">
                <p>{t.guestBanner}</p>
                {acct.status.kind === 'signedOut' && (
                  <button type="button" className="btn" onClick={() => setAccountOpen(true)}>
                    {t.signIn}
                  </button>
                )}
              </div>
            )}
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
            onOfferSent={logOffer}
          />
        )}
      </Sheet>

      <Sheet open={editing} onClose={() => setEditing(false)} title={t.shopDetails}>
        {shop.shop && (
          <ShopDetails
            shop={shop.shop}
            onSave={(patch) => {
              shop.updateShop(patch);
              if (ownShop && shop.shop)
                account.saveShop({ ...shop.shop, ...patch }).catch(() => say(t.syncFailed));
              setEditing(false);
              say(t.saved);
            }}
          />
        )}
      </Sheet>

      <Sheet open={viewingHistory} onClose={() => setViewingHistory(false)} title={t.history}>
        {shop.demoId && <p className="src-note">{t.demoHistory}</p>}
        {!hist.data && d && (
          <History
            snapshots={[]}
            promotions={[]}
            riskByLane={riskByLane}
            loadSales={canLoadSales ? loadSales : undefined}
            guestPrompt={guestPrompt}
          />
        )}
        {hist.error && (
          <p className="notice" data-tone="error">
            {hist.error}
          </p>
        )}
        {hist.data && (
          <History
            snapshots={hist.data.snapshots}
            promotions={hist.data.promotions}
            riskByLane={riskByLane}
            loadSales={canLoadSales ? loadSales : undefined}
            guestPrompt={guestPrompt}
            onSold={
              hist.data.own
                ? (id, sold) =>
                    account.recordSold(id, sold).then(() => setHistVersion((v) => v + 1))
                : undefined
            }
          />
        )}
      </Sheet>

      <Sheet
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        title={signedIn ? t.signOut : t.signInTitle}
      >
        {acct.status.kind === 'signedOut' && (
          <>
            <p>{t.signInBody}</p>
            <button
              type="button"
              className="btn btn-primary google-btn"
              onClick={() =>
                acct.status.kind === 'signedOut' && startGoogleSignIn(acct.status.clientId)
              }
            >
              <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
                <path
                  fill="#FFC107"
                  d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
                />
                <path
                  fill="#FF3D00"
                  d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
                />
                <path
                  fill="#4CAF50"
                  d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
                />
                <path
                  fill="#1976D2"
                  d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
                />
              </svg>
              {t.continueGoogle}
            </button>
            {acct.error && (
              <p className="notice" data-tone="error" role="alert">
                {acct.error}
              </p>
            )}
            <a className="src-note" href="/privacy.html">
              Privacy policy
            </a>
          </>
        )}
        {signedIn && (
          <>
            <p>{shop.demoId ? t.needOwnStock : t.signedIn}</p>
            <button
              type="button"
              className="btn"
              onClick={() => {
                // Signing out also clears this device, so the next person
                // to sign in never sees or uploads this shop's stock.
                void acct.signOut();
                shop.clear();
                setAccountOpen(false);
              }}
            >
              {t.signOut}
            </button>
          </>
        )}
      </Sheet>

      {d && shop.shop && (
        <Assistant
          build={(q, language) =>
            buildContext(q, language, shop.shop!, d.results, d.summary, d.offers, hist.data)
          }
        />
      )}

      <p className="toast" role="status">
        {toast}
      </p>
    </>
  );
}

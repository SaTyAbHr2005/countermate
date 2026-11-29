import { useCallback, useState } from 'react';
import { Plus } from 'lucide-react';
import { addDays, todayIso } from '../../../../shared/core/dates';
import { summarizeSales, type SalesSummary } from '../../../../shared/core/history';
import type { Lane, TriageResult } from '../../../../shared/core/triage';
import { account } from '../../services/accountClient';
import { useT, type UiLang } from '../i18n';
import { AccountSheet } from './AccountSheet';
import { AddStock } from './AddStock';
import { Assistant, buildContext } from './Assistant';
import { Board, Today } from './Board';
import { History } from './History';
import { ItemSheet } from './ItemSheet';
import { Sheet } from './Sheet';
import { ShopDetails } from './ShopDetails';
import { Slip, type SheetView } from './Slip';
import { TopBar } from './TopBar';
import { useAccount, useHistory } from './useAccount';
import { useShop } from './useShop';
import { useShopSync } from './useShopSync';
import { useToast } from './useToast';

type Panel = 'add' | 'details' | 'dashboard' | null;

interface ShopAppProps {
  onLang: (l: UiLang) => void;
}

/** The working app: top bar, today's headline, the board, and its sheets. */
export function ShopApp({ onLang }: ShopAppProps) {
  const t = useT();
  const [toast, say] = useToast();
  const [panel, setPanel] = useState<Panel>(null);
  const [openItem, setOpenItem] = useState<{ id: string; view: SheetView } | null>(null);
  const close = () => setPanel(null);
  // The account sheet can open on top of another sheet (e.g. from the dashboard).
  const [accountOpen, setAccountOpen] = useState(false);

  const acct = useAccount();
  const shop = useShop(acct.status.kind === 'signedIn');
  const sync = useShopSync({ shop, acct, t, say, onSignedIn: () => setAccountOpen(false) });
  const hist = useHistory(shop.demoId, sync.signedIn, sync.version);
  const d = shop.derived;

  // Demo shops: sales come from their sample year. Signed-in shops: from the server.
  const demoSnapshots = shop.demoId ? hist.data?.snapshots : undefined;
  const loadSales = useCallback(
    (days: number): Promise<SalesSummary> =>
      demoSnapshots
        ? Promise.resolve(summarizeSales(demoSnapshots, addDays(todayIso(), -days + 1)))
        : account.summary(days),
    [demoSnapshots],
  );
  const canLoadSales = !!demoSnapshots || sync.ownShop;

  const riskByLane: Partial<Record<Lane, number>> = {};
  for (const r of d?.results ?? []) {
    if (r.moneyAtRisk > 0) riskByLane[r.lane] = (riskByLane[r.lane] ?? 0) + r.moneyAtRisk;
  }
  const current = d && openItem ? d.results.find((r) => r.item.id === openItem.id) : undefined;

  const remove = (id: string) => {
    if (!confirm(t.confirmRemove)) return;
    shop.removeItem(id);
    setOpenItem(null);
    say(t.removed);
  };

  const renderSlip = (r: TriageResult) =>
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

  const signInButton = (primary: boolean) =>
    acct.status.kind === 'signedOut' && (
      <button
        type="button"
        className={primary ? 'btn btn-primary' : 'btn'}
        onClick={() => setAccountOpen(true)}
      >
        {t.signIn}
      </button>
    );

  const guestPrompt = (
    <div className="guest-card">
      <h3>{t.guestTitle}</h3>
      <p>{t.guestBody}</p>
      {signInButton(true)}
    </div>
  );

  const historyProps = {
    riskByLane,
    loadSales: canLoadSales ? loadSales : undefined,
    guestPrompt,
  };

  return (
    <>
      <a className="skip" href="#main">
        {t.skip}
      </a>
      <TopBar
        shopName={shop.shop?.name}
        locality={shop.shop?.locality}
        account={acct.status.kind}
        hasBoard={!!d}
        onLang={onLang}
        onDashboard={() => setPanel('dashboard')}
        onAccount={() => setAccountOpen(true)}
        onShopDetails={shop.shop ? () => setPanel('details') : undefined}
        onAddStock={() => setPanel('add')}
      />

      <main id="main" className="wrap app-main" tabIndex={-1}>
        {!d || !shop.shop ? (
          <section className="empty">
            <h1>{t.emptyTitle}</h1>
            <p>{t.emptyBody}</p>
            <div className="actions">
              <button type="button" className="btn btn-primary" onClick={() => setPanel('add')}>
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
            {!sync.signedIn && !shop.demoId && acct.status.kind !== 'loading' && (
              <div className="guest-banner" role="note">
                <p>{t.guestBanner}</p>
                {signInButton(false)}
              </div>
            )}
            <Today summary={d.summary} renderSlip={renderSlip} />
            <Board
              shop={shop.shop}
              results={d.results}
              summary={d.summary}
              renderSlip={renderSlip}
              onClear={() => confirm(t.confirmClear) && shop.clear()}
              onAddSupplier={() => setPanel('details')}
              onOrderSent={() => say(t.orderOpened)}
            />
          </>
        )}
      </main>

      <div className="bottom-bar">
        <button type="button" className="btn btn-primary" onClick={() => setPanel('add')}>
          <Plus size={20} strokeWidth={2} aria-hidden="true" />
          {t.addStock}
        </button>
      </div>

      <Sheet open={panel === 'add'} onClose={close} title={t.addStock}>
        <AddStock
          onItems={(items) => {
            if (shop.items.length > 0 && !confirm(t.replaceStock)) return;
            shop.setItems(items);
            say(t.loaded);
            // A new shop is asked for its name and WhatsApp numbers straight away.
            setPanel(!shop.shop || shop.shop.name === 'My shop' ? 'details' : null);
          }}
          onDemo={(id) => {
            shop.loadDemo(id);
            close();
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
            onOfferSent={sync.logOffer}
          />
        )}
      </Sheet>

      <Sheet open={panel === 'details'} onClose={close} title={t.shopDetails}>
        {shop.shop && (
          <ShopDetails
            shop={shop.shop}
            onSave={(patch) => {
              sync.saveProfile(patch);
              close();
              say(t.saved);
            }}
          />
        )}
      </Sheet>

      <Sheet open={panel === 'dashboard'} onClose={close} title={t.history}>
        {shop.demoId && <p className="src-note">{t.demoHistory}</p>}
        {!hist.data && d && <History {...historyProps} snapshots={[]} promotions={[]} />}
        {hist.error && (
          <p className="notice" data-tone="error">
            {hist.error}
          </p>
        )}
        {hist.data && (
          <History
            {...historyProps}
            snapshots={hist.data.snapshots}
            promotions={hist.data.promotions}
            onSold={hist.data.own ? sync.recordSold : undefined}
          />
        )}
      </Sheet>

      <Sheet
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        title={sync.signedIn ? t.signOut : t.signInTitle}
      >
        <AccountSheet
          status={acct.status}
          error={acct.error}
          isDemo={!!shop.demoId}
          onSignOut={() => {
            // Signing out also clears this device, so the next person to
            // sign in never sees or uploads this shop's stock.
            void acct.signOut();
            shop.clear();
            setAccountOpen(false);
          }}
          onDelete={() => {
            account.deleteShop().then(
              () => {
                void acct.signOut();
                shop.clear();
                setAccountOpen(false);
                say(t.deleted);
              },
              () => say(t.deleteFailed),
            );
          }}
        />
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

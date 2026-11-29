import { useEffect, useRef, useState } from 'react';
import { todayIso } from '../../../../shared/core/dates';
import type { PromoOffer } from '../../../../shared/core/promo';
import type { Shop } from '../../../../shared/core/schema';
import { account } from '../../services/accountClient';
import { takeGoogleReturn } from '../../services/googleRedirect';
import type { Strings } from '../i18n';
import type { useAccount } from './useAccount';
import type { useShop } from './useShop';

interface SyncOptions {
  shop: ReturnType<typeof useShop>;
  acct: ReturnType<typeof useAccount>;
  t: Strings;
  say: (message: string) => void;
  /** Called once sign-in finishes, to close the account sheet. */
  onSignedIn: () => void;
}

/**
 * Keeps a signed-in shop's account in step with this device: saves today's
 * stock after the owner changes it, finishes Google sign-in on return, logs
 * offers sent and saves profile changes. Guests and demo shops never sync.
 */
export function useShopSync({ shop, acct, t, say, onSignedIn }: SyncOptions) {
  const signedIn = acct.status.kind === 'signedIn';
  const ownShop = signedIn && !shop.demoId;
  // Bumped after every successful write, so the dashboard reloads.
  const [version, setVersion] = useState(0);
  const bump = () => setVersion((v) => v + 1);

  // Save today's list after the owner changes it. What is already on the
  // device when the page opens is not pushed, so an old phone never
  // overwrites today's saved stock.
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
          setVersion((v) => v + 1);
        })
        .catch(() => say(syncFailed));
    }, 1500);
    return () => clearTimeout(id);
  }, [ownShop, items, syncFailed, say]);

  const finishSignIn = async (credential: string, nonce: string) => {
    const serverShop = await acct.signIn(credential, nonce);
    if (!serverShop) return;
    onSignedIn();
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
        .then(bump)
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
      if (ret.kind === 'credential') void finishSignIn(ret.credential, ret.nonce);
      else say(ret.message);
    }, 0);
    // Runs once on arrival; finishSignIn reads the latest shop when it resolves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Records an offer the owner just sent on WhatsApp. */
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
      .then(bump)
      .catch(() => say(t.syncFailed));
  };

  /** Saves a profile change on the device, and to the account when signed in. */
  const saveProfile = (patch: Partial<Shop>) => {
    shop.updateShop(patch);
    if (ownShop && shop.shop) {
      account.saveShop({ ...shop.shop, ...patch }).catch(() => say(t.syncFailed));
    }
  };

  /** Records how many units an offer actually sold. */
  const recordSold = (id: string, sold: number) => account.recordSold(id, sold).then(bump);

  return { signedIn, ownShop, version, logOffer, saveProfile, recordSold };
}

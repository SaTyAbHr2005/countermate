import { useCallback, useEffect, useMemo, useState } from 'react';
import type { PromotionOutcome, Snapshot } from '../../../../shared/core/history';
import type { Shop } from '../../../../shared/core/schema';
import { todayIso } from '../../../../shared/core/dates';
import { sampleHistory } from '../../../../shared/data/sampleHistory';
import type { SampleShopId } from '../../../../shared/data/sampleShops';
import {
  account,
  AccountError,
  type AuthState,
  type PromotionRecord,
} from '../../services/accountClient';

export type AccountStatus =
  | { kind: 'loading' }
  | { kind: 'off' }
  | { kind: 'signedOut'; clientId: string }
  | { kind: 'signedIn'; shop: Shop | null };

function toStatus(a: AuthState): AccountStatus {
  if (a.signedIn) return { kind: 'signedIn', shop: a.shop };
  return a.googleClientId ? { kind: 'signedOut', clientId: a.googleClientId } : { kind: 'off' };
}

/** Sign-in state. "off" means this deployment has no accounts configured. */
export function useAccount() {
  const [status, setStatus] = useState<AccountStatus>({ kind: 'loading' });
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    account
      .status()
      .then((a) => live && setStatus(toStatus(a)))
      .catch(() => live && setStatus({ kind: 'off' }));
    return () => {
      live = false;
    };
  }, []);

  const signIn = useCallback(async (credential: string, nonce?: string) => {
    setError('');
    try {
      const res = await account.signIn(credential, nonce);
      setStatus({ kind: 'signedIn', shop: res.shop });
      return res.shop;
    } catch (e) {
      setError(e instanceof AccountError ? e.message : 'Sign-in failed. Try again.');
      return null;
    }
  }, []);

  const signOut = useCallback(async () => {
    await account.signOut().catch(() => undefined);
    const a = await account.status().catch(() => null);
    setStatus(a ? toStatus(a) : { kind: 'off' });
  }, []);

  return { status, error, signIn, signOut };
}

export interface HistoryData {
  snapshots: Snapshot[];
  promotions: (PromotionOutcome & Partial<PromotionRecord>)[];
  /** True when the promotions are the signed-in shop's own and can be updated. */
  own: boolean;
}

/**
 * History for the board: the demo shop's generated 30 days, or the signed-in
 * shop's saved snapshots and promotions. Reloads when `version` changes.
 */
export function useHistory(demoId: SampleShopId | null, signedIn: boolean, version: number) {
  const demo = useMemo<HistoryData | null>(() => {
    if (!demoId) return null;
    const h = sampleHistory(demoId, todayIso(), 366);
    return { snapshots: h.snapshots, promotions: h.promotions, own: false };
  }, [demoId]);
  const [fetched, setFetched] = useState<HistoryData | null>(null);
  const [error, setError] = useState('');
  const wantOwn = !demoId && signedIn;

  useEffect(() => {
    if (!wantOwn) return;
    let live = true;
    Promise.all([account.snapshots(30), account.promotions(30)])
      .then(([snapshots, promotions]) => {
        if (!live) return;
        setError('');
        setFetched({ snapshots, promotions, own: true });
      })
      .catch((e) => {
        if (live) setError(e instanceof AccountError ? e.message : 'Could not load history.');
      });
    return () => {
      live = false;
    };
  }, [wantOwn, version]);

  // Signing out (or switching to a demo) drops the previous account's history.
  useEffect(() => {
    if (!wantOwn) return;
    return () => setFetched(null);
  }, [wantOwn]);

  return { data: demo ?? (wantOwn ? fetched : null), error: wantOwn ? error : '' };
}

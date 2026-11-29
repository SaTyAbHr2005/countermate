import type { SalesSummary, Snapshot } from '../../../shared/core/history';
import type { Item, Shop } from '../../../shared/core/schema';

/** A promotion the shop sent, as /api/promotions returns it. */
export interface PromotionRecord {
  id: string;
  offerId: string;
  kind: 'clearance' | 'bundle';
  itemName: string;
  unitPrice: number;
  unitsOffered: number;
  soldUnits: number;
  sentAt: string;
}

export type AuthState =
  { signedIn: false; googleClientId: string | null } | { signedIn: true; shop: Shop | null };

/** Thrown for any failed account call; the message is safe to show. */
export class AccountError extends Error {}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      credentials: 'same-origin',
      headers: init.body ? { 'Content-Type': 'application/json' } : undefined,
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new AccountError('No connection. Your stock is still saved on this device.');
  }
  const body = (await res.json().catch(() => ({}))) as { error?: unknown };
  if (!res.ok) {
    throw new AccountError(
      typeof body.error === 'string' ? body.error : 'Something went wrong. Try again shortly.',
    );
  }
  return body as T;
}

const send = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});

export const account = {
  status: () => call<AuthState>('/api/auth'),
  signIn: (credential: string, nonce?: string) =>
    call<{ signedIn: true; shop: Shop }>('/api/auth', send('POST', { credential, nonce })),
  signOut: () => call<{ signedIn: false }>('/api/auth', { method: 'DELETE' }),
  saveShop: (shop: Shop) => call<{ shop: Shop }>('/api/shop', send('PUT', shop)),
  deleteShop: () => call<{ deleted: true }>('/api/shop', { method: 'DELETE' }),
  saveSnapshot: (date: string, items: Item[]) =>
    call<{ saved: string }>('/api/snapshots', send('POST', { date, items })),
  snapshots: (days = 30) =>
    call<{ snapshots: Snapshot[] }>(`/api/snapshots?days=${days}`).then((r) => r.snapshots),
  promotions: (days = 30) =>
    call<{ promotions: PromotionRecord[] }>(`/api/promotions?days=${days}`).then(
      (r) => r.promotions,
    ),
  logPromotion: (p: Omit<PromotionRecord, 'id' | 'soldUnits' | 'sentAt'>) =>
    call<{ id: string }>('/api/promotions', send('POST', p)),
  summary: (days: number) =>
    call<{ summary: SalesSummary }>(`/api/summary?days=${days}`).then((r) => r.summary),
  recordSold: (id: string, soldUnits: number) =>
    call<{ updated: true }>('/api/promotions', send('PATCH', { id, soldUnits })),
};

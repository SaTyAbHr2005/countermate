import { useCallback, useMemo, useState } from 'react';
import { z } from 'zod';
import { todayIso } from '../../../../shared/core/dates';
import { ItemSchema, ShopSchema, type Item, type Shop } from '../../../../shared/core/schema';
import { summarize, triageAll } from '../../../../shared/core/triage';
import { buildPromoOffers } from '../../../../shared/core/offers';
import {
  loadSampleShop,
  SAMPLE_SHOP_IDS,
  type SampleShopId,
} from '../../../../shared/data/sampleShops';
import { readPref, readVisit, writePref, writeVisit } from '../prefs';

const STORE_KEY = 'cm-shop';
// demo marks a sample shop, so it is never mistaken for the owner's stock or synced.
const Saved = z.object({
  shop: ShopSchema,
  items: z.array(ItemSchema).max(2000),
  demo: z.enum(SAMPLE_SHOP_IDS as [SampleShopId, ...SampleShopId[]]).optional(),
});
type ShopState = z.infer<typeof Saved>;

export const BLANK_SHOP: Shop = {
  name: 'My shop',
  locality: '',
  language: 'en',
  defaultLeadDays: 2,
};

function isSample(id: string | null): id is SampleShopId {
  return SAMPLE_SHOP_IDS.includes(id as SampleShopId);
}

/** The shop profile saved on this device, if any. */
export function readSavedShop(): Shop | null {
  try {
    const parsed = Saved.safeParse(
      JSON.parse(readPref(STORE_KEY) ?? readVisit(STORE_KEY) ?? 'null'),
    );
    return parsed.success && !parsed.data.demo ? parsed.data.shop : null;
  } catch {
    return null;
  }
}

/** ?demo=kirana opens a demo shop; otherwise whatever this device saved last. */
function initialState(): ShopState | null {
  const demo = new URLSearchParams(location.search).get('demo');
  if (isSample(demo)) return { ...loadSampleShop(demo), demo };
  const raw = readPref(STORE_KEY) ?? readVisit(STORE_KEY);
  if (!raw) return null;
  try {
    const parsed = Saved.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * The shop on this device: its profile, today's stock and the triage that
 * follows from it. Everything is computed in the browser, so the board keeps
 * working offline.
 */
/**
 * Saves the shop for the right length of time: signed-in shops keep it on the
 * device (and in their account); guests keep it only until they close the page.
 */
export function storeShop(json: string | null, keep: boolean): boolean {
  if (keep) {
    writeVisit(STORE_KEY, null);
    return writePref(STORE_KEY, json);
  }
  writePref(STORE_KEY, null);
  return writeVisit(STORE_KEY, json);
}

export function useShop(keep = false) {
  const [state, setState] = useState<ShopState | null>(initialState);
  const demoId = state?.demo ?? null;

  const save = useCallback(
    (next: ShopState | null) => {
      setState(next);
      storeShop(next ? JSON.stringify(next) : null, keep);
    },
    [keep],
  );

  const loadDemo = useCallback(
    (id: SampleShopId) => {
      save({ ...loadSampleShop(id), demo: id });
      history.replaceState(null, '', `/app?demo=${id}`);
    },
    [save],
  );

  const setItems = useCallback(
    (items: Item[]) => {
      // A demo's profile is not the owner's: start their own shop fresh.
      save({ shop: !demoId && state ? state.shop : BLANK_SHOP, items });
      history.replaceState(null, '', '/app');
    },
    [save, state, demoId],
  );

  /** Replaces everything with the signed-in shop's saved profile and stock. */
  const restore = useCallback(
    (shop: Shop, items: Item[]) => {
      save({ shop, items });
      history.replaceState(null, '', '/app');
    },
    [save],
  );

  const updateShop = useCallback(
    (patch: Partial<Shop>) => {
      if (!state) return;
      const shop = ShopSchema.safeParse({ ...state.shop, ...patch });
      if (shop.success) save({ ...state, shop: shop.data });
    },
    [save, state],
  );

  const removeItem = useCallback(
    (id: string) => {
      if (state) save({ ...state, items: state.items.filter((i) => i.id !== id) });
    },
    [save, state],
  );

  const clear = useCallback(() => {
    save(null);
    history.replaceState(null, '', '/app');
  }, [save]);

  const today = todayIso();
  const derived = useMemo(() => {
    if (!state) return null;
    const results = triageAll(state.items, {
      today,
      defaultLeadDays: state.shop.defaultLeadDays,
    });
    const offers = new Map(buildPromoOffers(results).map((o) => [o.id, o]));
    return { results, summary: summarize(results), offers };
  }, [state, today]);

  return {
    shop: state?.shop ?? null,
    items: state?.items ?? [],
    derived,
    demoId,
    restore,
    loadDemo,
    setItems,
    updateShop,
    removeItem,
    clear,
  };
}

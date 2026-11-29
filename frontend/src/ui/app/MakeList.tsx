import { useId, useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { addDays, todayIso } from '../../../../shared/core/dates';
import { ItemSchema, type Item } from '../../../../shared/core/schema';
import { useLang, useT } from '../i18n';
import { CATALOGUE, SHOP_TYPES, type ShopType, type StarterItem } from './catalogue';

const EXPIRY: { days: number | null; en: string; hi: string }[] = [
  { days: 0, en: 'Today', hi: 'आज' },
  { days: 1, en: 'Tomorrow', hi: 'कल' },
  { days: 3, en: '3 days', hi: '3 दिन' },
  { days: 7, en: '1 week', hi: '1 हफ़्ता' },
  { days: 30, en: '1 month', hi: '1 महीना' },
  { days: 90, en: '3 months', hi: '3 महीने' },
  { days: 365, en: '1 year', hi: '1 साल' },
  { days: null, en: 'No expiry', hi: 'एक्सपायरी नहीं' },
];

/** Starting guess for a fresh delivery: the nearest choice not past the shelf life. */
function defaultExpiry(item: StarterItem): number | null {
  if (item.shelfDays === undefined) return null;
  const fits = EXPIRY.filter((e) => e.days !== null && e.days <= item.shelfDays!);
  return fits.length ? fits[fits.length - 1]!.days : 0;
}

interface Row {
  item: StarterItem;
  qty: number;
  price: string;
  sold: string;
  expiry: number | null;
}

const toRow = (item: StarterItem): Row => ({
  item,
  qty: 0,
  price: '',
  sold: '',
  expiry: defaultExpiry(item),
});

interface MakeListProps {
  onItems: (items: Item[], shopType: ShopType) => void;
}

/**
 * "Make my stock list": no spreadsheet needed. The owner picks the shop type,
 * then only sets numbers on a ready list of common products.
 */
export function MakeList({ onItems }: MakeListProps) {
  const t = useT();
  const lang = useLang();
  const searchId = useId();
  const addId = useId();
  const [type, setType] = useState<ShopType | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [query, setQuery] = useState('');
  const [extra, setExtra] = useState('');
  const [error, setError] = useState('');

  const pick = (id: ShopType) => {
    setType(id);
    setRows(CATALOGUE[id].map(toRow));
  };

  // Patches may be functions of the latest row, so fast repeated taps all count.
  const update = (i: number, patch: Partial<Row> | ((r: Row) => Partial<Row>)) =>
    setRows((rs) =>
      rs.map((r, j) =>
        j === i ? { ...r, ...(typeof patch === 'function' ? patch(r) : patch) } : r,
      ),
    );

  const chosen = rows.filter((r) => r.qty > 0);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => !q || r.item.name.toLowerCase().includes(q));
  }, [rows, query]);

  const save = () => {
    const today = todayIso();
    const missing = chosen.filter((r) => !(Number(r.price) > 0)).map((r) => r.item.name);
    if (chosen.length === 0) return setError(t.mkNoneChosen);
    if (missing.length) return setError(`${t.mkNeedPrice}: ${missing.slice(0, 5).join(', ')}`);
    const items: Item[] = [];
    chosen.forEach((r, i) => {
      const parsed = ItemSchema.safeParse({
        id: `list-${i + 1}`,
        name: r.item.name,
        category: r.item.category,
        qty: r.qty,
        unit: r.item.unit,
        sellPrice: Number(r.price),
        soldLast7Days: Math.max(0, Number(r.sold) || 0),
        expiryDate: r.expiry === null ? undefined : addDays(today, r.expiry),
      });
      if (parsed.success) items.push(parsed.data);
    });
    onItems(items, type!);
  };

  if (!type) {
    return (
      <>
        <p>{t.mkWhichShop}</p>
        <ul className="ways">
          {SHOP_TYPES.map((s) => (
            <li key={s.id}>
              <button type="button" className="way" onClick={() => pick(s.id)}>
                <span>
                  <strong>{lang === 'hi' ? s.hi : s.en}</strong>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <>
      <p>{t.mkHow}</p>
      <div className="field">
        <label htmlFor={searchId}>{t.mkSearch}</label>
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <ul className="mk-list">
        {shown.map(({ r, i }) => (
          <li key={`${r.item.name}-${i}`} className="mk-row" data-on={r.qty > 0}>
            <div className="mk-top">
              <span className="mk-name">
                {r.item.name} <small>{r.item.unit}</small>
              </span>
              <div className="stepper">
                <button
                  type="button"
                  className="btn btn-icon"
                  disabled={r.qty === 0}
                  onClick={() => update(i, (cur) => ({ qty: Math.max(0, cur.qty - 1) }))}
                >
                  <Minus size={20} strokeWidth={2} aria-hidden="true" />
                  <span className="sr-only">
                    {t.mkLess} {r.item.name}
                  </span>
                </button>
                <input
                  aria-label={`${t.stock}: ${r.item.name}`}
                  inputMode="numeric"
                  value={r.qty}
                  onChange={(e) => {
                    const n = Number(e.target.value.replace(/\D/g, ''));
                    update(i, { qty: Math.min(1_000_000, Number.isFinite(n) ? n : 0) });
                  }}
                />
                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={() => update(i, (cur) => ({ qty: Math.min(1_000_000, cur.qty + 1) }))}
                >
                  <Plus size={20} strokeWidth={2} aria-hidden="true" />
                  <span className="sr-only">
                    {t.mkMore} {r.item.name}
                  </span>
                </button>
              </div>
            </div>
            {r.qty > 0 && (
              <div className="mk-more">
                <label>
                  {t.price} (₹)
                  <input
                    inputMode="decimal"
                    value={r.price}
                    onChange={(e) => update(i, { price: e.target.value.replace(/[^\d.]/g, '') })}
                  />
                </label>
                <label>
                  {t.mkSold}
                  <input
                    inputMode="numeric"
                    value={r.sold}
                    onChange={(e) => update(i, { sold: e.target.value.replace(/\D/g, '') })}
                  />
                </label>
                <label>
                  {t.mkExpiry}
                  <select
                    value={r.expiry === null ? 'none' : String(r.expiry)}
                    onChange={(e) =>
                      update(i, {
                        expiry: e.target.value === 'none' ? null : Number(e.target.value),
                      })
                    }
                  >
                    {EXPIRY.map((x) => (
                      <option key={x.en} value={x.days === null ? 'none' : String(x.days)}>
                        {lang === 'hi' ? x.hi : x.en}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="field">
        <label htmlFor={addId}>{t.mkAddMissing}</label>
        <div className="mk-add">
          <input
            id={addId}
            value={extra}
            maxLength={80}
            onChange={(e) => setExtra(e.target.value)}
          />
          <button
            type="button"
            className="btn"
            disabled={!extra.trim()}
            onClick={() => {
              setRows((rs) => [
                { ...toRow({ name: extra.trim(), unit: 'pc', category: 'other' }), qty: 1 },
                ...rs,
              ]);
              setExtra('');
              setQuery('');
            }}
          >
            <Plus size={20} strokeWidth={2} aria-hidden="true" />
            {t.mkAdd}
          </button>
        </div>
      </div>
      <p className="notice" data-tone="error" role="alert">
        {error}
      </p>
      <button type="button" className="btn btn-primary mk-save" onClick={save}>
        {t.mkSave} ({chosen.length})
      </button>
    </>
  );
}

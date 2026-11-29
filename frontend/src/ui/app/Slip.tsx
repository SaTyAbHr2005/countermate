import type { PromoOffer } from '../../../../shared/core/promo';
import type { Shop } from '../../../../shared/core/schema';
import { rupees, supplierOrderMessage } from '../../../../shared/core/templates';
import type { TriageResult } from '../../../../shared/core/triage';
import { whatsappLink } from '../../../../shared/core/whatsapp';
import type { Strings } from '../i18n';
import { reasonFor } from './reasons';
import { useLang, useT } from '../i18n';

export type SheetView = 'details' | 'offer';

/** WhatsApp link with a reorder list for the shop's supplier. */
export function orderLink(shop: Shop, results: TriageResult[]): string {
  const lines = results.map((r) => ({
    name: r.item.name,
    qty: r.reorderQty ?? 0,
    unit: r.item.unit,
  }));
  return whatsappLink(supplierOrderMessage(shop.name, lines, shop.language), shop.supplierWhatsapp);
}

/** WhatsApp link asking the distributor to take back near-expiry medicine. */
export function returnLink(shop: Shop, results: TriageResult[]): string {
  const list = results
    .map(
      (r, i) =>
        `${i + 1}. ${r.item.name}: ${r.item.qty} ${r.item.unit}, expiry ${r.item.expiryDate ?? '-'}`,
    )
    .join('\n');
  return whatsappLink(
    `Return request from ${shop.name}:\n${list}\nPlease arrange pickup and credit note.`,
    shop.supplierWhatsapp,
  );
}

/** The one number that matters most for this lane, printed big on the slip. */
function figure(r: TriageResult, offer: PromoOffer | undefined, t: Strings) {
  switch (r.lane) {
    case 'clear':
      return offer?.kind === 'clearance'
        ? { main: rupees(offer.offerPrice), was: rupees(offer.mrp) }
        : { main: String(r.daysLeft ?? 0), unit: t.daysToGo };
    case 'reorder':
      return { main: String(r.reorderQty ?? 0), unit: `${r.item.unit} ${t.toOrder}` };
    case 'expired':
      return { main: String(-(r.daysLeft ?? 0)), unit: t.daysAgo };
    case 'dead':
      return { main: rupees(r.moneyAtRisk), unit: t.atRiskShort };
    case 'overstock':
      return { main: String(Math.round(r.daysOfCover ?? 0)), unit: t.ofStock };
    default:
      return { main: String(r.item.qty), unit: r.item.unit };
  }
}

interface SlipProps {
  result: TriageResult;
  offer?: PromoOffer;
  shop: Shop;
  onOpen: (view: SheetView) => void;
  onRemove: () => void;
  onSent: (message: string) => void;
}

export function Slip({ result: r, offer, shop, onOpen, onRemove, onSent }: SlipProps) {
  const t = useT();
  const lang = useLang();
  const f = figure(r, offer, t);

  let action = null;
  if ((r.lane === 'clear' || r.lane === 'dead') && offer) {
    action = (
      <button type="button" className="btn btn-slip slip-act" onClick={() => onOpen('offer')}>
        {r.lane === 'clear' ? t.makeOffer : t.makeBundle}
      </button>
    );
  } else if (r.lane === 'reorder' || r.lane === 'return') {
    action = (
      <a
        className="btn btn-slip slip-act"
        href={r.lane === 'reorder' ? orderLink(shop, [r]) : returnLink(shop, [r])}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => onSent(t.orderOpened)}
      >
        {r.lane === 'reorder' ? t.reorder : t.returnList}
      </a>
    );
  } else if (r.lane === 'expired') {
    action = (
      <button type="button" className="btn btn-slip slip-act" onClick={onRemove}>
        {t.removeShelf}
      </button>
    );
  }

  return (
    <article className="slip" data-lane={r.lane}>
      <h3 className="slip-name">
        <button type="button" className="slip-open" onClick={() => onOpen('details')}>
          {r.item.name}
        </button>
      </h3>
      <p className="slip-figure">
        {f.main}
        {f.unit && <small>{f.unit}</small>}
        {f.was && (
          <s>
            <span className="sr-only">{t.was} </span>
            {f.was}
          </s>
        )}
      </p>
      <p className="slip-reason">{reasonFor(r, lang)}</p>
      {action}
    </article>
  );
}

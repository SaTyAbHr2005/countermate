import { useEffect, useId, useState } from 'react';
import QRCode from 'qrcode';
import { MessageCircle, Printer } from 'lucide-react';
import type { PromoOffer } from '../../../../shared/core/promo';
import { LANGUAGES, LANGUAGE_LABELS, type Lang, type Shop } from '../../../../shared/core/schema';
import { reserveMessage, rupees } from '../../../../shared/core/templates';
import type { TriageResult } from '../../../../shared/core/triage';
import { normalizeIndianMobile, whatsappLink } from '../../../../shared/core/whatsapp';
import { requestPromos } from '../../services/promoClient';
import { LANE_NAMES, useLang, useT } from '../i18n';
import { orderLink, returnLink, type SheetView } from './Slip';
import { reasonFor } from './reasons';

interface ItemSheetProps {
  result: TriageResult;
  offer?: PromoOffer;
  shop: Shop;
  view: SheetView;
  onView: (v: SheetView) => void;
  onRemove: () => void;
  onSent: (message: string) => void;
  onShopChange: (patch: Partial<Shop>) => void;
  /** Called once the owner opens WhatsApp with the offer. */
  onOfferSent?: (offer: PromoOffer, qty: number) => void;
}

const round = (n: number) => Math.round(n * 10) / 10;

export function ItemSheet(props: ItemSheetProps) {
  return props.view === 'offer' && props.offer ? (
    <OfferStudio {...props} offer={props.offer} />
  ) : (
    <Details {...props} />
  );
}

function Details({ result: r, offer, shop, onView, onRemove, onSent }: ItemSheetProps) {
  const t = useT();
  const lang = useLang();
  const i = r.item;
  return (
    <>
      <p>
        <span className="slip-name" style={{ fontWeight: 700 }}>
          {LANE_NAMES[lang][r.lane]}.{' '}
        </span>
        {reasonFor(r, lang)}
      </p>
      <dl className="facts">
        <div>
          <dt>{t.stock}</dt>
          <dd>
            {i.qty} {i.unit}
          </dd>
        </div>
        <div>
          <dt>{t.soldPerDay}</dt>
          <dd>{round(r.velocity)}</dd>
        </div>
        <div>
          <dt>{t.daysLeft}</dt>
          <dd>{r.daysLeft ?? '–'}</dd>
        </div>
        <div>
          <dt>{t.daysCover}</dt>
          <dd>{r.daysOfCover === undefined ? '–' : Math.round(r.daysOfCover)}</dd>
        </div>
        <div>
          <dt>{t.price}</dt>
          <dd>{rupees(i.sellPrice)}</dd>
        </div>
        <div>
          <dt>{t.cost}</dt>
          <dd>{i.costPrice === undefined ? '–' : rupees(i.costPrice)}</dd>
        </div>
        {r.moneyAtRisk > 0 && (
          <div>
            <dt>{t.atRiskShort}</dt>
            <dd style={{ color: 'var(--stamp-text)' }}>{rupees(r.moneyAtRisk)}</dd>
          </div>
        )}
      </dl>
      <div className="actions">
        {offer && (
          <button type="button" className="btn btn-primary" onClick={() => onView('offer')}>
            {r.lane === 'clear' ? t.makeOffer : t.makeBundle}
          </button>
        )}
        {r.lane === 'clear' && !offer && <p className="src-note">{t.noOffer}</p>}
        {(r.lane === 'reorder' || r.lane === 'return') && (
          <a
            className="btn btn-primary"
            href={r.lane === 'reorder' ? orderLink(shop, [r]) : returnLink(shop, [r])}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onSent(t.orderOpened)}
          >
            {r.lane === 'reorder' ? t.reorder : t.returnList}
          </a>
        )}
        {r.lane === 'expired' && (
          <button type="button" className="btn btn-primary" onClick={onRemove}>
            {t.removeShelf}
          </button>
        )}
      </div>
    </>
  );
}

function OfferStudio({
  offer,
  shop,
  onView,
  onSent,
  onShopChange,
  onOfferSent,
  result,
}: ItemSheetProps & { offer: PromoOffer }) {
  const t = useT();
  const phoneId = useId();
  const [lang, setLang] = useState<Lang>(shop.language);
  const [written, setWritten] = useState<{
    key: string;
    text: string;
    source: 'ai' | 'template';
  } | null>(null);
  const copyKey = `${offer.id}:${lang}`;
  const copy = written?.key === copyKey ? written : null;
  const [qr, setQr] = useState('');
  const [phone, setPhone] = useState(shop.whatsapp ?? '');
  const [allLangs, setAllLangs] = useState(false);
  const langs = LANGUAGES.filter(
    (l) => allLangs || l === 'en' || l === 'hi' || l === 'hi-Latn' || l === lang,
  );

  // Keyed on the offer's content, so saving the shop's number doesn't refetch the copy.
  const offerJson = JSON.stringify(offer);
  useEffect(() => {
    let live = true;
    void requestPromos({
      shop: { name: shop.name, locality: shop.locality || shop.name },
      language: lang,
      offers: [JSON.parse(offerJson) as PromoOffer],
    }).then((res) => {
      const m = res.messages[0];
      if (live && m) setWritten({ key: copyKey, text: m.text, source: m.source });
    });
    return () => {
      live = false;
    };
  }, [offerJson, lang, copyKey, shop.name, shop.locality]);

  const itemName =
    offer.kind === 'clearance' ? offer.itemName : `${offer.slowName} + ${offer.partnerName}`;
  const price = offer.kind === 'clearance' ? offer.offerPrice : offer.bundlePrice;
  const shopNumber = normalizeIndianMobile(phone);
  const reserveLink = shopNumber
    ? whatsappLink(reserveMessage(shop.name, itemName, price, lang), shopNumber)
    : '';

  useEffect(() => {
    let live = true;
    if (!reserveLink) return;
    QRCode.toDataURL(reserveLink, { margin: 1, width: 264, color: { dark: '#16203a' } })
      .then((url) => live && setQr(url))
      .catch(() => live && setQr(''));
    return () => {
      live = false;
    };
  }, [reserveLink]);

  const phoneOk = phone === '' || shopNumber !== null;

  return (
    <>
      <button
        type="button"
        className="btn btn-ghost"
        style={{ justifySelf: 'start' }}
        onClick={() => onView('details')}
      >
        {t.back}
      </button>

      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="notice" style={{ marginBottom: 8 }}>
          {t.messageLang}
        </legend>
        <div className="chips">
          {langs.map((l) => (
            <button
              key={l}
              type="button"
              className="chip"
              aria-pressed={l === lang}
              onClick={() => setLang(l)}
            >
              {LANGUAGE_LABELS[l].split(' (')[0]}
            </button>
          ))}
          {!allLangs && (
            <button type="button" className="chip" onClick={() => setAllLangs(true)}>
              {t.moreLangs}
            </button>
          )}
        </div>
      </fieldset>

      <section aria-labelledby="msg-h" style={{ display: 'grid', gap: 10 }}>
        <h3 id="msg-h">{t.message}</h3>
        <p className="message" aria-busy={copy === null} aria-live="polite">
          {copy ? copy.text : t.writing}
        </p>
        {copy && <p className="src-note">{copy.source === 'ai' ? t.fromAi : t.fromTemplate}</p>}
        <a
          className="btn btn-primary"
          href={copy ? whatsappLink(copy.text) : undefined}
          aria-disabled={copy === null}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            if (!copy) e.preventDefault();
            else {
              onSent(t.offerOpened);
              onOfferSent?.(offer, result.item.qty);
            }
          }}
        >
          <MessageCircle size={20} strokeWidth={1.75} aria-hidden="true" />
          {t.sendWa}
        </a>
      </section>

      <section aria-labelledby="poster-h" style={{ display: 'grid', gap: 12 }}>
        <h3 id="poster-h">{t.poster}</h3>
        <div className="field">
          <label htmlFor={phoneId}>Shop WhatsApp number for the QR code</label>
          <input
            id={phoneId}
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            aria-invalid={!phoneOk}
            onChange={(e) => setPhone(e.target.value)}
            onBlur={() => {
              if (shopNumber && shopNumber !== shop.whatsapp)
                onShopChange({ whatsapp: shopNumber });
            }}
          />
          {!phoneOk && (
            <p className="notice" data-tone="error">
              Enter a 10-digit Indian mobile number, like 98765 43210.
            </p>
          )}
        </div>
        <div className="poster">
          <p className="poster-shop">
            {shop.name}
            {shop.locality ? `, ${shop.locality}` : ''}
          </p>
          <p className="poster-item">{itemName}</p>
          <p className="poster-price">{rupees(price)}</p>
          {offer.kind === 'clearance' ? (
            <p className="poster-was">
              {t.was} <s>{rupees(offer.mrp)}</s>
            </p>
          ) : (
            <p className="poster-was">Save {rupees(offer.saving)}</p>
          )}
          {reserveLink && qr && (
            <img className="poster-qr" src={qr} alt="" width={132} height={132} />
          )}
          {reserveLink && <p className="poster-scan">{t.scanToReserve}</p>}
        </div>
        {!reserveLink && <p className="src-note">{t.needNumber}</p>}
        <button type="button" className="btn" disabled={!reserveLink} onClick={() => print()}>
          <Printer size={20} strokeWidth={1.75} aria-hidden="true" />
          {t.print}
        </button>
      </section>
    </>
  );
}

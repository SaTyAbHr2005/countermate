import { useId, useState } from 'react';
import { LANGUAGES, LANGUAGE_LABELS, type Lang, type Shop } from '../../../../shared/core/schema';
import { normalizeIndianMobile } from '../../../../shared/core/whatsapp';
import { useT } from '../i18n';

interface ShopDetailsProps {
  shop: Shop;
  onSave: (patch: Partial<Shop>) => void;
}

/** Shop name, area and the two WhatsApp numbers the offers and reorders go to. */
export function ShopDetails({ shop, onSave }: ShopDetailsProps) {
  const t = useT();
  const ids = { name: useId(), area: useId(), own: useId(), supplier: useId(), lang: useId() };
  const [name, setName] = useState(shop.name === 'My shop' ? '' : shop.name);
  const [area, setArea] = useState(shop.locality);
  const [own, setOwn] = useState(shop.whatsapp ?? '');
  const [supplier, setSupplier] = useState(shop.supplierWhatsapp ?? '');
  const [lang, setLang] = useState<Lang>(shop.language);

  const ownOk = own.trim() === '' || normalizeIndianMobile(own) !== null;
  const supplierOk = supplier.trim() === '' || normalizeIndianMobile(supplier) !== null;
  const ok = name.trim().length > 0 && ownOk && supplierOk;

  return (
    <form
      className="sheet-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        onSave({
          name: name.trim().slice(0, 60),
          locality: area.trim().slice(0, 60),
          whatsapp: normalizeIndianMobile(own) ?? undefined,
          supplierWhatsapp: normalizeIndianMobile(supplier) ?? undefined,
          language: lang,
        });
      }}
    >
      <div className="field">
        <label htmlFor={ids.name}>{t.shopName}</label>
        <input
          id={ids.name}
          value={name}
          maxLength={60}
          required
          autoComplete="organization"
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor={ids.area}>{t.shopArea}</label>
        <input
          id={ids.area}
          value={area}
          maxLength={60}
          onChange={(e) => setArea(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor={ids.own}>{t.shopWhatsapp}</label>
        <input
          id={ids.own}
          inputMode="tel"
          autoComplete="tel"
          value={own}
          aria-invalid={!ownOk}
          aria-describedby={`${ids.own}-hint`}
          onChange={(e) => setOwn(e.target.value)}
        />
        <p id={`${ids.own}-hint`} className="src-note">
          {ownOk ? t.shopWhatsappHint : t.badNumber}
        </p>
      </div>
      <div className="field">
        <label htmlFor={ids.supplier}>{t.supplierWhatsapp}</label>
        <input
          id={ids.supplier}
          inputMode="tel"
          value={supplier}
          aria-invalid={!supplierOk}
          aria-describedby={`${ids.supplier}-hint`}
          onChange={(e) => setSupplier(e.target.value)}
        />
        <p id={`${ids.supplier}-hint`} className="src-note">
          {supplierOk ? t.supplierHint : t.badNumber}
        </p>
      </div>
      <div className="field">
        <label htmlFor={ids.lang}>{t.messageLang}</label>
        <select id={ids.lang} value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
          {LANGUAGES.map((l) => (
            <option key={l} value={l}>
              {LANGUAGE_LABELS[l]}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className="btn btn-primary" disabled={!ok}>
        {t.save}
      </button>
    </form>
  );
}

import { daysBetween, todayIso } from '../../../../shared/core/dates';
import type { TriageResult } from '../../../../shared/core/triage';
import type { UiLang } from '../i18n';

const n1 = (n: number) => Math.round(n * 10) / 10;

/**
 * The one-line reason on a slip, in the interface language. English comes
 * straight from the triage rules; Hindi is built from the same numbers.
 */
export function reasonFor(r: TriageResult, lang: UiLang): string {
  if (lang === 'en') return r.reason;
  const d = r.daysLeft ?? 0;
  const i = r.item;
  switch (r.lane) {
    case 'expired':
      return `${-d} दिन पहले एक्सपायर हो गया। शेल्फ़ से हटाएँ।`;
    case 'return':
      return `प्रिस्क्रिप्शन दवा ${d} दिन में एक्सपायर होगी। जो नहीं बिकेगी, सप्लायर को लौटाएँ; इसका प्रचार कभी नहीं।`;
    case 'clear':
      return `${i.qty} में से ${r.unitsAtRisk} एक्सपायरी (${d} दिन) से पहले नहीं बिकेंगे।`;
    case 'reorder':
      return i.qty === 0
        ? `स्टॉक ख़त्म, रोज़ ${n1(r.velocity)} बिकता है। ${r.reorderQty} मँगाएँ।`
        : (r.daysOfCover ?? 0) < 1
          ? `एक दिन से भी कम का स्टॉक बचा है। ${r.reorderQty} मँगाएँ।`
          : `लगभग ${Math.floor(r.daysOfCover ?? 0)} दिन का स्टॉक बचा है। ${r.reorderQty} मँगाएँ।`;
    case 'dead': {
      const idle = i.lastSoldDate ? daysBetween(i.lastSoldDate, todayIso()) : undefined;
      return idle === undefined
        ? 'कोई बिक्री दर्ज नहीं। किसी तेज़ बिकने वाले सामान के साथ जोड़ी में बेचें।'
        : `${idle} दिन से कोई बिक्री नहीं। किसी तेज़ बिकने वाले सामान के साथ जोड़ी में बेचें।`;
    }
    case 'overstock':
      return r.daysOfCover === undefined
        ? 'इस हफ़्ते कोई बिक्री नहीं हुई।'
        : `मौजूदा रफ़्तार से ${Math.round(r.daysOfCover)} दिन का स्टॉक है। अभी और न मँगाएँ।`;
    default:
      return 'अच्छी रफ़्तार से बिक रहा है।';
  }
}

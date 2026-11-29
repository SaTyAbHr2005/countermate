import type { Lang } from './schema.js';

/**
 * Built-in message copy. These run when the AI copywriter is unavailable, so
 * every feature keeps working offline or under rate limits. English, Hindi
 * and Hinglish are written by hand; other languages fall back to English.
 */

export function rupees(n: number): string {
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

type TemplateLang = 'en' | 'hi' | 'hi-Latn';
const pick = (lang: Lang): TemplateLang => (lang === 'hi' || lang === 'hi-Latn' ? lang : 'en');

function whenText(daysLeft: number, lang: TemplateLang): string {
  const table = {
    en: ['today', 'tomorrow', `in ${daysLeft} days`],
    hi: ['आज', 'कल', `${daysLeft} दिन में`],
    'hi-Latn': ['aaj', 'kal', `${daysLeft} din mein`],
  }[lang];
  return daysLeft <= 0 ? table[0]! : daysLeft === 1 ? table[1]! : table[2]!;
}

export interface ShopLine {
  shopName: string;
  locality: string;
}

export interface ClearanceInput extends ShopLine {
  itemName: string;
  unit: string;
  unitsLeft: number;
  mrp: number;
  offerPrice: number;
  daysLeft: number;
}

export function clearanceMessage(input: ClearanceInput, lang: Lang): string {
  const l = pick(lang);
  const { shopName, locality, itemName, unit, unitsLeft, mrp, offerPrice, daysLeft } = input;
  const when = whenText(daysLeft, l);
  if (l === 'hi') {
    return `${shopName}, ${locality} का आज का ऑफ़र: ${itemName} सिर्फ़ ${rupees(offerPrice)} (MRP ${rupees(mrp)})। केवल ${unitsLeft} ${unit} बचे हैं, ${when} तक इस्तेमाल करें। जवाब देकर अपना सामान रखवा लें।`;
  }
  if (l === 'hi-Latn') {
    return `${shopName}, ${locality} ka aaj ka offer: ${itemName} sirf ${rupees(offerPrice)} (MRP ${rupees(mrp)}). Bas ${unitsLeft} ${unit} bache hain, best before ${when}. Reply karke apna rakhwa lijiye.`;
  }
  return `${shopName}, ${locality}: ${itemName} at ${rupees(offerPrice)} instead of ${rupees(mrp)}. Only ${unitsLeft} ${unit} left, best before ${when}. Reply to have one kept aside for you.`;
}

export interface BundleInput extends ShopLine {
  slowName: string;
  partnerName: string;
  bundlePrice: number;
  saving: number;
}

export function bundleMessage(input: BundleInput, lang: Lang): string {
  const { shopName, locality, slowName, partnerName, bundlePrice, saving } = input;
  const l = pick(lang);
  if (l === 'hi') {
    return `${shopName}, ${locality}: ${partnerName} के साथ ${slowName} लीजिए, दोनों सिर्फ़ ${rupees(bundlePrice)} में (${rupees(saving)} की बचत)। स्टॉक सीमित है।`;
  }
  if (l === 'hi-Latn') {
    return `${shopName}, ${locality}: ${partnerName} ke saath ${slowName} lijiye, dono sirf ${rupees(bundlePrice)} mein (${rupees(saving)} ki bachat). Stock limited hai.`;
  }
  return `${shopName}, ${locality}: get ${slowName} with ${partnerName} for ${rupees(bundlePrice)} together and save ${rupees(saving)}. Limited stock.`;
}

/** What a customer sends after scanning the poster QR code. */
export function reserveMessage(
  shopName: string,
  itemName: string,
  price: number,
  lang: Lang,
): string {
  const l = pick(lang);
  if (l === 'hi')
    return `नमस्ते ${shopName}, कृपया मेरे लिए ${itemName} (${rupees(price)}) रख दीजिए। मैं आज ले जाऊँगा/जाऊँगी।`;
  if (l === 'hi-Latn')
    return `Namaste ${shopName}, please mere liye ${itemName} (${rupees(price)}) rakh dijiye. Main aaj le jaunga/jaungi.`;
  return `Hi ${shopName}, please keep ${itemName} (${rupees(price)}) aside for me. I will pick it up today.`;
}

export interface OrderLine {
  name: string;
  qty: number;
  unit: string;
}

export function supplierOrderMessage(shopName: string, lines: OrderLine[], lang: Lang): string {
  const l = pick(lang);
  const list = lines.map((x, i) => `${i + 1}. ${x.name}: ${x.qty} ${x.unit}`).join('\n');
  if (l === 'hi') return `${shopName} का ऑर्डर:\n${list}\nकृपया डिलीवरी का समय बताइए।`;
  if (l === 'hi-Latn') return `${shopName} ka order:\n${list}\nDelivery ka time bata dijiye.`;
  return `Order from ${shopName}:\n${list}\nPlease confirm the delivery time.`;
}

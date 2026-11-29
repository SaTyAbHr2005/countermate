import { bundleOffer, clearanceOffer, findBundlePartner } from './pricing.js';
import type { PromoOffer } from './promo.js';
import type { TriageResult } from './triage.js';

/**
 * Turns triage results into the offers worth promoting: a clearance price for
 * stock that will not sell before expiry, and a bundle for dead stock.
 * Expired and prescription items are never included.
 */
export function buildPromoOffers(results: TriageResult[]): PromoOffer[] {
  const offers: PromoOffer[] = [];
  for (const r of results) {
    if (r.lane === 'clear' && r.daysLeft !== undefined) {
      const offer = clearanceOffer(r.item, r.daysLeft);
      if (offer) {
        offers.push({
          kind: 'clearance',
          id: r.item.id,
          itemName: r.item.name,
          unit: r.item.unit,
          unitsLeft: Math.max(1, Math.round(r.item.qty)),
          mrp: r.item.sellPrice,
          offerPrice: offer.offerPrice,
          daysLeft: r.daysLeft,
        });
      }
    } else if (r.lane === 'dead') {
      const partner = findBundlePartner(r, results);
      const bundle = partner && bundleOffer(r.item, partner.item);
      if (bundle) {
        offers.push({
          kind: 'bundle',
          id: r.item.id,
          slowName: r.item.name,
          partnerName: bundle.partner.name,
          bundlePrice: bundle.bundlePrice,
          saving: bundle.saving,
        });
      }
    }
  }
  return offers;
}

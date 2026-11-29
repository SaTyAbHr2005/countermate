# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Owners and counter staff of independent neighbourhood shops in India: kirana stores, bakeries, chemists and small boutiques. They work at the counter between customers, in short bursts, on a phone and on a counter laptop or PC; both must work equally well. Many are not comfortable with software, read English as a second language and are more at home in Hindi or a regional language. Their stock records today are paper registers, supplier bills or a basic spreadsheet.

Secondary audience: people evaluating the product (judges, partners), who open the public demo once and need to understand it within a minute.

## Product Purpose

CounterMate turns a shop's daily stock list into decisions and ready-to-send promotions. Every item is triaged (expired, return to distributor, clear now, reorder, dead stock, overstock, healthy), the money at risk is shown in rupees, and anything that needs to move gets a WhatsApp message and a printable QR shelf poster. Signed-in shops keep a daily history, so sales speed, trends and promotion results come from their own records, and an assistant answers questions about their own shop.

Success: a shopkeeper with no training opens it, loads their stock, and within two minutes has sent one offer and placed one reorder. Less stock expires, fewer fast sellers run out.

## Positioning

The numbers are decided by transparent rules, not by the AI: only units that will not sell before expiry are discounted, prices never go below cost, prescription medicine is never advertised, and every AI-written message is checked against the computed price before it is shown. The shelf poster's QR code turns an in-store display into a WhatsApp ordering channel for the neighbourhood, which is how a corner shop answers 10-minute delivery apps.

## Operating Context

- Input: a pasted or uploaded spreadsheet (about 60 column spellings, Indian day-first dates, rupee amounts), the demo shop, and photo-of-register and voice entry.
- Output channels: WhatsApp (wa.me links, no Business API), printed A5/A4 posters, supplier WhatsApp messages.
- Used in bursts at the counter, sometimes with poor connectivity; the core triage runs in the browser.
- Prices in rupees with Indian number grouping (₹1,25,000).

## Capabilities and Constraints

- Built: CSV ingest with row-level errors, triage engine, pricing and bundles, WhatsApp links, multilingual templates, promo API (Gemini, then Groq, then templates), Google sign-in, MongoDB Atlas history (snapshots, promotions), health endpoint.
- To build in the UI phase: story page, app shell, triage board, item detail, promo studio, poster with QR, supplier reorder, history and trends, assistant chat, and four ways in without a spreadsheet: Make my stock list (starter catalogue per shop type, plus and minus buttons, expiry chips), photo of the register or a supplier bill with a check screen, voice entry and camera barcode scan, plus a downloadable template.
- Interface labels: English, Hindi and more Indian languages. Promotional copy already supports en, hi, Hinglish, mr, bn, ta, te, or.
- No login is required to try the product: the demo shop with 30 days of history is public.
- Free tools and tiers only; deployed on Vercel.
- The assistant must stay on the shop's own data and topics, refuse anything else, never invent prices, and give no medical advice.

## Brand Commitments

Name: CounterMate. Tagline: "What to clear, what to reorder, who to tell." Voice: warm, plain, shopkeeper to shopkeeper; short sentences, no jargon, no hype.

## Evidence on Hand

- Demo shops in `shared/data/sampleShops.ts` (Laxmi General Store, Sweet Crumb Bakery, CarePlus Chemist) with 30 days of generated history.
- No real customers, testimonials, usage numbers or press exist; none may be invented.

## Product Principles

1. One clear next action per item, in words a shopkeeper uses.
2. Rupees first: show what is at stake in money, not percentages.
3. The rules decide the numbers; the AI only writes words, and is always checked.
4. Works for someone who has never used an app like this: big targets, few choices per screen, nothing that needs a manual.
5. Never lose the owner's data or trust: confirm before saving anything read from a photo, explain every suggestion.

## Accessibility & Inclusion

WCAG 2.2 AA contrast, full keyboard use, screen-reader labels, reduced-motion support, touch targets of at least 44px, readable at arm's length on a phone, and labels available in Indian languages.

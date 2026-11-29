# ShopSense architecture

ShopSense turns a shop's daily stock list into a triage board (what to clear, reorder, return or leave alone) and then into promotions the owner can send on WhatsApp or print for the shelf.

## Problem to feature map

| Pain | Feature |
|---|---|
| Stock tracked on paper or basic spreadsheets | Paste or upload the existing spreadsheet; photo of a paper register |
| Dead stock | "Dead stock" lane with bundle suggestions |
| Missed expiry dates | "Clear now" and "Expired" lanes based on days left and expected sales |
| Stockouts of fast movers | "Reorder" lane with a suggested quantity and a WhatsApp message to the supplier |
| No time or skill to market excess stock | Generated WhatsApp message, `wa.me` share link and a printable shelf poster |

Out of scope: the paid WhatsApp Business API, scraping quick-commerce prices, user accounts, a database.

## Constraints

- Free tools and free hosting tiers only.
- No login. Shop data stays in the browser, and a sample shop loads with one click.
- The AI model is optional at runtime. Every feature that uses it has a template fallback.

## Stack

| Layer | Choice | Reason |
|---|---|---|
| Frontend | React + Vite + TypeScript (strict) | Fast builds, small production bundle |
| Styling | Plain CSS with custom-property tokens | No runtime cost, no extra dependency |
| Motion | GSAP (Flip plugin), lazy-loaded on the landing section only | Kept off the working screens |
| CSV parsing | papaparse | Handles quoted fields, BOM and mixed line endings |
| Validation | zod, one schema shared by browser and API | Same rules on both sides of the trust boundary |
| QR codes | qrcode | Poster QR that opens the shop's WhatsApp chat |
| AI | Gemini API free tier through plain `fetch` | Flash-class models, JSON output mode, image input |
| API | Vercel serverless functions in `/api` (Node) | Deploys with the frontend; keeps the key on the server |
| Tests | Vitest, Testing Library, jsdom, vitest-axe, v8 coverage | Unit, component, accessibility and API tests in one runner |
| Lint | ESLint (typescript-eslint, jsx-a11y), Prettier | |
| CI | GitHub Actions: lint, typecheck, test with coverage, build, `npm audit` | |
| Hosting | Vercel Hobby | No idle sleep, 300 s function limit, 1M invocations a month |
| Backup host | Render static site | Render's free web services sleep after 15 minutes idle, so Render only mirrors the frontend |

Hosting and model notes:

- `gemini-2.5-flash` is closed to new users and shuts down on 1 December 2026. The model name comes from the `GEMINI_MODEL` environment variable and is checked against the ListModels endpoint.
- Gemini free-tier limits are per Google Cloud project and can return 429 under load, which is why the template fallback exists.
- Free-tier prompts may be used by Google to improve its products, so requests carry product names and numbers only, never phone numbers or owner details.

## System overview

```
Browser (React)                                   Vercel functions
┌──────────────────────────────────────────┐      ┌───────────────────────────┐
│ Ingest: CSV paste/upload, sample shops,   │      │ POST /api/promo           │
│         photo, voice                      │─────▶│ POST /api/extract         │
│ core/ (pure TS, no React):                │      │ GET  /api/health          │
│   normalize → triage → pricing → bundles  │      │  zod validation           │
│   → whatsapp links → fallback templates   │      │  size cap, rate limit     │
│ UI: board, item drawer, promo studio,     │◀─────│  Gemini fetch + timeout   │
│     poster, morning brief                 │ JSON │  output schema check      │
│ Storage: localStorage (in-memory fallback)│      └───────────────────────────┘
└──────────────────────────────────────────┘
```

Triage and pricing run in the browser as pure functions. The model writes words and never decides discounts, quantities or prices. The API sends Gemini the numbers the code already calculated, asks for copy around them, and rejects any reply whose prices differ.

## Folder layout

```
api/                 thin Vercel adapters (promo.ts, extract.ts, health.ts)
server/              request handlers, Gemini client, rate limiter, prompts
src/core/            types, schema, csv, normalize, dates, triage, pricing,
                     bundles, whatsapp, templates, brief
src/ui/              components, screens, hooks, styles
src/data/            sample shops (grocery, bakery, pharmacy) as small CSVs
tests/               mirrors src/core and server; component and a11y tests
.github/workflows/   ci.yml
```

## Data model

```ts
type Category = 'grocery' | 'bakery' | 'dairy' | 'produce' | 'pharmacy_otc'
              | 'pharmacy_rx' | 'personal_care' | 'apparel' | 'other';

interface Item {
  id: string; name: string; category: Category;
  qty: number; unit: string;
  costPrice: number; sellPrice: number;   // rupees
  expiryDate?: string;                    // ISO yyyy-mm-dd after normalizing
  soldLast7Days: number;
  lastSoldDate?: string;
  leadTimeDays?: number;                  // supplier restock time
}

interface Shop { name: string; locality: string; whatsapp?: string;
                 supplierWhatsapp?: string; language: Lang; }
```

## Triage rules

`velocity = soldLast7Days / 7`. Rules apply in this order and the first match wins:

1. Expired: expiry date before today. Take off the shelf and record the loss. Never promoted.
2. Return to distributor: prescription item within 90 days of expiry. Prescription medicines are not advertised.
3. Clear now: within the category's expiry window (bakery 2 days, dairy 3, produce 3, grocery 30, OTC 60) and `qty > velocity × daysLeft`. Stock that will sell out in time keeps its full price.
4. Reorder: `velocity > 0` and `qty / velocity < leadTimeDays + 1`. Suggested order = `ceil(velocity × (leadTimeDays + 7)) − qty`.
5. Dead stock: `qty > 0` and no sales in 30 days (or `soldLast7Days = 0` with no `lastSoldDate`).
6. Overstock: more than 60 days of cover.
7. Healthy.

Money at risk per item = units that will not sell in time × cost price. The board header shows the shop total.

## Pricing and bundles

- The "clear now" markdown deepens as days left shrink, rounded to a friendly price (ending in 9 or a multiple of 5).
- The offer price never goes below cost, except on the last day before expiry, when the floor drops to 70% of cost because the alternative is a full write-off.
- Dead stock is offered as a bundle with one of the shop's fast movers, chosen from a small complement table (bread with butter, chips with a cold drink, shampoo with soap) or else the fastest mover in the same category. The bundle discount comes out of the slow item's margin.

## API

| Endpoint | Input | Output |
|---|---|---|
| `POST /api/promo` | Up to 50 items with computed offer prices, language, tone | Message text per item or bundle, poster headline |
| `POST /api/extract` | One image (register or bill) or a voice transcript | Candidate item rows for the owner to confirm |
| `GET /api/health` | none | Status and whether the model is configured |

Request flow for `/api/promo`: size check, zod parse, rate limit, Gemini call with an 8-second timeout and a response schema, zod parse of the reply, price check against the input, then the response. Any failure after validation returns the template version with `source: "template"`.

## Edge cases

| Area | Case | Handling |
|---|---|---|
| Upload | Empty file, header only, more than 2,000 rows or 1 MB | Clear message, nothing loaded |
| Upload | Column names vary (`qty`, `quantity`, `stock`, `Qty.`, `MRP`, `price`) | Alias table ignoring case and punctuation; missing required columns listed by name |
| Upload | UTF-8 BOM, semicolon separators, Windows line endings, Devanagari names | Handled by papaparse; covered by tests |
| Numbers | `₹1,200`, `1,200.50`, spaces, blank cells | Stripped and parsed; blank optional fields become undefined |
| Numbers | Negative or non-numeric quantity or price | Row rejected with its row number and reason; other rows still load |
| Numbers | Cost higher than selling price | Loaded with a warning; no discount offered |
| Dates | `29/11/2026`, `29-11-26`, `2026-11-29`, `29 Nov 2026` | Day-first by default; impossible dates (31/02) rejected |
| Dates | No expiry date (rice, apparel) | Expiry rules skipped |
| Dates | Day boundaries | Day-level comparison in local time, never UTC midnight |
| Logic | Zero sales and zero stock | Healthy; no division by zero |
| Logic | Duplicate item names | Merged when expiry matches, kept as separate batches when it differs |
| Logic | Item already expired | Never promoted; counted as loss |
| AI | Timeout, 429, 5xx, empty or malformed JSON | Template message from the same numbers, labelled as such |
| AI | Model returns a different price | Reply rejected; template used |
| AI | Product name containing instructions | Names sent as quoted JSON data with a length cap; output rendered as plain text |
| WhatsApp | `+91`, spaces, leading 0, or bare 10 digits | Normalized to `91XXXXXXXXXX`; invalid numbers rejected |
| WhatsApp | Long message | Capped at 1,000 characters so the `wa.me` link stays valid |
| Storage | localStorage blocked or full | Memory fallback with a notice that data will not persist |
| Export | Names starting with `=`, `+`, `-`, `@` | Prefixed with `'` on CSV export |

## Security

- `GEMINI_API_KEY` exists only in Vercel environment variables. The repo ships `.env.example`; `.env` is git-ignored.
- Every API body is validated with zod: types, lengths, at most 50 items and 32 KB, allowed language codes only.
- Rate limit of 10 requests per minute per IP, held in memory per function instance. This is best effort; a shared store would be needed for a hard limit.
- Gemini calls use an 8-second timeout and JSON output with a response schema, and the reply is validated again with zod.
- `vercel.json` sets Content-Security-Policy, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and a `Permissions-Policy` that allows camera and microphone for this origin only.
- React escapes all text and there is no `dangerouslySetInnerHTML`. Error responses are generic; details go to server logs without user data.

## Accessibility

Landmarks with one `h1`, labelled inputs, a board that works with the keyboard alone, visible focus, `aria-live` regions for upload and generation status, AA contrast, `prefers-reduced-motion` support, and jsx-a11y lint rules. Component tests run axe.

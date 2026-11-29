# CounterMate architecture

CounterMate turns a shop's daily stock list into a triage board (what to clear, reorder, return or leave alone) and then into promotions the owner can send on WhatsApp or print for the shelf. Shops that sign in keep a daily history, so sales speed, trends and promotion results come from their own records.

## Problem to feature map

| Pain | Feature |
|---|---|
| Stock tracked on paper or basic spreadsheets | Paste or upload the existing spreadsheet; photo of a paper register |
| Dead stock | "Dead stock" lane with bundle suggestions |
| Missed expiry dates | "Clear now" and "Expired" lanes based on days left and expected sales |
| Stockouts of fast movers | "Reorder" lane with a suggested quantity and a WhatsApp message to the supplier |
| No time or skill to market excess stock | Generated WhatsApp message, `wa.me` share link and a printable shelf poster |

| Decisions made on guesswork | Daily history: real sales speed per item, week-on-week trends, rupees recovered by each promotion |

Out of scope: the paid WhatsApp Business API and scraping quick-commerce prices.

## Constraints

- Free tools and free hosting tiers only.
- Anyone can try it without an account: a demo shop with 30 days of history loads with one click. Shops that sign in with Google keep their own records.
- The AI model is optional at runtime. Every feature that uses it has a template fallback.
- The database is optional for the demo: without it, sign-in is switched off and everything else works.

## Stack

| Layer | Choice | Reason |
|---|---|---|
| Frontend | React + Vite + TypeScript (strict) | Fast builds, small production bundle |
| Styling | Plain CSS with custom-property tokens | No runtime cost, no extra dependency |
| Motion | GSAP (Flip plugin), lazy-loaded on the landing section only | Kept off the working screens |
| CSV parsing | papaparse | Handles quoted fields, BOM and mixed line endings |
| Validation | zod, one schema shared by browser and API | Same rules on both sides of the trust boundary |
| QR codes | qrcode | Poster QR that opens the shop's WhatsApp chat |
| AI | Gemini API free tier through plain `fetch`, with Groq (`openai/gpt-oss-120b`, free tier) as the backup | JSON output from both; templates if both fail |
| API | Vercel serverless functions in `/api` (Node) | Deploys with the frontend; keeps the key on the server |
| Database | MongoDB Atlas (free M0) with the official driver | A daily snapshot is naturally one document; one cached client per function instance |
| Sign-in | Google Identity Services, verified on the server with `jose` | No passwords to store; sessions are signed HttpOnly cookies |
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
Browser (React)                                Vercel functions                 External
┌───────────────────────────────────────┐     ┌──────────────────────────┐
│ Ingest: CSV paste/upload, demo shops   │     │ /api/promo   ───────────────────▶ Gemini API
│ core/ (pure TS, no React):             │     │ /api/auth    ───────────────────▶ Google JWKS
│   normalize → history → triage →       │────▶│ /api/shop                │
│   pricing → bundles → whatsapp links   │     │ /api/snapshots ─────────────────▶ MongoDB Atlas
│   → fallback templates                 │◀────│ /api/promotions          │
│ UI: board, promo studio, poster,       │JSON │ /api/health              │
│     trends, weekly report              │     │ size cap · rate limit ·  │
│ Demo shop: sample stock + 30-day       │     │ origin check · zod ·     │
│     history, no network needed         │     │ session cookie · per-shop│
└───────────────────────────────────────┘     │ query scoping            │
                                               └──────────────────────────┘
```

Triage and pricing run in the browser as pure functions. The model writes words and never decides discounts, quantities or prices. The API sends Gemini the numbers the code already calculated, asks for copy around them, and rejects any reply whose prices differ.

## Folder layout

```
api/                 Vercel entry points, one small file per route
backend/             request handlers, sign-in and sessions, MongoDB access,
                     Gemini client, rate limiting, shared HTTP helpers
frontend/            the React app
  index.html
  public/            static files (favicon)
  src/ui/            screens, components and styles
  src/services/      browser clients for the API
shared/              code both sides import
  core/              schema, dates, numbers, ingest, triage, pricing, offers,
                     history, promo contract, WhatsApp links, templates
  data/              demo shops and their 30-day history
tests/               backend/, frontend/, shared/ mirror the folders above;
                     helpers/ holds the in-memory MongoDB fake
docs/                ARCHITECTURE.md
.github/workflows/   ci.yml
```

`frontend/` never imports from `backend/`, and `backend/` never imports from `frontend/`; both depend only on `shared/`.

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
| `POST /api/assistant` | A question (max 500 characters) and the shop's computed triage, history and offers | A checked answer and the item names it used |
| `GET /api/health` | none | Status and whether the model is configured |
| `GET /api/auth` | Session cookie | Signed-in shop, or the public Google client id |
| `POST /api/auth` | Google ID token and its nonce | Session cookie; creates the shop on first sign-in |
| `DELETE /api/auth` | none | Clears the session cookie |
| `GET` / `PUT /api/shop` | Shop profile | The signed-in shop's profile |
| `GET /api/snapshots?days=N` | Up to 90 days | Daily stock snapshots, oldest first |
| `POST /api/snapshots` | Today's date (one day either side) and up to 2,000 items | Saves one snapshot per shop per day |
| `GET /api/summary?days=N` | 1 to 366 days | Turnover, units and stock value per day and month, and the top items |
| `GET` / `POST` / `PATCH /api/promotions` | Promotion sent, or units sold | Promotion log with results |

## Data model in MongoDB

| Collection | Document | Index |
|---|---|---|
| `shops` | `{ _id: shopId, profile, createdAt, updatedAt }` | `_id` |
| `snapshots` | `{ shopId, date: "yyyy-mm-dd", items: Item[], savedAt }` | unique `{ shopId, date }` |
| `promotions` | `{ shopId, offerId, kind, itemName, unitPrice, unitsOffered, soldUnits, sentAt }` | `{ shopId, sentAt }` |

The shop id comes from the Google account and is only ever read from the signed session, never from a request body. Every query includes it.

## Decision support from history

- **Sales speed:** a drop in stock between two daily snapshots is that day's sales; a rise means a delivery arrived, so that day is skipped. After three days of history this replaces the sheet's "sold last 7 days" column.
- **Trends:** the last 7 days of sales against the 7 before, marked up, down or steady at ±15%.
- **Promotion results:** units sold out of units offered and the rupees they brought in, per promotion and in total.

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

- `GEMINI_API_KEY`, `MONGODB_URI` and `SESSION_SECRET` exist only in Vercel environment variables (and a git-ignored local `.env`).
- Sign-in uses Google's redirect flow (no embedded frame or popup, so it works with third-party cookies blocked). The browser checks a random `state` on return, and the server checks the token's `nonce` against the one the browser created, so a stolen token cannot be replayed. Google ID tokens are verified for signature (RS256 against Google's keys), issuer, audience and expiry. Sessions are HS256 JWTs with a 7-day lifetime in an `HttpOnly; Secure; SameSite=Lax` cookie, signed with a secret of at least 32 characters.
- Every request that changes data must carry an `Origin` matching the site, which together with `SameSite=Lax` blocks CSRF.
- Shop isolation: the shop id comes only from the session, and every MongoDB filter includes it, so one shop cannot read or change another's records even with a guessed id.
- Limits: 90 days per history request, 2,000 items per snapshot, 1 MB per snapshot body, 200 logged promotions per shop per day, 60 account requests per minute per address.
- Storage errors return a generic 503 with a request id; the connection string never appears in responses or logs.
- The assistant refuses off-topic, medical and rule-changing questions before any model call, sends the model only the shop's computed numbers, and rejects any answer containing a number, rupee amount, link or contact the app did not supply; it then answers from the triage rules instead.
- Signing out clears the shop data on the device, demo shops are never synced to an account, and autosave only sends changes made in the session.
- Every API body is validated with zod: types, lengths, at most 50 items and 32 KB, allowed language codes only.
- Rate limit of 10 requests per minute per IP, held in memory per function instance. This is best effort; a shared store would be needed for a hard limit.
- Gemini calls use an 8-second timeout and JSON output with a response schema, and the reply is validated again with zod.
- `vercel.json` sets Content-Security-Policy, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and a `Permissions-Policy` that allows camera and microphone for this origin only.
- React escapes all text and there is no `dangerouslySetInnerHTML`. Error responses are generic; details go to server logs without user data.

## Accessibility

Landmarks with one `h1`, labelled inputs, a board that works with the keyboard alone, visible focus, `aria-live` regions for upload and generation status, AA contrast, `prefers-reduced-motion` support, and jsx-a11y lint rules. Component tests run axe.

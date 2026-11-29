# CounterMate

**What to clear, what to reorder, who to tell.**

Live: **https://countermate-gamma.vercel.app** (no login needed: tap *Open the demo shop*)

CounterMate is a stock and promotion assistant for independent neighbourhood shops in India: kirana stores, bakeries, chemists and small boutiques. The owner loads the stock they already keep, and CounterMate sorts every item into what needs doing today, shows the rupees at stake, writes the WhatsApp offer and prints a shelf poster with a QR code. Shops that sign in keep a daily history, see their sales trends on a dashboard, and can ask an assistant questions about their own shop.

## Chosen vertical

**ShopSense: AI-powered inventory and hyperlocal promo assistant.** Small shops track stock on paper or in a basic spreadsheet, so stock expires on the shelf, fast sellers run out, and slow stock ties up money. Quick-commerce apps compete on speed and offers, and the shop owner has no time to market excess stock on WhatsApp or in the store. CounterMate is built around that owner: short bursts of use at the counter, mostly on a phone, often more comfortable in Hindi than English.

## Approach and logic

The one rule behind every design choice: **the rules decide the numbers; the AI only writes words, and every word is checked.**

### 1. Triage (pure functions, `shared/core/triage.ts`)

Each item goes into exactly one lane. Rules run in a fixed order and the first match wins:

| Lane | Rule |
|---|---|
| Expired | Stock left and the expiry date has passed |
| Send back to supplier | Prescription medicine expiring within 90 days that will not sell in time. It is never discounted or advertised |
| Clear now | Close to expiry (2 days for bakery, 3 for dairy and produce, 30 for grocery, 60 for OTC medicine) and some units will not sell before then at the current pace |
| Reorder | Stock runs out before the next delivery could arrive. Order enough for lead time plus 7 days |
| Not selling | No sales in 30 days. Pair it with a fast seller as a bundle |
| Too much stock | More than 60 days of stock at the current pace |
| Selling well | Everything else |

Money at risk counts only the units that will not sell in time, valued at cost.

### 2. Pricing (`shared/core/pricing.ts`)

- Clearance discounts grow as expiry gets closer (10% to 40%) and are rounded to prices a shopkeeper would write on a board.
- **Never below cost.** On the final selling day only, the floor drops to 70% of cost, because that still beats throwing the stock away.
- Dead stock is bundled with a complementary fast seller (bread with butter, chips with a cold drink, oil with atta).

### 3. AI writes words around fixed numbers

- **Offer messages** (`backend/promo.ts`): Gemini writes the WhatsApp message in English, Hindi, Hinglish, Marathi, Bengali, Tamil, Telugu or Odia, with Groq as a backup. A message is used only if it quotes the computed price and contains no other rupee amount, link, phone number or long number. Otherwise a built-in template is used.
- **Ask CounterMate** (`shared/core/assistant.ts`, `backend/assistant.ts`) answers questions about this shop only:
  - Off-topic questions, attempts to change its rules ("ignore your instructions") and medical questions are refused **before** any model is called.
  - The model sees only the shop's computed numbers, sent as data.
  - Every number in the answer must be one the app supplied, and every rupee amount must match a real price, offer or risk figure. Links and contacts are rejected.
  - If a check fails or both models are down, it answers from the triage rules instead.
  - Each answer lists the items it was based on.

### 4. Decision support from history (`shared/core/history.ts`)

Signed-in shops save one stock snapshot per day. From consecutive days CounterMate works out real sales per item (deliveries are detected and skipped), compares the last week with the week before to spot rising and falling items, and records how many units each offer actually sold and what it brought back.

## How the solution works

1. **Get stock in, with or without a spreadsheet:**
   - **Make my stock list:** pick the shop type, tap + on the items you have from a ready list, and add price and expiry.
   - **Upload a sheet or paste from Excel:** about 60 column spellings, Indian day-first dates and ₹ amounts are understood. Bad rows are listed by row number and never silently dropped.
   - **Download a template.**
   - **Try a demo shop:** a kirana, a bakery or a chemist, each with 30 days of history.
2. **The board** shows the money at risk, three "Do this now" cards, then each lane in its own paper colour. Every slip has one button that does the job: Make offer, Reorder, Return list or Remove from shelf.
3. **Offer studio:** pick a language, *Send on WhatsApp* (a `wa.me` link, no Business API needed), and print an A4 shelf poster. Its QR code opens a WhatsApp chat with the shop to keep one aside.
4. **Reorder:** one tap sends the whole reorder list to the supplier's WhatsApp.
5. **Dashboard:**
   - Sales turnover in rupees for the last 7 days, this month, the last 3 months or 12 months, with units sold and the daily average.
   - Daily bars for shorter periods; monthly bars and a month-by-month table for 12 months.
   - Stock value over time and the top 10 items by turnover.
   - Money at risk by lane, per-item 14-day trends and offer results.
   - Demo shops come with a year of sample history, so every view works without uploading anything.
6. **Guests and signed-in shops.** Without signing in, everything for today works: the board, offers, posters, reorders and the assistant. The guest's own list is kept only until they close the page, and the dashboard shows a sign-in prompt in place of sales history. **Signing in with Google** saves each day's stock to the shop's account, so history, monthly and yearly turnover and offer results build up across days and devices. The triage runs entirely in the browser, so the board works offline.

```
Browser (React)                     Vercel functions (/api)          External
triage, pricing, offers  ──────▶  promo, assistant  ──────────▶  Gemini, then Groq
board, dashboard, posters          auth, shop, snapshots,  ─────▶  MongoDB Atlas
                                   promotions, health      ─────▶  Google sign-in
```

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Design system: [DESIGN.md](DESIGN.md).

## Assumptions

- The owner has a smartphone with WhatsApp; customers and suppliers are reached through WhatsApp links rather than a paid Business API.
- Today's sales speed comes from the "sold in the last 7 days" figure in the sheet or the list maker; saved daily history drives the dashboard's per-item trends and offer results.
- When cost price is unknown, a discount never exceeds 25% of the selling price.
- Starter catalogues list common product names only; the owner enters every price, so nothing claims to be a current rate.
- Prescription medicine is never promoted, whatever the stock level.
- Demo history (a year) is generated deterministically from the demo stock, with busier weekends and festive months, and is labelled as sample data.
- Turnover is estimated as units sold (the drop in stock between days, ignoring deliveries) times the selling price. The app sees stock counts, not individual bills.
- Long-range sales are added up on the server, which reads only item names, quantities and prices, so a year of history returns a few KB.

## How each evaluation area is addressed

| Area | What is in the code |
|---|---|
| **Problem alignment** | Expiry, dead stock, stockouts, no time to market, and paper records each map to a feature above |
| **Code quality** | TypeScript strict mode. Pure business logic in `shared/core`, thin API handlers in `backend/`, one small file per route in `api/`. ESLint (including jsx-a11y) and Prettier |
| **Security** | See the list below |
| **Efficiency** | Triage runs in the browser. Three.js, GSAP and Lenis load only on the story page, after first paint, and the 3D pauses off screen. Fonts are self-hosted and load per script. The API is serverless with short timeouts |
| **Testing** | 269 Vitest tests: triage, pricing, ingest, history, templates, assistant guardrails, every API handler, sign-in, data deletion, and UI flows with axe accessibility checks. About 92% statement coverage, with minimum coverage levels that fail CI if it drops. CI runs lint, typecheck, coverage, build and `npm audit` on every push |
| **Accessibility** | WCAG 2.2 AA contrast in both themes, labelled controls, full keyboard use, focus moved on page and step changes, `aria-live` updates, 44 to 48 px touch targets, `prefers-reduced-motion`, and an interface in English and Hindi |

**Security details:**

- zod schemas validate every API body, with size caps.
- Rate limits apply per client.
- A strict Content-Security-Policy and security headers are set in `vercel.json`.
- Google sign-in uses the redirect flow with `state` and `nonce` checks.
- Sessions use an HttpOnly, SameSite cookie, with an Origin check against CSRF.
- Every database query is scoped to the signed-in shop.
- A signed-in owner can erase all of their shop's data from the app in one step.
- AI output is never trusted unchecked.
- Spreadsheet exports neutralise formulas.
- Secrets live only in environment variables.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
```

Everything below is optional. Put it in a `.env` file, which is git-ignored:

```
GEMINI_API_KEY=     # Google AI Studio key, for AI-written messages and answers
GEMINI_MODEL=       # a current Flash or Flash-Lite model id
GROQ_API_KEY=       # optional backup model
GROQ_MODEL=         # e.g. openai/gpt-oss-120b
MONGODB_URI=        # MongoDB Atlas connection string, for saved history
GOOGLE_CLIENT_ID=   # Google OAuth web client id, for sign-in
SESSION_SECRET=     # at least 32 random characters
```

Without AI keys, messages and answers come from built-in templates and the triage rules. Without the database and sign-in values, sign-in is hidden and the demo shops still work.

For Google sign-in, add `https://<your-domain>/app` and `http://localhost:5173/app` as authorized redirect URIs on the OAuth client.

| Command | What it does |
|---|---|
| `npm run dev` | Start the app and the API together |
| `npm test` | Unit, API, component and accessibility tests |
| `npm run coverage` | Tests with a coverage report |
| `npm run lint` | ESLint, including accessibility rules |
| `npm run typecheck` | TypeScript in strict mode |
| `npm run build` | Production build into `dist/` |

## Project layout

```
api/        Vercel entry points, one small file per route
backend/    API handlers: promo, assistant, sign-in, MongoDB access, rate limits
frontend/   React app: story page (Three.js), shop app, dashboard, assistant
shared/     triage, pricing, ingest, history, guardrails and demo data, used by both sides
tests/      backend/, frontend/ and shared/ tests
docs/       architecture notes
```

## Tech

React 19, Vite, TypeScript, zod, Three.js, GSAP and Lenis on the story page. Vercel serverless functions, MongoDB Atlas, Gemini with Groq as backup, Google sign-in. All on free tiers.

[Security policy](SECURITY.md) · [Privacy](https://countermate-gamma.vercel.app/privacy.html) · [MIT License](LICENSE)

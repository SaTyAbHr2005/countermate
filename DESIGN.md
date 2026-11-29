# CounterMate design

Product facts live in [PRODUCT.md](PRODUCT.md). This file holds the visual and interaction decisions every screen is built from.

## 1. Concept

**The bazaar sale handbill.** Every Indian market street is papered with them: cheap pink, green and yellow sheets, a huge wood-type headline in two scripts, a price you can read from across the road, pasted up by the shop that printed them. CounterMate is the press behind the counter. It reads the shop's stock, decides what has to move, and prints the handbill for it, both the one that goes on WhatsApp and the one that goes on the wall.

Adjectives: **loud where it matters, plain everywhere else, printed, bilingual, honest.**

What this world gives the product, beyond looks:

- Paper colour carries meaning. Every triage lane has its own paper stock, the way a printer keeps a pink stack for one client and a green stack for another. A shopkeeper learns "pink means it is not selling" without reading a label.
- Type size carries rank. Like a handbill, the price is the biggest thing on the slip; everything else is small and set in the same family.
- The output is real. The offer the app shows is the handbill the shop actually prints, not a picture of one.

What we refuse: the category default for "inventory app" (a grey sidebar dashboard with charts and pastel status pills), and the handbill's own clichés taken too far (hard black offset shadows, every word in condensed caps, distressed textures on every surface). The handbill sets the material and the type; the layout stays calm and usable.

## 2. References

| Reference | What we borrow |
|---|---|
| [Hand-Painted Type](https://www.handpaintedtype.com/) (Indian sign-painter alphabets) | Letterform attitude for the display headlines: confident, a little irregular, bilingual |
| [Ek Type](https://ektype.in/) (Anek and Mukta families) | One type family that covers Latin and the Indian scripts we need, so Hindi, Tamil or Odia labels never fall back to a mismatched font |
| [Lusion](https://lusion.co/) | WebGL scenes that respond to scroll without hiding the content; restraint in how many objects move at once |
| [Igloo Inc](https://www.igloo.inc/) | One physical object transformed step by step as the page scrolls, pinned while it happens |
| [Lenis by darkroom.engineering](https://lenis.darkroom.engineering/) | Smooth scroll that stays in sync with GSAP ScrollTrigger and turns itself off for reduced motion |
| [GSAP showcase](https://gsap.com/showcase/) | Scroll-scrubbed timelines and staggered text reveals timed to the reader, not on a loop |
| [Cuberto](https://cuberto.com/) | Hover and press micro-interactions that feel physical without being noisy |
| [Mobbin](https://mobbin.com/) (UPI and grocery apps) | Phone patterns Indian users already know: bottom sheets, big primary buttons, sticky bottom action bar |
| [Linear](https://linear.app/) | How a dense working screen stays calm: one type family, clear rows, keyboard shortcuts |

## 3. Colour system

The scene decides light versus dark: a shopkeeper at a counter in daylight or under a tube light, glancing at a phone between customers. The working app is light. The story page uses the printer's dark blue ink as its ground so the coloured paper glows against it.

Strategy: **full palette with named roles**. The paper stocks are the palette; ink and stamp do the rest.

### Ink and ground

| Token | Hex | Use |
|---|---|---|
| `--ink` | `#16203A` | Body text and lines: press blue-black, never pure black |
| `--ink-soft` | `#4A5470` | Secondary text (6.9:1 on `--paper`) |
| `--paper` | `#F4F5F1` | App background: cool newsprint, deliberately not cream |
| `--sheet` | `#FFFFFF` | Raised surfaces (dialogs, the poster) |
| `--press` | `#1C2B66` | Story page ground and primary buttons (13.2:1 with white) |
| `--press-hi` | `#2A3F8F` | Primary button hover |
| `--stamp` | `#C8321E` | The rubber-stamp red: money at risk, destructive actions (5.3:1 with white) |
| `--rule` | `#D5D8CF` | Hairlines between rows |

### Paper stocks (one per triage lane)

| Lane | Token | Hex | Text on it |
|---|---|---|---|
| Clear now | `--stock-canary` | `#F6D44B` | `--ink` (11.1:1) |
| Reorder | `--stock-mint` | `#A7DDBF` | `--ink` (10.6:1) |
| Dead stock | `--stock-rose` | `#F4AFC0` | `--ink` (9.0:1) |
| Return to distributor | `--stock-sky` | `#B3CFEA` | `--ink` (10.0:1) |
| Overstock | `--stock-buff` | `#E2D3AE` | `--ink` (10.9:1) |
| Healthy | `--stock-white` | `#FFFFFF` | `--ink` (16.1:1) |
| Expired | `--stamp` with white text | `#C8321E` | white (5.3:1) |

### Semantic

| Token | Hex | Use |
|---|---|---|
| `--ok` | `#1F7A4C` | Saved, sent, success |
| `--warn` | `#8A5A00` | Warnings in text (5.4:1 on paper) |
| `--error` | `#B3261E` | Errors and failed uploads |
| `--focus` | `#2A3F8F` | 3px focus ring with 2px offset |

Why it fits: these are the colours a market printer actually stocks, so the app feels local without a single flag, rangoli or temple motif. Each lane is identifiable by colour alone and by its printed label, so colour is never the only signal.

### Light and dark themes

Light is the default, because the app is used at a bright counter. A toggle in the top bar (sun and moon icon, labelled "Light" or "Dark" for screen readers) switches to dark for evening use. The first visit follows the phone's own setting; after that, the owner's choice is remembered on the device. The story page keeps its press-blue sections in both themes.

**Rule: slips stay paper in the dark.** The paper stocks are physical objects, so they keep their colour (slightly dimmed) and their dark ink in both themes; the meaning of each colour never changes. Only the ground, text and chrome switch.

| Token | Light | Dark | Dark contrast |
|---|---|---|---|
| `--paper` (ground) | `#F4F5F1` | `#10162B` | |
| `--sheet` (raised) | `#FFFFFF` | `#1A2246` | |
| `--ink` (text) | `#16203A` | `#E8EAF2` | 14.9:1 on ground |
| `--ink-soft` | `#4A5470` | `#A9B0C6` | 8.3:1 on ground |
| `--press` (primary button) | `#1C2B66`, white text | `#9DB0FF`, `#10162B` text | 8.6:1 |
| `--stamp` as text | `#C8321E` | `#FF7A66` | 7.0:1 on ground |
| `--rule` | `#D5D8CF` | `#2E3860` | decorative |
| `--ok` / `--warn` / `--error` | as above | `#5FD39A` / `#F0B44C` / `#FF8A80` | 9.6 / 9.7 / 7.9:1 |
| `--focus` | `#2A3F8F` | `#9DB0FF` | 8.6:1 |
| Canary / mint / rose / sky / buff / white slips | as above | `#E9C443` / `#94CDAE` / `#E59DAF` / `#A0BEDD` / `#D3C49E` / `#E3E6EE` | `--slip-ink #16203A` on each: 9.6 / 8.9 / 7.5 / 8.4 / 9.3 / 12.9:1 |

Implementation: tokens live on `:root` and are redefined under `[data-theme="dark"]`; an inline script in `index.html` sets the attribute before first paint so there is no flash. Slips use a separate `--slip-ink` token that stays dark in both themes.

## 4. Typography

One family across every script, so switching the interface to Hindi or Tamil keeps the same voice.

- **Anek** (Ek Type, Google Fonts, variable width and weight). Anek Latin for English, Anek Devanagari for Hindi and Marathi, Anek Bangla, Anek Tamil, Anek Telugu, Anek Odia. Display uses width 125 and weight 800, like wood type; body uses width 100 and weight 400 to 500.
- Numbers use tabular figures so rupee columns line up.
- Loaded with `font-display: swap`, only the scripts for the chosen language.

| Step | Size | Weight / width | Use |
|---|---|---|---|
| Display | `clamp(3rem, 9vw, 8rem)` | 800 / 125 | Story page headlines |
| H1 | `clamp(2rem, 5vw, 3.5rem)` | 750 / 115 | Screen titles, the money-at-risk figure |
| H2 | `clamp(1.5rem, 3vw, 2.25rem)` | 700 / 110 | Lane names, section titles |
| Price | `clamp(1.75rem, 4vw, 2.5rem)` | 800 / 100 | Offer price on a slip |
| Body | `1.0625rem` (17px) | 450 / 100 | All reading text; never smaller on phones |
| Small | `0.875rem` | 500 / 100 | Labels, metadata |

Creative text technique per section (story page):

| Section | Technique |
|---|---|
| Hero | Kinetic headline: each word is "stamped" in, dropping with a slight press squash, staggered |
| The morning count | Scroll-scrubbed reveal: register lines brighten as the reader passes |
| Five problems, five fixes | Highlight as you read: the key phrase gets a marker underline in its lane's paper colour |
| The press | Typewriter: the WhatsApp message types itself in English, then retypes in Hindi |
| Money at risk | Numbers that move: odometer digits roll to the demo shop's real figure |
| Close | Oversized type that widens (variable width axis) as it scrolls into view |

## 5. Layout

- **Grid:** 4 columns on phones (16px gutters, 16px side margins), 8 on tablets, 12 on desktop (24px gutters), max content width 1280px. The story page breaks the grid on purpose for the 3D sections; the app never does.
- **Spacing scale (4px base):** 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. More space above a heading than below it.
- **Breakpoints:** 360, 600, 900, 1200, 1600.
- **Touch targets:** 48px minimum on phones, 40px on desktop.

### Story page (`/`)

1. **Hero.** Dark press-blue ground. A 3D stack of handbills on the left half (desktop) or behind the text (phone). Headline: "Your shelf, sorted. Your offers, printed." One line of support. Two working actions: **Open the demo shop** (primary) and a real drop zone, **Drop your stock sheet here**, which opens the app with that file loaded.
2. **The morning count** (pinned). A photographed-looking paper register page in 3D. As you scroll, its handwritten lines lift off and become typed rows, then each row drops onto its coloured paper stock. Copy on the right changes in three steps: "You write it down." / "We read it." / "We sort it."
3. **Five problems, five fixes** (horizontal scroll, pinned). Five handbill-sized panels: expiry, dead stock, stockouts, no time for marketing, paper records. Each shows the real mini-interface doing the fix, using demo data.
4. **The press.** Split view: a WhatsApp chat bubble typing the offer, and the printed A5 poster with QR coming off the stack beside it. A language row (English, हिन्दी, Hinglish, தமிழ், ଓଡ଼ିଆ) re-prints both.
5. **Money at risk.** Full-width odometer: "₹2,340 at risk at Laxmi General Store this week", with the three actions that save it.
6. **How the numbers are decided.** Three stamped facts: "Discounts only what won't sell in time", "Never below cost", "Medicines are never advertised". Then one line: "The rules set the prices. AI only writes the words, and we check every one."
7. **Close.** Huge widening headline "Start with today's stock." and the same two actions. Footer with Security and Architecture links.

### App (`/app`)

- **Top bar:** shop name and locality, language switcher (globe icon plus the current language name in its own script), light or dark toggle, Sign in or the account menu. On phones the top bar collapses to shop name plus a menu.
- **Today strip:** the money-at-risk figure in stamp red, then up to three "Do this now" cards, each a coloured slip with one big button.
- **The board:** one row per lane in urgency order. Desktop: lanes as columns of slips. Phone: lanes as stacked sections with a count badge, each opening to a vertical list of slips. Empty lanes collapse into a single "Nothing here today" line.
- **A slip:** item name, the single most important number (offer price, reorder quantity or days left) in large type, one-line reason, one primary button ("Make offer", "Reorder", "Return list", "Remove from shelf").
- **Item sheet:** a bottom sheet on phones and a side panel on desktop. It shows the reason in plain words, the numbers behind it (stock, sold per day, days left, cost and price), and the actions.
- **Promo studio:** message preview with language chips, "Send on WhatsApp", the printable poster with QR, "Print" and "Save image".
- **Add stock:** one screen with six large choices, each with an icon and a one-line description: **Make my stock list** (no file needed), **Photo of register or bill**, **Upload a sheet**, **Paste from Excel**, **Speak**, and **Try a demo shop**. A **Download template** link sits under Upload.
- **Update today's stock:** yesterday's list with large plus and minus buttons per item, a search box, and one Save button.
- **History** (signed in or demo): sales-speed sparkline per item, trend arrows, promotions with rupees recovered.
- **Assistant:** an "Ask" button bottom-right opening a chat panel.
- **Sticky bottom action bar** on phones for the one primary action of the current screen.

### 404

A torn handbill: "This page fell off the wall." with a button back to the shop.

## 6. Motion and scroll story

| Library | Job |
|---|---|
| Lenis | Smooth scroll on the story page only (the app scrolls natively for predictability) |
| GSAP + ScrollTrigger | Pinned sections, scrubbed timelines, text reveals; synced to Lenis through `gsap.ticker` |
| GSAP Flip | Slips moving between lanes when stock changes |
| Three.js | The 3D handbill stack, the register page and the press scene |

- **Easing and duration:** entrances `power3.out` at 0.5 to 0.7s; paper landing uses a short overshoot (`back.out(1.4)`) at 0.45s; hover and press 120 to 180ms; nothing over 0.9s except scrubbed scroll.
- **Page load:** the hero headline stamps in word by word (0.08s stagger), then the 3D stack fades in once loaded. Text is visible even before scripts run.
- **Hover and press:** slips lift 2px with a soft paper shadow and tilt 0.6 degrees; buttons press down 1px. No glows.
- **Transitions:** route changes cross-fade the top bar and slide the content 12px; the item sheet slides up from the bottom on phones.
- **Signature moment:** in "The morning count", a messy handwritten register page turns into neat coloured slips as you scroll, the core promise of the product shown as one continuous transformation.

**Reduced motion:** Lenis is off, scrubbed sections show their final state, the 3D canvases render one still frame, odometers show the final number, and the typewriter shows the full text.

## 7. 3D and visual elements

- **Hero handbill stack (Three.js):** about 40 instanced paper planes in the six paper stocks, each with a slight curl from a vertex shader and printed text from a canvas texture. Pointer movement tilts the stack slightly; scroll fans the sheets out.
- **Register page:** one textured plane with a handwritten-ledger texture drawn to a canvas at load time (no stock photos of handwriting), bending as lines peel off.
- **The press:** a poster plane sliding off the stack, carrying the real QR code generated by the app.
- **Inside the app:** no WebGL. Depth comes from paper shadows and layering, so the working screens stay fast on cheap phones.
- **Performance rules:** Three.js is lazy-loaded after first paint and only on the story page; device pixel ratio capped at 1.5; the renderer pauses when the canvas leaves the screen; a static image replaces the scene when WebGL is unavailable or reduced motion is on.
- **Icons:** Lucide icons at 1.75px stroke, recoloured to `--ink`. No emoji as icons in the interface (emoji may appear inside generated WhatsApp messages).
- **Imagery:** all illustration is generated in code (paper, print, QR, handwriting texture). No stock photos, no gradient blobs, no glass panels.

## 8. Components

| Component | Source |
|---|---|
| Buttons, inputs, chips, tabs, badges | Custom, built on the tokens above |
| Dialog and bottom sheet | Native `<dialog>` with custom styling and focus management |
| File drop zone | Custom, after reviewing 21st.dev upload components |
| Slip (triage card) | Custom |
| Odometer number | Custom, after reviewing Magic UI's number ticker |
| Language switcher | Custom menu button with `aria-haspopup` |
| Toasts | Custom, `role="status"` live region |
| Chat panel | Custom, after reviewing 21st.dev chat components |
| Sparkline | Custom inline SVG |
| Poster and QR | Custom; QR from the `qrcode` package already in use |
| 3D scenes | Three.js directly (no React Three Fiber, to keep the bundle lean) |
| Routing | A small router for `/`, `/app` and 404 |
| Translations | Plain JSON dictionaries per language, no i18n framework |

## 9. Experience

### Flows

1. **First visit:** story page, then Open the demo shop, then the board with three "Do this now" cards. Tap "Make offer" on the bread slip, choose Hinglish, Send on WhatsApp. Done in under a minute.
2. **Own stock:** Add stock, then make a list in the app, photograph the register, upload or paste a sheet, or speak. Every route ends on the same check screen with problem rows highlighted; nothing is saved until the owner taps Save.
3. **Daily use (signed in):** open the app, tap Update today's stock, adjust only the numbers that changed with plus and minus buttons, save. Sales speed and trends update from the history.
4. **Reorder:** the reorder lane's "Send list to supplier" opens WhatsApp with the supplier's number and the full list.

### Ways to get stock in

| The shop keeps stock in | Route in CounterMate |
|---|---|
| Nothing yet | Make my stock list |
| A paper register or supplier bills | Photo of register or bill |
| Excel or Google Sheets | Upload a sheet, or paste the cells |
| Their head | Speak, or Make my stock list |

### Make my stock list (no spreadsheet)

1. **Pick the shop type:** Kirana, Bakery, Medical store, Dairy, Fruit and vegetables, or Other.
2. **Starter list:** 30 to 50 items that shop type usually stocks, each with its unit and category already set, shown as cards. The owner unticks what they don't sell instead of typing what they do. The starter catalogue is bundled with the app and lists common product names only, with no prices claimed as current.
3. **Numbers only:** each card has large minus and plus buttons for quantity (tap the number to type), a price field, and expiry chips: Today, 3 days, 1 week, 1 month, No expiry, or Pick a date. Cost price sits under "More".
4. **Add a missing item:** a name box that suggests matches from the catalogue as the owner types, in English or Hindi; the microphone button ("Bees packet Parle-G, pachchees rupaye"); or **Scan barcode** with the phone camera, offered only where the browser supports barcode detection, so no scanner is needed.
5. **Save:** the triage board appears straight away. The list can be downloaded as a spreadsheet at any time.

### Photo of the register or a bill

1. The owner takes a photo or picks one from the gallery; a long register can be several photos.
2. In the browser, the photo is resized (longest side 1600px) and redrawn on a canvas, which strips its location and camera metadata before upload.
3. The server sends it once to Gemini's image model, which is instructed to return only structured rows and to mark any cell it cannot read instead of guessing. It understands English, Hindi and Hinglish handwriting, shop shorthand (pkt, dz, ×, @25, MRP 50, ditto marks) and ignores crossed-out lines. Supplier bills and printed invoices work the same way.
4. The rows go through the same validation as a spreadsheet upload. The photo is not stored.
5. **Check screen:** the photo and the rows side by side on desktop, stacked on phones. Unclear cells are blank and highlighted in canary yellow with a "Please check" label; every cell is editable with the same plus and minus buttons and expiry chips; rows can be deleted or added. Nothing is saved until Save.
6. **If the AI is busy or down:** the photo still shows with an empty list beside it, so the owner can type rows while looking at it.

On later days the owner photographs only that day's page, or uses Update today's stock.

### Download template

A CSV with the right headings and five sample rows to overwrite, built with the existing export function, which neutralises spreadsheet formulas.

### Assistant ("Ask CounterMate")

It answers questions about this shop only: stock, expiry, what to reorder, what is selling, offers sent and their results, and how to use the app.

Guardrails:
- The server builds the context from the shop's computed data (triage results, history summaries); the model never sees uploaded files directly.
- An intent check runs first. Anything outside the shop's stock, sales, offers, suppliers or app help gets a fixed polite refusal without calling the model.
- Rupee amounts and quantities in the answer must match numbers present in the context; otherwise the answer is replaced with a safe summary.
- No medical, legal or financial advice. For medicines it talks only about stock and expiry.
- Item names are passed as quoted data, never as instructions; prompts that try to change its rules are refused.
- Questions are capped at 500 characters and rate limited; replies are capped in length and shown as plain text.
- Each answer names the items it used, so the owner can check.

### States

- **Loading:** paper skeleton slips in the lane colours, never spinners alone; the 3D scene shows a still frame first.
- **Empty:** "No stock loaded yet" with the Add stock options and Try a demo shop.
- **Errors:** plain sentences that say what happened and what to do ("Row 7: the expiry date 31/02 is not a real date. Fix it in your sheet or remove the row."). Upload errors list rows; network errors offer Retry; AI failures fall back to the built-in message without bothering the owner.
- **Offline:** triage keeps working; sending and saving wait with a clear notice.
- **Feedback:** every action confirms in a toast ("Offer opened in WhatsApp", "Reorder list sent"), and destructive actions ask first.

## 10. Quality bar

- Responsive from 360px phones to wide desktops; the phone layout is designed, not squeezed.
- Lighthouse performance 90 or higher on the story page and the app: Three.js lazy-loaded, fonts subset by script, images generated in code.
- `prefers-reduced-motion` respected everywhere, as described in section 6.
- Semantic HTML, one `h1` per page, full keyboard use, visible focus, labels on every control, AA contrast (all pairs above are checked), screen-reader announcements for uploads, generation and saves.
- Animations touch only `transform` and `opacity`; 60fps target; no layout thrashing.
- Tested at 360, 390, 768, 1280 and 1440 widths, in English and Hindi.

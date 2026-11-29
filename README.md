# CounterMate

CounterMate helps independent shops (grocery stores, bakeries, pharmacies, boutiques) act on their stock before it turns into a loss. The owner pastes or uploads the stock list they already keep, and CounterMate sorts every item into a triage board: clear now, reorder, return to distributor, dead stock or healthy. For anything that needs to move, it writes a WhatsApp message and a printable shelf poster with a fair offer price, ready to share with the neighbourhood.

## Run locally

```bash
npm install
npm run dev
```

Shops that sign in keep a daily history, so CounterMate learns each item's real sales speed, spots rising and falling sellers, and shows how much each promotion brought back. The demo shop works without signing in and comes with 30 days of sample history.

Everything below is optional. Put it in a `.env` file, which is never committed:

```
GEMINI_API_KEY=     # free key from Google AI Studio, for AI-written messages
GEMINI_MODEL=       # a current free Flash or Flash-Lite model id
GROQ_API_KEY=       # optional backup, free key from console.groq.com
GROQ_MODEL=         # e.g. openai/gpt-oss-120b
MONGODB_URI=        # MongoDB Atlas connection string, for saved history
GOOGLE_CLIENT_ID=   # Google OAuth web client id, for sign-in
SESSION_SECRET=     # at least 32 random characters
```

If Gemini fails or hits its free limit, Groq writes the messages; without either, the app uses built-in templates. Without the database and sign-in values, sign-in is switched off and the demo shop still works.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm test` | Run unit, component and accessibility tests |
| `npm run coverage` | Tests with a coverage report |
| `npm run lint` | ESLint, including accessibility rules |
| `npm run typecheck` | TypeScript in strict mode |
| `npm run build` | Production build into `dist/` |

## Project layout

```
api/        Vercel entry points (one small file per route)
backend/    API handlers, sign-in, MongoDB access, Gemini client
frontend/   React app (index.html, public/, src/)
shared/     triage, pricing and other logic used by both sides, plus demo data
tests/      backend/, frontend/ and shared/ tests
docs/       architecture notes
```

## Design

See [ARCHITECTURE.md](docs/ARCHITECTURE.md) for the system design, triage rules, edge cases and security model, and [SECURITY.md](SECURITY.md) for how data is handled and how to report a problem.

## License

[MIT](LICENSE)

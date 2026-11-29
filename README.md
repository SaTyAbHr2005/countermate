# CounterMate

CounterMate helps independent shops (grocery stores, bakeries, pharmacies, boutiques) act on their stock before it turns into a loss. The owner pastes or uploads the stock list they already keep, and CounterMate sorts every item into a triage board: clear now, reorder, return to distributor, dead stock or healthy. For anything that needs to move, it writes a WhatsApp message and a printable shelf poster with a fair offer price, ready to share with the neighbourhood.

## Run locally

```bash
npm install
npm run dev
```

Optional AI copywriting needs two environment variables in a `.env` file (never committed):

```
GEMINI_API_KEY=   # free key from Google AI Studio
GEMINI_MODEL=     # a current free Flash or Flash-Lite model id
```

Without them the app still works and uses built-in message templates.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm test` | Run unit, component and accessibility tests |
| `npm run coverage` | Tests with a coverage report |
| `npm run lint` | ESLint, including accessibility rules |
| `npm run typecheck` | TypeScript in strict mode |
| `npm run build` | Production build into `dist/` |

## Design

See [ARCHITECTURE.md](ARCHITECTURE.md) for the system design, triage rules, edge cases and security model, and [SECURITY.md](SECURITY.md) for how data is handled and how to report a problem.

## License

[MIT](LICENSE)

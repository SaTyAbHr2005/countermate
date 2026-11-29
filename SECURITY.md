# Security

## Reporting a problem

Please report vulnerabilities privately through GitHub: open the repository's Security tab and choose "Report a vulnerability". Do not open a public issue for security problems. Include the steps to reproduce and, if you have one, the `X-Request-Id` header from the affected response.

## How CounterMate handles data

- Anyone can use the demo shop without an account; its data never leaves the browser.
- Shops that sign in with Google store their profile, daily stock snapshots and promotion results in MongoDB Atlas. Every query is limited to the signed-in shop, and the shop id is taken only from the signed session cookie.
- CounterMate never sees a password. Sign-in is handled by Google, and the session is a signed, HttpOnly cookie that page scripts cannot read.
- Only product names, prices and quantities are sent to the AI copywriter, and only when the owner asks for messages. Phone numbers and shop contact details are never sent to it.
- The Gemini API key, the database connection string and the session secret exist only as server environment variables. It is sent to Google in a request header and never appears in URLs, logs or responses.
- Server logs record the failure type and a request id, never request contents.

## Safeguards in the code

- Every API request is size-capped (32 KB, enforced while streaming), rate limited per address and validated against a strict schema that rejects unknown fields, markup, control characters and bidi overrides.
- Text written by the model is used only if it quotes the computed offer price and contains no other amounts, links, phone numbers or long numbers. Otherwise a built-in template is used.
- Uploaded sheets are capped at 1 MB and 2,000 rows, and every row is checked against the same item schema. Exported sheets neutralise spreadsheet formulas.
- Responses set a strict Content-Security-Policy, HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and `Cross-Origin-Opener-Policy`.
- CI runs lint, type checks, the test suite and `npm audit` on every push.

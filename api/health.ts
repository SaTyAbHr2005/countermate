/** Reports whether the service is up and whether AI copywriting is configured. */
export function GET(): Response {
  const ai = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL);
  return new Response(JSON.stringify({ ok: true, ai }), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

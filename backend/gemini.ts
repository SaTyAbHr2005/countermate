/**
 * Minimal Gemini client over plain fetch (no SDK), so the API key stays on the
 * server and the dependency list stays short.
 */

export class GeminiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'GeminiError';
  }
}

export interface GeminiRequest {
  apiKey: string;
  model: string;
  system: string;
  user: string;
  /** OpenAPI-style schema the model must follow; the reply is still re-validated. */
  responseSchema: Record<string, unknown>;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

/** Model ids look like "gemini-3.5-flash-lite"; reject anything that could alter the URL. */
const MODEL_ID = /^[a-z0-9][a-z0-9.-]{1,63}$/;

export async function generateJson(req: GeminiRequest): Promise<unknown> {
  if (!MODEL_ID.test(req.model)) throw new GeminiError('Invalid model id');
  const fetchImpl = req.fetchImpl ?? fetch;

  let res: Response;
  try {
    res = await fetchImpl(`${ENDPOINT}/${req.model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': req.apiKey },
      signal: AbortSignal.timeout(req.timeoutMs ?? 8_000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.system }] },
        contents: [{ role: 'user', parts: [{ text: req.user }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: req.responseSchema,
          temperature: 0.8,
          maxOutputTokens: 2048,
        },
      }),
    });
  } catch (err) {
    // AbortSignal timeouts surface as a DOMException named "TimeoutError".
    const name = (err as { name?: unknown } | null)?.name;
    throw new GeminiError(typeof name === 'string' && name !== 'Error' ? name : 'Network error');
  }

  if (!res.ok) throw new GeminiError(`Gemini returned ${res.status}`, res.status);

  const body = (await res.json().catch(() => null)) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  } | null;
  const text = body?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new GeminiError('Empty response');

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new GeminiError('Response was not JSON');
  }
}

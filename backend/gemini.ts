/**
 * Minimal Gemini client over plain fetch (no SDK), so the API key stays on the
 * server and the dependency list stays short.
 */
import { LlmError, networkError, parseJsonText } from './llm.js';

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
  if (!MODEL_ID.test(req.model)) throw new LlmError('Invalid model id');
  const fetchImpl = req.fetchImpl ?? fetch;

  let res: Response;
  try {
    res = await fetchImpl(`${ENDPOINT}/${req.model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': req.apiKey },
      signal: AbortSignal.timeout(req.timeoutMs ?? 6_000),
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
    throw networkError(err);
  }

  if (!res.ok) throw new LlmError(`Gemini returned ${res.status}`, res.status);

  const body = (await res.json().catch(() => null)) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  } | null;
  return parseJsonText(body?.candidates?.[0]?.content?.parts?.[0]?.text);
}

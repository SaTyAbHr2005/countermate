/**
 * Backup copywriter on Groq's free tier, used when Gemini fails or is rate
 * limited. Groq speaks the OpenAI chat API, so this is plain fetch too.
 */
import { LlmError, networkError, parseJsonText } from './llm.js';

export interface GroqRequest {
  apiKey: string;
  model: string;
  system: string;
  user: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

/** e.g. "openai/gpt-oss-120b". The model goes in the body, never the URL. */
const MODEL_ID = /^[a-z0-9][a-z0-9./_-]{1,79}$/i;

export async function generateJsonGroq(req: GroqRequest): Promise<unknown> {
  if (!MODEL_ID.test(req.model)) throw new LlmError('Invalid model id');
  const fetchImpl = req.fetchImpl ?? fetch;
  const reasoning = req.model.startsWith('openai/gpt-oss');

  let res: Response;
  try {
    res = await fetchImpl(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${req.apiKey}` },
      signal: AbortSignal.timeout(req.timeoutMs ?? 6_000),
      body: JSON.stringify({
        model: req.model,
        messages: [
          {
            role: 'system',
            content: `${req.system}\nReply only with JSON shaped as {"messages":[{"id":"...","text":"..."}]}.`,
          },
          { role: 'user', content: req.user },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.8,
        max_completion_tokens: 2048,
        // Short copy needs little reasoning; keep it fast.
        ...(reasoning ? { reasoning_effort: 'low' } : {}),
      }),
    });
  } catch (err) {
    throw networkError(err);
  }

  if (!res.ok) throw new LlmError(`Groq returned ${res.status}`, res.status);

  const body = (await res.json().catch(() => null)) as {
    choices?: { message?: { content?: string } }[];
  } | null;
  return parseJsonText(body?.choices?.[0]?.message?.content);
}

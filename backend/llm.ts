/** Shared by the AI copywriting clients (Gemini first, Groq as the backup). */

export class LlmError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'LlmError';
  }
}

/** Turns a fetch failure into an LlmError without keeping any request details. */
export function networkError(err: unknown): LlmError {
  // AbortSignal timeouts surface as a DOMException named "TimeoutError".
  const name = (err as { name?: unknown } | null)?.name;
  return new LlmError(typeof name === 'string' && name !== 'Error' ? name : 'Network error');
}

export function parseJsonText(text: string | undefined): unknown {
  if (!text) throw new LlmError('Empty response');
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new LlmError('Response was not JSON');
  }
}

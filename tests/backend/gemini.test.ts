// @vitest-environment node
import { generateJson } from '../../backend/gemini';
import { LlmError } from '../../backend/llm';

const base = {
  apiKey: 'k',
  model: 'gemini-test-flash',
  system: 's',
  user: 'u',
  responseSchema: { type: 'OBJECT' },
};

describe('generateJson', () => {
  it('posts to the model endpoint and parses the JSON reply', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }] }),
        ),
    );
    await expect(generateJson({ ...base, fetchImpl })).resolves.toEqual({ a: 1 });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-test-flash:generateContent',
    );
    const sent = JSON.parse(String(init.body));
    expect(sent.generationConfig.responseMimeType).toBe('application/json');
    expect(sent.systemInstruction.parts[0].text).toBe('s');
  });

  it.each(['../evil', 'models/x?key=1', 'A B', ''])('refuses the model id %j', async (model) => {
    await expect(generateJson({ ...base, model, fetchImpl: vi.fn() })).rejects.toThrow(LlmError);
  });

  it('reports the HTTP status on failure', async () => {
    const fetchImpl = vi.fn(async () => new Response('quota', { status: 429 }));
    await expect(generateJson({ ...base, fetchImpl })).rejects.toMatchObject({ status: 429 });
  });

  it('times out slow replies', async () => {
    const fetchImpl = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('t', 'TimeoutError')),
          );
        }),
    );
    await expect(
      generateJson({ ...base, timeoutMs: 20, fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).rejects.toThrow('TimeoutError');
  });
});

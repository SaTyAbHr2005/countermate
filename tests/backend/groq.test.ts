// @vitest-environment node
import { generateJsonGroq } from '../../backend/groq';
import { LlmError } from '../../backend/llm';

const base = { apiKey: 'k', model: 'openai/gpt-oss-120b', system: 's', user: 'u' };
const reply = (content: string) =>
  vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content } }] })));

describe('generateJsonGroq', () => {
  it('calls the chat endpoint in JSON mode and parses the reply', async () => {
    const fetchImpl = reply('{"messages":[]}');
    await expect(generateJsonGroq({ ...base, fetchImpl })).resolves.toEqual({ messages: [] });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer k' });
    const sent = JSON.parse(String(init.body));
    expect(sent.response_format).toEqual({ type: 'json_object' });
    expect(sent.reasoning_effort).toBe('low');
    expect(sent.messages[0].content).toContain('JSON');
    expect(String(init.body)).not.toContain('Bearer');
  });

  it('skips the reasoning setting for models that do not support it', async () => {
    const fetchImpl = reply('{}');
    await generateJsonGroq({ ...base, model: 'qwen/qwen3-32b', fetchImpl });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).reasoning_effort).toBeUndefined();
  });

  it('reports HTTP failures, empty replies and invalid model ids', async () => {
    const limited = vi.fn(async () => new Response('slow down', { status: 429 }));
    await expect(generateJsonGroq({ ...base, fetchImpl: limited })).rejects.toMatchObject({
      status: 429,
    });
    await expect(generateJsonGroq({ ...base, fetchImpl: reply('') })).rejects.toThrow(LlmError);
    await expect(generateJsonGroq({ ...base, fetchImpl: reply('not json') })).rejects.toThrow(
      'not JSON',
    );
    await expect(
      generateJsonGroq({ ...base, model: 'bad model; rm', fetchImpl: vi.fn() }),
    ).rejects.toThrow('Invalid model id');
  });
});

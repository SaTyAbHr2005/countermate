// @vitest-environment node
import { clientKey, createRateLimiter, MAX_TRACKED_KEYS } from '../../backend/rateLimit';

describe('createRateLimiter', () => {
  it('allows up to the limit per window, then resets', () => {
    let t = 0;
    const limiter = createRateLimiter(2, 1_000, () => t);
    expect([limiter.allow('a'), limiter.allow('a'), limiter.allow('a')]).toEqual([
      true,
      true,
      false,
    ]);
    expect(limiter.allow('b')).toBe(true);
    t = 1_000;
    expect(limiter.allow('a')).toBe(true);
  });

  it('evicts stale entries instead of growing forever', () => {
    let t = 0;
    const limiter = createRateLimiter(1, 10, () => t);
    for (let i = 0; i <= 10_001; i++) limiter.allow(`ip-${i}`);
    t = 100;
    expect(limiter.allow('ip-0')).toBe(true);
  });

  it('refuses new addresses during a flood instead of tracking them all', () => {
    const limiter = createRateLimiter(5, 60_000, () => 0);
    for (let i = 0; i < MAX_TRACKED_KEYS; i++) limiter.allow(`spoof-${i}`);
    expect(limiter.allow('brand-new')).toBe(false);
    expect(limiter.allow('spoof-1')).toBe(true);
  });
});

describe('clientKey', () => {
  it('prefers the header Vercel overwrites', () => {
    const h = new Headers({ 'x-vercel-forwarded-for': '7.7.7.7', 'x-forwarded-for': '1.1.1.1' });
    expect(clientKey(h)).toBe('7.7.7.7');
  });

  it('ignores addresses a client prepends to x-forwarded-for', () => {
    expect(clientKey(new Headers({ 'x-forwarded-for': 'spoofed, 9.9.9.9' }))).toBe('9.9.9.9');
  });

  it('falls back to x-real-ip, then a shared bucket', () => {
    expect(clientKey(new Headers({ 'x-real-ip': '8.8.8.8' }))).toBe('8.8.8.8');
    expect(clientKey(new Headers())).toBe('unknown');
  });
});

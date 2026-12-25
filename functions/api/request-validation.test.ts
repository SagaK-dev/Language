import { describe, expect, it, vi } from 'vitest';
import { isAllowedPublicUrl, onRequestPost as article } from './article';
import { onRequestPost as translate } from './translate';

function request(body: unknown) {
  return new Request('https://test.invalid/api', { method: 'POST', body: JSON.stringify(body) });
}
describe('request validation regressions', () => {
  it('blocks normalized mapped IPv6 and other non-global literals', () => {
    for (const literal of ['::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:c0a8:101', 'fe80::1', 'ff02::1']) {
      expect(isAllowedPublicUrl(new URL(`https://[${literal}]/`))).toBe(false);
    }
    expect(isAllowedPublicUrl(new URL('https://[2606:4700:4700::1111]/'))).toBe(true);
  });
  it('rejects null JSON without reaching an upstream service', async () => {
    const mock = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('unexpected fetch'));
    try {
      const result = await article({ request: request(null) } as Parameters<typeof article>[0]);
      expect(result.status).toBe(400);
      const translated = await translate({ request: request(null), env: { OPENAI_API_KEY: 'dummy-test-key' } } as Parameters<typeof translate>[0]);
      expect(translated.status).toBe(400);
      expect(mock).not.toHaveBeenCalled();
    } finally { mock.mockRestore(); }
  });
  it('handles invalid provider JSON', async () => {
    const mock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('invalid JSON', { status: 200 }));
    try {
      const options = { sourceLanguage: 'English', targetLanguage: 'Japanese', speakerGender: 'neutral', politeness: 'natural', audience: 'general', context: '' };
      const response = await translate({ request: request({ sentences: ['hello'], options }), env: { OPENAI_API_KEY: 'dummy-test-key' } } as Parameters<typeof translate>[0]);
      expect(response.status).toBe(502);
    } finally { mock.mockRestore(); }
  });
});

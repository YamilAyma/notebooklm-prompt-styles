import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const captured = vi.fn();
const init = vi.fn();
const optIn = vi.fn();
const optOut = vi.fn();
vi.mock('posthog-js', () => ({
  default: { init, capture: captured, opt_in_capturing: optIn, opt_out_capturing: optOut },
}));

let buttons;
let storage;

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv('PUBLIC_POSTHOG_PROJECT_TOKEN', 'test-token');
  vi.stubEnv('PUBLIC_POSTHOG_HOST', 'https://example.invalid');
  storage = new Map();
  buttons = {};
  const panel = {
    hidden: true,
    querySelector: (selector) => ({
      addEventListener: (_, handler) => (buttons[selector] = handler),
    }),
  };
  vi.stubGlobal('localStorage', {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  });
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('window', { location: { href: 'https://example.org/styles/?q=private#secret' } });
  vi.stubGlobal('location', { pathname: '/styles/' });
  vi.stubGlobal('document', {
    referrer: 'https://example.net/private?email=secret',
    documentElement: { lang: 'en' },
    getElementById: (id) => {
      if (id === 'analytics-choice') return panel;
      if (id === 'analytics-settings') return { addEventListener: vi.fn() };
      return null;
    },
    addEventListener: vi.fn(),
    querySelector: () => null,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('optional usage analytics', () => {
  it('does not initialize or emit until visitors explicitly accept', async () => {
    const { initAnalytics, track } = await import('../../src/scripts/analytics.js');
    initAnalytics();
    track('prompt_copied', { style_id: 'example' });
    expect(init).not.toHaveBeenCalled();
    expect(captured).not.toHaveBeenCalled();
    buttons['[data-analytics-choice="declined"]']();
    expect(init).not.toHaveBeenCalled();
  });

  it('allows only selected events and removes search terms and full referrer URLs', async () => {
    const { initAnalytics, track } = await import('../../src/scripts/analytics.js');
    initAnalytics();
    buttons['[data-analytics-choice="accepted"]']();
    await vi.waitFor(() => expect(init).toHaveBeenCalled());
    const options = init.mock.calls[0][1];
    expect(options.autocapture).toBe(false);
    expect(options.disable_session_recording).toBe(true);
    expect(options.person_profiles).toBe('never');
    const event = options.before_send({
      event: 'search_performed',
      properties: {
        token: 'test-token',
        distinct_id: 'anonymous-id',
        query: 'secret',
        query_length: 6,
        result_count: 0,
        $referrer: 'private',
      },
    });
    expect(event.properties).toMatchObject({
      token: 'test-token',
      distinct_id: 'anonymous-id',
      query_length: 6,
      result_count: 0,
      $current_url: 'https://example.org/styles/',
      $referring_domain: 'example.net',
    });
    expect(event.properties).not.toHaveProperty('query');
    expect(event.properties).not.toHaveProperty('$referrer');
    expect(options.before_send({ event: '$autocapture' })).toBeNull();
    track('search_performed', { query_length: 6, result_count: 0 });
    expect(captured).toHaveBeenCalledWith(
      'search_performed',
      { query_length: 6, result_count: 0 },
      undefined,
    );
    buttons['[data-analytics-choice="declined"]']();
    expect(optOut).toHaveBeenCalled();
    expect(options.before_send({ event: '$pageview' })).toBeNull();
  });

  it('respects global privacy control', async () => {
    vi.stubGlobal('navigator', { globalPrivacyControl: true });
    const { initAnalytics } = await import('../../src/scripts/analytics.js');
    initAnalytics();
    buttons['[data-analytics-choice="accepted"]']();
    expect(init).not.toHaveBeenCalled();
  });
});

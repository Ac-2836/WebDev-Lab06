import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initObservability, reportRenderError } from './observability.ts';

const sentry = vi.hoisted(() => ({
  init: vi.fn(),
  captureException: vi.fn(),
  browserTracingIntegration: vi.fn(() => ({ name: 'BrowserTracing' })),
}));

vi.mock('@sentry/react', () => sentry);

beforeEach(() => vi.clearAllMocks());

const DSN = 'https://public@o0.ingest.example.test/1';

describe('initObservability', () => {
  it('does nothing without a DSN', async () => {
    expect(await initObservability({ MODE: 'production' })).toBeNull();
    expect(sentry.init).not.toHaveBeenCalled();
  });

  it('starts Sentry with browser tracing and the app API as trace target', async () => {
    const loaded = await initObservability({
      VITE_SENTRY_DSN: DSN,
      VITE_API_URL: 'https://api.example.test',
      MODE: 'production',
    });
    expect(loaded).not.toBeNull();
    expect(sentry.browserTracingIntegration).toHaveBeenCalledTimes(1);
    const options = sentry.init.mock.calls[0]?.[0] as {
      dsn: string;
      integrations: unknown[];
      tracePropagationTargets: (string | RegExp)[];
    };
    expect(options.dsn).toBe(DSN);
    expect(options.integrations).toEqual([{ name: 'BrowserTracing' }]);
    expect(options.tracePropagationTargets).toContain('https://api.example.test');
  });
});

describe('reportRenderError', () => {
  it('forwards a render error with its component stack', async () => {
    const ready = initObservability({ VITE_SENTRY_DSN: DSN });
    const error = new Error('boom');
    reportRenderError(ready)(error, { componentStack: '\n    at Tracker' });
    await ready;
    await Promise.resolve();
    expect(sentry.captureException).toHaveBeenCalledWith(error, {
      extra: { componentStack: '\n    at Tracker' },
    });
  });

  it('drops the error when Sentry is off', async () => {
    const ready = initObservability({});
    reportRenderError(ready)(new Error('boom'), { componentStack: '' });
    await ready;
    await Promise.resolve();
    expect(sentry.captureException).not.toHaveBeenCalled();
  });
});

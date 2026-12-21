import { render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RouteError } from '../app/RouteError.tsx';
import { routes } from '../app/routes.tsx';
import { initObservability, reportError, startObservability } from './observability.ts';

// Contract: docs/project-rules.md section 12. Sentry only with a DSN (the
// SDK is a lazy chunk); render errors reach captureException; Core Web
// Vitals come from browserTracingIntegration.
const sentry = vi.hoisted(() => ({
  init: vi.fn(),
  captureException: vi.fn(),
  browserTracingIntegration: vi.fn(() => ({ name: 'BrowserTracing' })),
}));
vi.mock('@sentry/react', () => sentry);

const DSN = 'https://public@o0.ingest.example.test/1';

beforeEach(() => vi.clearAllMocks());

describe('initObservability', () => {
  it('does nothing without a DSN', async () => {
    expect(await initObservability({ MODE: 'production' })).toBeNull();
    expect(sentry.init).not.toHaveBeenCalled();
  });

  it('starts Sentry with browser tracing and the API as trace target', async () => {
    await initObservability({ VITE_SENTRY_DSN: DSN, VITE_API_URL: 'https://api.example.test', MODE: 'production' });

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

describe('reportError', () => {
  it('forwards an error with its component stack once Sentry is up', async () => {
    await startObservability({ VITE_SENTRY_DSN: DSN });
    const error = new Error('boom');

    reportError(error, '\n    at Tracker');

    await waitFor(() =>
      expect(sentry.captureException).toHaveBeenCalledWith(error, {
        extra: { componentStack: '\n    at Tracker' },
      })
    );
  });

  it('drops the error when Sentry is off', async () => {
    await startObservability({});

    reportError(new Error('boom'));
    await Promise.resolve();

    expect(sentry.captureException).not.toHaveBeenCalled();
  });
});

describe('route error boundary', () => {
  function Boom(): never {
    throw new Error('render failed');
  }

  it('shows a fallback and reports the render error', async () => {
    await startObservability({ VITE_SENTRY_DSN: DSN });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const router = createMemoryRouter([{ path: '/', element: <Boom />, errorElement: <RouteError /> }]);

    render(<RouterProvider router={router} />);

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toMatch(/Something went wrong/);
    expect(screen.getByRole('heading', { level: 1, name: 'Something went wrong' })).toBeTruthy();
    await waitFor(() =>
      expect(sentry.captureException).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'render failed' }),
        undefined
      )
    );
  });

  it('guards every app route', () => {
    expect(routes[0]?.errorElement).toBeTruthy();
  });
});

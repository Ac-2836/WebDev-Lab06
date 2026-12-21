import type { ErrorInfo } from 'react';

interface ObservabilityEnv {
  VITE_SENTRY_DSN?: string;
  VITE_API_URL?: string;
  MODE?: string;
}

type SentryModule = typeof import('./sentry-client.ts');

// Slide 32: errors and Core Web Vitals (LCP, INP, CLS) through Sentry.
// browserTracingIntegration() registers the web vitals integration itself;
// the vitals observers read buffered entries, so loading late loses none.
// Without a DSN (local runs, CI) the SDK is never downloaded and nothing
// is sent. With one it is a separate chunk, off the critical path.
export async function initObservability(
  env: ObservabilityEnv = import.meta.env
): Promise<SentryModule | null> {
  const dsn = env.VITE_SENTRY_DSN;
  if (!dsn) return null;

  const Sentry = await import('./sentry-client.ts');
  Sentry.init({
    dsn,
    environment: env.MODE,
    integrations: [Sentry.browserTracingIntegration()],
    // Lab traffic is tiny: keep every trace so each page load is visible.
    tracesSampleRate: 1,
    // Trace headers only to this app's own API, never to third parties.
    tracePropagationTargets: [/^\//, ...(env.VITE_API_URL ? [env.VITE_API_URL] : [])],
  });
  return Sentry;
}

/** createRoot error hook that forwards render errors once Sentry is up. */
export const reportRenderError =
  (sentry: Promise<SentryModule | null>) =>
  (error: unknown, info: ErrorInfo) => {
    void sentry.then((S) =>
      S?.captureException(error, { extra: { componentStack: info.componentStack } })
    );
  };

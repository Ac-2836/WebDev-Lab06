interface ObservabilityEnv {
  VITE_SENTRY_DSN?: string;
  VITE_API_URL?: string;
  MODE?: string;
}

type SentryModule = typeof import('./sentry-client.ts');

// Errors and Core Web Vitals (LCP, INP, CLS) through Sentry (ported from
// the homework). browserTracingIntegration() registers the web vitals
// integration; its observers read buffered entries, so loading late loses
// none. Without a DSN the SDK chunk is never downloaded and nothing is sent.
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
    tracesSampleRate: 1,
    // Trace headers only to this app's own API, never to third parties.
    tracePropagationTargets: [/^\//, ...(env.VITE_API_URL ? [env.VITE_API_URL] : [])],
  });
  return Sentry;
}

let ready: Promise<SentryModule | null> = Promise.resolve(null);

export function startObservability(env: ObservabilityEnv = import.meta.env) {
  ready = initObservability(env);
  return ready;
}

/** Sends an error once Sentry is up; a no-op without a DSN. */
export function reportError(error: unknown, componentStack?: string) {
  void ready.then((Sentry) =>
    Sentry?.captureException(error, componentStack ? { extra: { componentStack } } : undefined)
  );
}

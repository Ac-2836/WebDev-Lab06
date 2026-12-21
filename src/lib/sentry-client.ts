// Only what observability.ts uses, so the lazy chunk can be tree-shaken.
export { browserTracingIntegration, captureException, init } from '@sentry/react';

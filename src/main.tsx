// First import: modules below may parse with Zod while they load.
import './lib/zod-config.ts';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { CrashBoundary } from './components/CrashBoundary.tsx';
import { initObservability, reportRenderError } from './lib/observability.ts';
import './index.css';

const sentry = initObservability();

const container = document.getElementById('root');
if (!container) throw new Error('Root container missing');

createRoot(container, {
  onCaughtError: reportRenderError(sentry),
  onUncaughtError: reportRenderError(sentry),
}).render(
  <StrictMode>
    <CrashBoundary>
      <App />
    </CrashBoundary>
  </StrictMode>
);

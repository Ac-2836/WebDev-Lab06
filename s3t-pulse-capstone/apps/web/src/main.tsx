import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { routes } from './app/routes.tsx';
import { reportError, startObservability } from './lib/observability.ts';
import { PulseProvider } from './state/PulseProvider.tsx';
import './index.css';

startObservability();
const router = createBrowserRouter(routes);

const container = document.getElementById('root');
if (!container) throw new Error('Root container missing');

// Errors outside the routes (provider, router itself) reach these hooks.
createRoot(container, {
  onCaughtError: (error, info) => reportError(error, info.componentStack),
  onUncaughtError: (error, info) => reportError(error, info.componentStack),
}).render(
  <StrictMode>
    <PulseProvider>
      <RouterProvider router={router} />
    </PulseProvider>
  </StrictMode>
);

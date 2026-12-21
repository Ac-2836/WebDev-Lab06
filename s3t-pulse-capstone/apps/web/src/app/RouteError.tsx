import { useEffect } from 'react';
import { useRouteError } from 'react-router';
import { reportError } from '../lib/observability.ts';

// errorElement of the app routes: React Router catches render errors in a
// route, so this is where they are reported.
export function RouteError() {
  const error = useRouteError();
  useEffect(() => {
    reportError(error);
  }, [error]);

  return (
    <main>
      <div role='alert'>
        <h1>Something went wrong</h1>
        <p>The page failed to render. The error has been reported.</p>
        <button type='button' onClick={() => window.location.reload()}>
          Reload the page
        </button>
      </div>
    </main>
  );
}

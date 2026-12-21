import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PulseProvider } from '../state/PulseProvider.tsx';
import { routes } from './routes.tsx';

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <PulseProvider>
      <RouterProvider router={router} />
    </PulseProvider>
  );
  return router;
}

describe('routed shell', () => {
  beforeEach(() => {
    // Pages load data; the shell test only needs the frame.
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.documentElement.removeAttribute('data-theme');
  });

  it.each([
    ['/', 'Handcam POV reels'],
    ['/dossier/0123456789abcdef01234567', 'Evidence dossier'],
    ['/tracker', 'Man Dan FC crisis tracker'],
    ['/no-such-page', 'Page not found'],
  ])('%s has one h1 "%s" and a matching title', (path, heading) => {
    renderAt(path);

    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]?.textContent).toBe(heading);
    expect(document.title).toBe(`${heading} · S3T Pulse`);
  });

  it('has landmarks and a skip link to main', () => {
    renderAt('/');

    expect(screen.getByRole('banner')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy();
    expect(screen.getByRole('contentinfo').textContent).toMatch(/hư cấu/);
    const main = screen.getByRole('main');
    const skip = screen.getByRole('link', { name: 'Skip to content' });
    expect(skip.getAttribute('href')).toBe(`#${main.id}`);
  });

  it('navigates between tracks and marks the current link', async () => {
    const router = renderAt('/');

    await act(async () => {
      fireEvent.click(screen.getByRole('link', { name: 'Crisis tracker' }));
    });

    expect(router.state.location.pathname).toBe('/tracker');
    expect(
      screen
        .getByRole('link', { name: 'Crisis tracker' })
        .getAttribute('aria-current')
    ).toBe('page');
  });

  it('toggles the theme on the document', () => {
    renderAt('/');
    const toggle = screen.getByRole('button', { name: 'Dark theme' });

    fireEvent.click(toggle);

    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/routes.tsx';
import { PulseProvider } from '../state/PulseProvider.tsx';
import { createPulseFake, FakeIntersectionObserver, polyfillDialog } from '../test/fakes.ts';
import { calcZoneDelta, telemetryBadge } from './telemetry.ts';

// Contract: docs/project-rules.md section 12, Track A. The API module, the
// realtime channel and the auth hook are replaced; everything else is real.
const api = vi.hoisted(() => ({
  fetchReels: vi.fn(),
  fetchReel: vi.fn(),
  signPetition: vi.fn(),
  fetchMatches: vi.fn(() => new Promise(() => {})),
  fetchReactions: vi.fn(() => new Promise(() => {})),
}));
const auth = vi.hoisted(() => ({ user: null as null | { uid: string } }));
const pulse = vi.hoisted(() => ({ fake: undefined as unknown as ReturnType<typeof createPulseFake> }));

vi.mock('../api/pulse-api.ts', () => api);
vi.mock('../auth/useAuthUser.ts', () => ({ useAuthUser: () => auth.user }));
vi.mock('../lib/firebase.ts', () => ({ auth: {} }));
vi.mock('../realtime/pulse-channel.ts', () => ({
  subscribePulse: (event: string, handler: (data: unknown) => void) =>
    pulse.fake.subscribePulse(event, handler),
}));

const reel = (n: number, over: Record<string, unknown> = {}) => ({
  _id: `66500000000000000000000${n}`,
  title: `Reel ${n}`,
  player: n % 2 ? 'himass' : 'tanvuu',
  zone: 'SEA',
  videoUrl: `/reels/reel-${n}.webm`,
  fps: 59.8,
  verticalRecoilDeg: 14.2,
  syncOffsetMs: 0,
  petitionCount: 3,
  evidence: [{ label: 'Ban log', detail: 'Flag (hư cấu)', source: 'Anti-cheat' }],
  createdAt: '2026-09-23T14:00:00.000Z',
  ...over,
});

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  return render(
    <PulseProvider>
      <RouterProvider router={router} />
    </PulseProvider>
  );
}

const card = async (title: string) => screen.findByRole('article', { name: title });

beforeEach(() => {
  polyfillDialog();
  pulse.fake = createPulseFake();
  auth.user = null;
  FakeIntersectionObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  api.fetchReels.mockResolvedValue([reel(1), reel(2, { fps: 53.4, zone: 'NA', verticalRecoilDeg: 18.9 })]);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('telemetry', () => {
  it('derives the badge from fps', () => {
    expect(telemetryBadge(59.8)).toBe('NOMINAL');
    expect(telemetryBadge(57.1)).toBe('MARGINAL');
    expect(telemetryBadge(53.4)).toBe('DESYNC');
    expect(telemetryBadge(Number.NaN)).toBe('DESYNC');
  });

  it('derives the zone delta against the fictional baseline', () => {
    expect(calcZoneDelta(14.2, 'SEA')).toBe(0.7);
    expect(calcZoneDelta(18.9, 'NA')).toBe(3.7);
    expect(calcZoneDelta(14.2, 'MARS')).toBeNull();
  });
});

describe('reel feed', () => {
  it('renders each parsed reel with video, HUD, count and dossier link', async () => {
    renderAt('/');

    const first = await card('Reel 1');
    const video = first.querySelector('video');
    expect(video?.getAttribute('src')).toBe('/reels/reel-1.webm');
    expect(video?.muted).toBe(true);
    expect(video?.hasAttribute('playsinline')).toBe(true);
    const hud = within(first).getByRole('group', { name: 'Recoil telemetry: Reel 1' });
    expect(within(hud).getByText('NOMINAL')).toBeTruthy();
    expect(within(first).getByText('3 signatures')).toBeTruthy();
    expect(within(first).getByRole('link', { name: 'Open dossier' }).getAttribute('href')).toBe(
      '/dossier/665000000000000000000001'
    );

    const second = await card('Reel 2');
    expect(within(second).getByText('DESYNC')).toBeTruthy();
    expect(within(second).getByText('+3.7°')).toBeTruthy();
  });

  it('drops a reel that does not match the schema', async () => {
    api.fetchReels.mockResolvedValue([reel(1), { _id: 'broken' }]);
    renderAt('/');

    await card('Reel 1');
    expect(screen.getAllByRole('article')).toHaveLength(1);
  });

  it('shows an alert when the reels cannot load', async () => {
    api.fetchReels.mockRejectedValue(new Error('HTTP 503'));
    renderAt('/');

    expect((await screen.findByRole('alert')).textContent).toMatch(/HTTP 503/);
  });

  it('plays a reel when 75% visible and pauses it offscreen', async () => {
    renderAt('/');
    await card('Reel 1');
    const observer = FakeIntersectionObserver.instances[0];

    expect(observer?.options?.threshold).toBe(0.75);
    act(() => observer?.fire(true));
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
    act(() => observer?.fire(false));
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
  });
});

describe('petition', () => {
  it('opens the sign-in dialog instead of signing when signed out', async () => {
    renderAt('/');
    const first = await card('Reel 1');

    fireEvent.click(within(first).getByRole('button', { name: 'Sign petition' }));

    expect(screen.getByRole('dialog', { name: 'Đăng nhập' })).toBeTruthy();
    expect(api.signPetition).not.toHaveBeenCalled();
  });

  it('signs once and shows the count the server returns', async () => {
    auth.user = { uid: 'u1' };
    api.signPetition.mockResolvedValue({ status: 'SIGNED', petitionCount: 8 });
    renderAt('/');
    const first = await card('Reel 1');
    const button = within(first).getByRole('button', { name: 'Sign petition' });

    await act(async () => {
      fireEvent.click(button);
    });

    expect(api.signPetition).toHaveBeenCalledTimes(1);
    expect(api.signPetition).toHaveBeenCalledWith('665000000000000000000001');
    expect(within(first).getByText('8 signatures')).toBeTruthy();
    const signed = within(first).getByRole('button', { name: 'Signed' });
    expect(signed.hasAttribute('disabled')).toBe(true);
  });

  it('tells a repeat signer they already signed', async () => {
    auth.user = { uid: 'u1' };
    api.signPetition.mockResolvedValue({ status: 'ALREADY', petitionCount: 3 });
    renderAt('/');
    const first = await card('Reel 1');

    await act(async () => {
      fireEvent.click(within(first).getByRole('button', { name: 'Sign petition' }));
    });

    expect(within(first).getByRole('status').textContent).toMatch(/already signed/);
  });

  it('shows the failure and lets the user retry', async () => {
    auth.user = { uid: 'u1' };
    api.signPetition.mockRejectedValue(new Error('HTTP 500'));
    renderAt('/');
    const first = await card('Reel 1');

    await act(async () => {
      fireEvent.click(within(first).getByRole('button', { name: 'Sign petition' }));
    });

    expect(within(first).getByRole('alert').textContent).toMatch(/HTTP 500/);
    expect(within(first).getByRole('button', { name: 'Sign petition' }).hasAttribute('disabled')).toBe(false);
  });

  it('applies live petition deltas for its own reel only', async () => {
    const view = renderAt('/');
    const first = await card('Reel 1');

    act(() => pulse.fake.emit('petition', { reelId: '665000000000000000000001', petitionCount: 12 }));
    act(() => pulse.fake.emit('petition', { reelId: '665000000000000000000002', petitionCount: 99 }));
    act(() => pulse.fake.emit('petition', { reelId: 1, petitionCount: 'x' }));

    expect(within(first).getByText('12 signatures')).toBeTruthy();
    expect(within(await card('Reel 2')).getByText('99 signatures')).toBeTruthy();

    view.unmount();
    expect(pulse.fake.unsubscribe).toHaveBeenCalledWith('petition');
  });
});

describe('dossier', () => {
  it('shows the evidence of one reel with its telemetry', async () => {
    api.fetchReel.mockResolvedValue(reel(1));
    renderAt('/dossier/665000000000000000000001');

    expect(await screen.findByRole('heading', { level: 2, name: 'Reel 1' })).toBeTruthy();
    expect(api.fetchReel).toHaveBeenCalledWith('665000000000000000000001', expect.any(AbortSignal));
    const evidence = screen.getByRole('list', { name: 'Evidence' });
    expect(within(evidence).getByText('Ban log')).toBeTruthy();
    expect(within(evidence).getByText(/Anti-cheat/)).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Recoil telemetry: Reel 1' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back to the reels' })).toBeTruthy();
  });

  it('shows an alert for a reel that does not exist', async () => {
    api.fetchReel.mockRejectedValue(new Error('Reel not found'));
    renderAt('/dossier/0123456789abcdef01234567');

    expect((await screen.findByRole('alert')).textContent).toMatch(/Reel not found/);
  });
});

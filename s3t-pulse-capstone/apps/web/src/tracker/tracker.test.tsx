import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/routes.tsx';
import { PulseProvider } from '../state/PulseProvider.tsx';
import { createPulseFake, polyfillDialog } from '../test/fakes.ts';
import { computeLosingStreak, computeStanding } from './standing.ts';

// Contract: docs/project-rules.md section 12, Track B (fictional league).
const api = vi.hoisted(() => ({
  fetchReels: vi.fn(() => new Promise(() => {})),
  fetchReel: vi.fn(),
  signPetition: vi.fn(),
  fetchMatches: vi.fn(),
  fetchReactions: vi.fn(),
  postReaction: vi.fn(),
  signMedia: vi.fn(),
  uploadMedia: vi.fn(),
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

const row = (team: string, points: number, played = 8) => ({
  team,
  played,
  won: 0,
  drawn: 0,
  lost: 0,
  goalsFor: points,
  goalsAgainst: 0,
  points,
});

// After matchday 8 Man Dan FC is 7th of 8; after matchday 7 it was 6th.
const TABLE_8 = [
  row('Sao Bắc FC', 18), row('Cảng Đông', 15), row('Hải Long United', 12), row('Thép Xanh', 11),
  row('Phố Núi FC', 9), row('Sông Hàn City', 7), row('Man Dan FC', 6), row('Đồi Chè Rovers', 4),
];
const TABLE_7 = TABLE_8.map((r) => (r.team === 'Sông Hàn City' ? { ...r, points: 4 } : r));
const SCORES: [number, number][] = [[2, 1], [1, 1], [0, 2], [1, 0], [0, 1], [1, 3], [0, 2], [2, 4]];

const match = (matchday: number, [goalsFor, goalsAgainst]: [number, number], table = TABLE_8) => ({
  _id: `6650000000000000000000${String(matchday).padStart(2, '0')}`,
  matchday,
  date: new Date(Date.UTC(2026, 8, 5 + (matchday - 1) * 7)).toISOString(),
  opponent: 'Cảng Đông',
  home: matchday % 2 === 1,
  goalsFor,
  goalsAgainst,
  table: matchday === 7 ? TABLE_7 : table,
});
const MATCHES = SCORES.map((score, i) => match(i + 1, score)).reverse();

const reaction = (n: number, over: Record<string, unknown> = {}) => ({
  _id: `66600000000000000000000${n}`,
  author: `CĐV ${n}`,
  text: `Phản ứng ${n}`,
  clientRequestId: `00000000-0000-4000-8000-00000000000${n}`,
  createdAt: new Date(Date.UTC(2026, 10, 1, 12, n)).toISOString(),
  ...over,
});

function renderTracker() {
  const router = createMemoryRouter(routes, { initialEntries: ['/tracker'] });
  return render(
    <PulseProvider>
      <RouterProvider router={router} />
    </PulseProvider>
  );
}

const reactionList = () => screen.findByRole('list', { name: 'Fan reactions' });
const textBox = () => screen.getByRole('textbox', { name: 'Your reaction' });
const submit = () =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Post reaction' }));
  });

beforeEach(() => {
  polyfillDialog();
  pulse.fake = createPulseFake();
  auth.user = null;
  api.fetchMatches.mockResolvedValue(MATCHES);
  api.fetchReactions.mockResolvedValue([reaction(2), reaction(1)]);
  api.postReaction.mockReset();
  api.signMedia.mockReset();
  api.uploadMedia.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe('standing logic', () => {
  it('counts the current and the longest losing run', () => {
    expect(computeLosingStreak(MATCHES)).toEqual({ current: 4, longest: 4 });
  });

  it('finds the second-from-bottom place, the change and the gap to safety', () => {
    expect(computeStanding(TABLE_8, 'Man Dan FC', TABLE_7)).toEqual({
      position: 7,
      total: 8,
      change: -1,
      secondFromBottom: true,
      inRelegation: true,
      gapToSafety: 1,
    });
  });
});

describe('crisis tracker', () => {
  it('shows the streak, the standing and the table after the last matchday', async () => {
    renderTracker();

    expect(await screen.findByText('4 consecutive losses')).toBeTruthy();
    expect(screen.getByText('Longest run: 4')).toBeTruthy();
    expect(screen.getByText('7th of 8')).toBeTruthy();
    expect(screen.getByText('Down 1 place since matchday 7')).toBeTruthy();
    expect(screen.getByText('1 point from safety')).toBeTruthy();

    const table = screen.getByRole('table', { name: 'League table after matchday 8' });
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(9);
    const manDan = rows.find((r) => r.textContent?.includes('Man Dan FC'));
    expect(manDan && within(manDan).getByText('Second from bottom')).toBeTruthy();
  });

  it('updates the streak when a match delta arrives and ignores bad data', async () => {
    renderTracker();
    await screen.findByText('4 consecutive losses');

    act(() => pulse.fake.emit('match', { matchday: 'nine' }));
    act(() => pulse.fake.emit('match', match(9, [0, 1])));
    act(() => pulse.fake.emit('match', match(9, [0, 1])));

    expect(screen.getByText('5 consecutive losses')).toBeTruthy();
    expect(screen.getByRole('table', { name: 'League table after matchday 9' })).toBeTruthy();
  });
});

describe('fan reactions', () => {
  it('lists the parsed reactions newest first', async () => {
    api.fetchReactions.mockResolvedValue([reaction(2), { _id: 'bad' }, reaction(1)]);
    renderTracker();

    const items = within(await reactionList()).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining('Phản ứng 2'),
      expect.stringContaining('Phản ứng 1'),
    ]);
  });

  it('merges reaction deltas by _id without refetching', async () => {
    renderTracker();
    const list = await reactionList();

    act(() => pulse.fake.emit('reaction', reaction(3)));
    act(() => pulse.fake.emit('reaction', reaction(3)));
    act(() => pulse.fake.emit('reaction', { text: 'no id' }));

    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]?.textContent).toContain('Phản ứng 3');
    expect(api.fetchReactions).toHaveBeenCalledTimes(1);
  });

  it('asks a signed-out fan to sign in instead of posting', async () => {
    renderTracker();
    await reactionList();
    fireEvent.change(textBox(), { target: { value: 'Lại thua' } });

    await submit();

    expect(screen.getByRole('dialog', { name: 'Đăng nhập' })).toBeTruthy();
    expect(api.postReaction).not.toHaveBeenCalled();
  });

  it('rejects an empty or too long text before any request', async () => {
    auth.user = { uid: 'u1' };
    renderTracker();
    await reactionList();

    fireEvent.change(textBox(), { target: { value: '   ' } });
    await submit();
    fireEvent.change(textBox(), { target: { value: 'x'.repeat(281) } });
    await submit();

    expect(screen.getByText('Write 1-280 characters.')).toBeTruthy();
    expect(textBox().getAttribute('aria-invalid')).toBe('true');
    expect(api.postReaction).not.toHaveBeenCalled();
  });

  it('posts once with a clientRequestId and shows the saved reaction once', async () => {
    auth.user = { uid: 'u1' };
    api.postReaction.mockResolvedValue(reaction(4, { text: 'Lại thua' }));
    renderTracker();
    const list = await reactionList();
    fireEvent.change(textBox(), { target: { value: '  Lại thua  ' } });

    await submit();
    act(() => pulse.fake.emit('reaction', reaction(4, { text: 'Lại thua' })));

    expect(api.postReaction).toHaveBeenCalledTimes(1);
    expect(api.postReaction).toHaveBeenCalledWith({
      text: 'Lại thua',
      clientRequestId: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
    expect(within(list).getAllByText('Lại thua')).toHaveLength(1);
    expect((textBox() as HTMLTextAreaElement).value).toBe('');
  });

  it('signs, uploads straight to storage, then posts with the media URL', async () => {
    auth.user = { uid: 'u1' };
    const order: string[] = [];
    api.signMedia.mockImplementation(async () => {
      order.push('sign');
      return {
        uploadUrl: 'http://storage.test/pulse/reactions/u1/a.png?X-Amz-Signature=x',
        publicUrl: 'http://media.test/pulse/reactions/u1/a.png',
        expiresIn: 120,
      };
    });
    api.uploadMedia.mockImplementation(async () => {
      order.push('upload');
    });
    api.postReaction.mockImplementation(async (body: { mediaUrl?: string }) => {
      order.push('post');
      return reaction(5, { mediaUrl: body.mediaUrl });
    });
    renderTracker();
    await reactionList();
    const file = new File([new Uint8Array([0x89, 0x50])], 'stand.png', { type: 'image/png' });
    fireEvent.change(textBox(), { target: { value: 'Ảnh khán đài' } });
    fireEvent.change(screen.getByLabelText('Photo (optional)'), { target: { files: [file] } });

    await submit();

    expect(order).toEqual(['sign', 'upload', 'post']);
    expect(api.signMedia).toHaveBeenCalledWith(file);
    expect(api.uploadMedia).toHaveBeenCalledWith(
      'http://storage.test/pulse/reactions/u1/a.png?X-Amz-Signature=x',
      file
    );
    expect(api.postReaction).toHaveBeenCalledWith(
      expect.objectContaining({ mediaUrl: 'http://media.test/pulse/reactions/u1/a.png' })
    );
  });

  it('refuses a file that is not a small JPEG, PNG or WebP', async () => {
    auth.user = { uid: 'u1' };
    renderTracker();
    await reactionList();
    const gif = new File([new Uint8Array([0x47, 0x49, 0x46])], 'a.gif', { type: 'image/gif' });
    fireEvent.change(textBox(), { target: { value: 'Ảnh' } });
    fireEvent.change(screen.getByLabelText('Photo (optional)'), { target: { files: [gif] } });

    await submit();

    expect(screen.getByText('Choose a JPEG, PNG or WebP image up to 5 MB.')).toBeTruthy();
    expect(api.signMedia).not.toHaveBeenCalled();
    expect(api.postReaction).not.toHaveBeenCalled();
  });

  it('keeps the text and shows the error when posting fails', async () => {
    auth.user = { uid: 'u1' };
    api.postReaction.mockRejectedValue(new Error('HTTP 503'));
    renderTracker();
    await reactionList();
    fireEvent.change(textBox(), { target: { value: 'Lại thua' } });

    await submit();

    expect(screen.getByRole('alert').textContent).toMatch(/HTTP 503/);
    expect((textBox() as HTMLTextAreaElement).value).toBe('Lại thua');
  });
});

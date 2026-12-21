import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/routes.tsx';
import { PulseProvider } from '../state/PulseProvider.tsx';
import { polyfillDialog } from '../test/fakes.ts';

// Contract: docs/project-rules.md section 12, dual agents (WebMCP). The
// browser agent calls tool.execute(input, client); write tools must get
// consent through client.requestUserInteraction before any request.
const api = vi.hoisted(() => ({
  fetchReels: vi.fn(),
  fetchReel: vi.fn(),
  signPetition: vi.fn(),
  fetchMatches: vi.fn(),
  fetchReactions: vi.fn(() => new Promise(() => {})),
  postReaction: vi.fn(),
  signMedia: vi.fn(),
  uploadMedia: vi.fn(),
}));
const firebase = vi.hoisted(() => ({ auth: { currentUser: null as null | { uid: string } } }));

vi.mock('../api/pulse-api.ts', () => api);
vi.mock('../lib/firebase.ts', () => firebase);
vi.mock('../auth/useAuthUser.ts', () => ({ useAuthUser: () => firebase.auth.currentUser }));
vi.mock('../realtime/pulse-channel.ts', () => ({ subscribePulse: () => () => {} }));

interface Tool {
  name: string;
  description: string;
  inputSchema: { type: string; additionalProperties?: boolean };
  annotations?: { readOnlyHint?: boolean };
  execute: (input: unknown, client: Client) => Promise<unknown>;
}
interface Client {
  requestUserInteraction: <T>(callback: () => Promise<T>) => Promise<T>;
}

const tools = new Map<string, Tool>();
const modelContext = {
  registerTool: vi.fn((tool: Tool) => {
    tools.set(tool.name, tool);
  }),
  unregisterTool: vi.fn((name: string) => {
    tools.delete(name);
  }),
};
const client: Client = {
  requestUserInteraction: vi.fn((callback) => callback()),
};

const REEL = {
  _id: '665000000000000000000001',
  title: 'Himass handcam POV',
  player: 'himass',
  zone: 'SEA',
  videoUrl: '/reels/reel-1.webm',
  fps: 59.8,
  verticalRecoilDeg: 14.2,
  syncOffsetMs: 0,
  petitionCount: 3,
  evidence: [],
  createdAt: '2026-09-23T14:00:00.000Z',
};
const row = (team: string, points: number) => ({
  team, played: 2, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points,
});
const MATCHES = [2, 1].map((matchday) => ({
  _id: `66500000000000000000010${matchday}`,
  matchday,
  date: new Date(Date.UTC(2026, 8, matchday * 7)).toISOString(),
  opponent: 'Cảng Đông',
  home: true,
  goalsFor: 0,
  goalsAgainst: 1,
  table: [row('A', 6), row('B', 3), row('Man Dan FC', 0), row('C', 0)],
}));

function renderApp() {
  const router = createMemoryRouter(routes, { initialEntries: ['/tracker'] });
  return render(
    <PulseProvider>
      <RouterProvider router={router} />
    </PulseProvider>
  );
}

const tool = (name: string) => {
  const found = tools.get(name);
  if (!found) throw new Error(`${name} not registered`);
  return found;
};

beforeEach(() => {
  polyfillDialog();
  tools.clear();
  vi.clearAllMocks();
  firebase.auth.currentUser = { uid: 'u1' };
  Object.defineProperty(navigator, 'modelContext', { value: modelContext, configurable: true });
  api.fetchReels.mockResolvedValue([REEL, { ...REEL, _id: '665000000000000000000002', player: 'tanvuu', title: 'TanVuu POV' }]);
  api.fetchMatches.mockResolvedValue(MATCHES);
  api.signPetition.mockResolvedValue({ status: 'SIGNED', petitionCount: 4 });
  api.postReaction.mockResolvedValue({
    _id: '666000000000000000000009',
    author: 'Fan',
    text: 'Cố lên Man Dan',
    clientRequestId: '0b9f6a3e-8f1c-4c2a-9d4e-2f7b1a6c5d10',
    createdAt: '2026-11-01T12:00:00.000Z',
  });
});
afterEach(() => {
  delete (navigator as { modelContext?: unknown }).modelContext;
});

describe('WebMCP tools', () => {
  it('registers nothing when the browser has no modelContext', () => {
    delete (navigator as { modelContext?: unknown }).modelContext;
    renderApp();

    expect(modelContext.registerTool).not.toHaveBeenCalled();
  });

  it('registers two read-only and two write tools with strict input schemas', () => {
    renderApp();

    expect([...tools.keys()].sort()).toEqual([
      'get_crisis_status',
      'list_reels',
      'post_fan_reaction',
      'sign_petition',
    ]);
    expect(tool('list_reels').annotations?.readOnlyHint).toBe(true);
    expect(tool('get_crisis_status').annotations?.readOnlyHint).toBe(true);
    expect(tool('sign_petition').annotations?.readOnlyHint).toBe(false);
    expect(tool('post_fan_reaction').annotations?.readOnlyHint).toBe(false);
    for (const t of tools.values()) {
      expect(t.inputSchema).toMatchObject({ type: 'object', additionalProperties: false });
    }
  });

  it('lists reels for the agent, optionally by player', async () => {
    renderApp();

    const all = (await tool('list_reels').execute({}, client)) as unknown[];
    const himass = (await tool('list_reels').execute({ player: 'himass' }, client)) as unknown[];

    expect(all).toHaveLength(2);
    expect(himass).toEqual([
      {
        id: '665000000000000000000001',
        title: 'Himass handcam POV',
        player: 'himass',
        zone: 'SEA',
        fps: 59.8,
        badge: 'NOMINAL',
        petitionCount: 3,
      },
    ]);
    expect(client.requestUserInteraction).not.toHaveBeenCalled();
  });

  it('reports the crisis status without asking the user', async () => {
    renderApp();

    const status = await tool('get_crisis_status').execute({}, client);

    expect(status).toMatchObject({
      losingStreak: 2,
      longestLosingStreak: 2,
      // Level with C on every count: the name breaks the tie, so 4th.
      position: 4,
      total: 4,
      gapToSafety: 3,
      lastMatchday: 2,
    });
    expect(client.requestUserInteraction).not.toHaveBeenCalled();
  });

  it('rejects bad input before asking for consent', async () => {
    renderApp();

    await expect(tool('sign_petition').execute({ reelId: 'x' }, client)).rejects.toThrow(/reelId/);
    await expect(tool('post_fan_reaction').execute({ text: '', extra: 1 }, client)).rejects.toThrow(/text/);
    expect(client.requestUserInteraction).not.toHaveBeenCalled();
    expect(api.signPetition).not.toHaveBeenCalled();
    expect(api.postReaction).not.toHaveBeenCalled();
  });

  it('refuses a write when nobody is signed in', async () => {
    firebase.auth.currentUser = null;
    renderApp();

    await expect(
      tool('sign_petition').execute({ reelId: '665000000000000000000001' }, client)
    ).rejects.toThrow(/sign in/i);
    expect(client.requestUserInteraction).not.toHaveBeenCalled();
  });

  it('sends nothing when the user denies the consent dialog', async () => {
    renderApp();

    let result!: Promise<unknown>;
    act(() => {
      result = tool('sign_petition').execute({ reelId: '665000000000000000000001' }, client);
      result.catch(() => {});
    });
    const dialog = await screen.findByRole('dialog', { name: 'Allow the AI agent to act?' });
    expect(dialog.textContent).toContain('Sign the petition for "Himass handcam POV"');
    fireEvent.click(screen.getByRole('button', { name: 'Deny' }));

    await expect(result).rejects.toThrow(/declined/);
    expect(client.requestUserInteraction).toHaveBeenCalledTimes(1);
    expect(api.signPetition).not.toHaveBeenCalled();
  });

  it('signs once after the user allows it', async () => {
    renderApp();

    let result!: Promise<unknown>;
    act(() => {
      result = tool('sign_petition').execute({ reelId: '665000000000000000000001' }, client);
    });
    await screen.findByRole('dialog', { name: 'Allow the AI agent to act?' });
    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));

    await expect(result).resolves.toEqual({ status: 'SIGNED', petitionCount: 4 });
    expect(api.signPetition).toHaveBeenCalledTimes(1);
    expect(api.signPetition).toHaveBeenCalledWith('665000000000000000000001');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('shows the exact reaction text before posting it', async () => {
    renderApp();

    let result!: Promise<unknown>;
    act(() => {
      result = tool('post_fan_reaction').execute({ text: 'Cố lên Man Dan' }, client);
    });
    const dialog = await screen.findByRole('dialog', { name: 'Allow the AI agent to act?' });
    expect(dialog.textContent).toContain('Post this fan reaction: "Cố lên Man Dan"');
    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));

    await expect(result).resolves.toMatchObject({ _id: '666000000000000000000009' });
    expect(api.postReaction).toHaveBeenCalledTimes(1);
    expect(api.postReaction).toHaveBeenCalledWith({
      text: 'Cố lên Man Dan',
      clientRequestId: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
  });

  it('unregisters every tool on unmount', () => {
    const view = renderApp();
    view.unmount();

    expect(modelContext.unregisterTool.mock.calls.map(([name]) => name).sort()).toEqual([
      'get_crisis_status',
      'list_reels',
      'post_fan_reaction',
      'sign_petition',
    ]);
  });
});

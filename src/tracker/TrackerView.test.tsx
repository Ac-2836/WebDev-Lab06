import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Match, TableRow } from '../types/match.ts';
import { TrackerView } from './TrackerView.tsx';

// Contract (slides 21 and 32, project-rules section 10):
//   <TrackerView /> fetches GET /api/v2/mandan/matches once (AbortController,
//   response.ok checked) and subscribes once to Pusher `mandan` / `recorded`.
//   It shows, derived during render:
//   - region "Chuỗi thua": "Hiện tại: N trận", "Dài nhất: N trận"
//   - region "Vị trí": "P/T", the change since the previous matchday
//     ("Tụt N bậc" / "Lên N bậc" / "Giữ nguyên") and "Cách nhóm an toàn:
//     N điểm" when in the bottom two
//   - the latest table: <table> with a caption, column headers and one
//     row header per team; relegation is written as text ("Xuống hạng",
//     plus "Áp chót" for Man Dan FC second from bottom), not colour only
//   - the latest match's fan reactions
//   A `recorded` delta is Zod-parsed and merged by _id (no refetch); an
//   invalid one is ignored. A failed fetch shows role="alert" with a retry.

type Handler = (data: unknown) => void;

const { pusher } = vi.hoisted(() => ({
  pusher: { clients: 0, handlers: {} as Record<string, Handler>, channels: [] as string[] },
}));

vi.mock('pusher-js', () => ({
  default: class {
    constructor() {
      pusher.clients += 1;
    }
    subscribe(name: string) {
      pusher.channels.push(name);
      return {
        bind: (event: string, fn: Handler) => {
          pusher.handlers[event] = fn;
        },
        unbind_all: () => undefined,
      };
    }
    unsubscribe() {}
    disconnect() {}
  },
}));

const TEAM = 'Man Dan FC';

const row = (team: string, points: number, goalsFor = 5, goalsAgainst = 5): TableRow => ({
  team,
  played: 3,
  won: 0,
  drawn: 0,
  lost: 0,
  goalsFor,
  goalsAgainst,
  points,
});

const match = (
  matchday: number,
  goalsFor: number,
  goalsAgainst: number,
  table: TableRow[],
  reactions: Match['reactions'] = []
): Match => ({
  _id: `66b00000000000000000000${matchday}`,
  matchday,
  date: `2026-09-${String(matchday * 7).padStart(2, '0')}T19:00:00.000Z`,
  opponent: `Đối thủ ${matchday}`,
  home: matchday % 2 === 1,
  goalsFor,
  goalsAgainst,
  table,
  reactions,
});

const MD1 = match(1, 2, 0, [row(TEAM, 3), row('Alpha', 3), row('Bravo', 0), row('Charlie', 0)]);
const MD2 = match(2, 0, 1, [row(TEAM, 3, 6, 4), row('Alpha', 6), row('Bravo', 3, 4, 6), row('Charlie', 1)]);
const MD3 = match(
  3,
  1,
  3,
  [row(TEAM, 3, 7, 7), row('Alpha', 9), row('Bravo', 6), row('Charlie', 1)],
  [{ _id: 'r1', author: 'CĐV #12', text: 'Lại thua (hư cấu).' }]
);
const MD4 = match(
  4,
  0,
  1,
  [row(TEAM, 3, 7, 8), row('Alpha', 12), row('Bravo', 9), row('Charlie', 1)],
  [{ _id: 'r2', author: 'CĐV #40', text: 'Thua tiếp (hư cấu).' }]
);

const respond = (body: unknown, status = 200) =>
  Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as Response);

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  pusher.clients = 0;
  pusher.handlers = {};
  pusher.channels = [];
  fetchMock = vi.fn(() => respond([MD2, MD3, MD1]));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const region = (name: string) => screen.getByRole('region', { name });
const teamRow = (team: string) =>
  screen.getByRole('rowheader', { name: team }).closest('tr') as HTMLElement;

describe('TrackerView', () => {
  it('shows the streak, the standing, the table and the reactions', async () => {
    render(<TrackerView />);

    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy();
    await screen.findByRole('table');
    expect(region('Chuỗi thua').textContent).toContain('Hiện tại: 2 trận');
    expect(region('Chuỗi thua').textContent).toContain('Dài nhất: 2 trận');
    expect(region('Vị trí').textContent).toContain('3/4');
    expect(region('Vị trí').textContent).toContain('Tụt 1 bậc');
    expect(region('Vị trí').textContent).toContain('Cách nhóm an toàn: 3 điểm');

    const table = screen.getByRole('table');
    expect(within(table).getByText(/vòng 3/)).toBeTruthy(); // caption
    expect(within(table).getAllByRole('columnheader').length).toBeGreaterThan(3);
    expect(within(table).getAllByRole('rowheader').map((c) => c.textContent)).toEqual([
      'Alpha',
      'Bravo',
      TEAM,
      'Charlie',
    ]);
    expect(teamRow(TEAM).textContent).toContain('Áp chót');
    expect(teamRow(TEAM).textContent).toContain('Xuống hạng');
    expect(teamRow('Charlie').textContent).toContain('Xuống hạng');
    expect(teamRow('Bravo').textContent).not.toContain('Xuống hạng');

    expect(screen.getByText('Lại thua (hư cấu).')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/api/v2/mandan/matches');
  });

  it('merges a recorded match without refetching', async () => {
    render(<TrackerView />);
    await screen.findByRole('table');
    expect(pusher.clients).toBe(1);
    expect(pusher.channels).toEqual(['mandan']);

    act(() => pusher.handlers.recorded?.(MD4));
    expect(region('Chuỗi thua').textContent).toContain('Hiện tại: 3 trận');
    expect(region('Vị trí').textContent).toContain('Giữ nguyên');
    expect(region('Vị trí').textContent).toContain('Cách nhóm an toàn: 6 điểm');
    expect(screen.getByText('Thua tiếp (hư cấu).')).toBeTruthy();

    act(() => pusher.handlers.recorded?.(MD4)); // duplicate delivery
    act(() => pusher.handlers.recorded?.({ matchday: 'bad' })); // invalid
    expect(region('Chuỗi thua').textContent).toContain('Hiện tại: 3 trận');
    expect(screen.getAllByText('Thua tiếp (hư cấu).')).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows an alert with a retry when loading fails', async () => {
    fetchMock.mockImplementationOnce(() => respond({ error: 'Máy chủ lỗi' }, 500));
    render(<TrackerView />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Máy chủ lỗi');
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    await screen.findByRole('table');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

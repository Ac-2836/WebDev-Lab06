import { describe, expect, it } from 'vitest';
import type { Match, TableRow } from '../types/match.ts';
import { computeLosingStreak, computeStanding } from './standing.ts';

// Contract (slides 21 and 32, project-rules section 10):
//   computeLosingStreak(matches) -> { current, longest }
//     A loss is goalsFor < goalsAgainst; a draw or a win ends a streak.
//     Matches are ordered by date whatever the input order; an empty
//     season gives { current: 0, longest: 0 }.
//   computeStanding(table, team, previousTable?) -> Standing | null
//     Table order: points, goal difference, goals scored (all desc), then
//     team name (asc). Bottom two places are relegation.
//     { position, total, change, secondFromBottom, inRelegation,
//       gapToSafety }
//     change = previous position - position (positive = moved up), null
//     without a previous table or when the team was not in it.
//     gapToSafety = points needed to reach the lowest safe place (third
//     from bottom), 0 when already safe. null when team is not in table.

const TEAM = 'Man Dan FC';

let id = 0;
const match = (date: string, goalsFor: number, goalsAgainst: number): Match => ({
  _id: `66a0000000000000000000${String(++id).padStart(2, '0')}`,
  matchday: id,
  date: `${date}T19:00:00.000Z`,
  opponent: 'Đối thủ hư cấu',
  home: true,
  goalsFor,
  goalsAgainst,
  table: [],
  reactions: [],
});

const row = (
  team: string,
  points: number,
  goalsFor: number,
  goalsAgainst: number
): TableRow => ({
  team,
  played: 10,
  won: 0,
  drawn: 0,
  lost: 0,
  goalsFor,
  goalsAgainst,
  points,
});

describe('computeLosingStreak', () => {
  it('is zero for an empty season', () => {
    expect(computeLosingStreak([])).toEqual({ current: 0, longest: 0 });
  });

  it('counts consecutive losses up to the latest match', () => {
    const season = [
      match('2026-08-01', 2, 0),
      match('2026-08-08', 0, 1),
      match('2026-08-15', 1, 3),
      match('2026-08-22', 0, 4),
    ];
    expect(computeLosingStreak(season)).toEqual({ current: 3, longest: 3 });
  });

  it('ends a streak on a draw, including 0-0', () => {
    const season = [
      match('2026-08-01', 0, 1),
      match('2026-08-08', 0, 2),
      match('2026-08-15', 0, 0),
    ];
    expect(computeLosingStreak(season)).toEqual({ current: 0, longest: 2 });
  });

  it('keeps the longest streak after a win', () => {
    const season = [
      match('2026-08-01', 0, 1),
      match('2026-08-08', 0, 1),
      match('2026-08-15', 1, 2),
      match('2026-08-22', 3, 1),
      match('2026-08-29', 1, 2),
    ];
    expect(computeLosingStreak(season)).toEqual({ current: 1, longest: 3 });
  });

  it('orders matches by date whatever the input order', () => {
    const season = [
      match('2026-08-29', 0, 2),
      match('2026-08-01', 4, 0),
      match('2026-08-22', 0, 1),
      match('2026-08-08', 1, 1),
    ];
    expect(computeLosingStreak(season)).toEqual({ current: 2, longest: 2 });
  });
});

describe('computeStanding', () => {
  // Points, then goal difference, then goals scored, then name.
  const table = [
    row('Bravo', 9, 10, 8), // 5th: GD +2, 10 scored
    row(TEAM, 5, 6, 14), // 7th of 8
    row('Alpha', 20, 20, 5), // 1st
    row('Delta', 9, 12, 10), // 4th: GD +2, 12 scored
    row('Hotel', 4, 3, 12), // 8th
    row('Echo', 9, 9, 9), // 6th: GD 0
    row('Charlie', 15, 15, 9), // 2nd
    row('Golf', 12, 11, 11), // 3rd
  ];

  it('places the team and flags second from bottom', () => {
    expect(computeStanding(table, TEAM)).toEqual({
      position: 7,
      total: 8,
      change: null,
      secondFromBottom: true,
      inRelegation: true,
      gapToSafety: 4,
    });
  });

  it('breaks ties by goal difference, goals scored, then name', () => {
    const tied = [row('Zulu', 9, 10, 8), row('Yankee', 9, 10, 8), row('Xray', 9, 12, 10)];
    expect(computeStanding(tied, 'Xray')?.position).toBe(1);
    expect(computeStanding(tied, 'Yankee')?.position).toBe(2);
    expect(computeStanding(tied, 'Zulu')?.position).toBe(3);
  });

  it('reports the change since the previous table', () => {
    const previous = [
      row('Alpha', 17, 17, 5),
      row(TEAM, 5, 6, 12),
      row('Bravo', 6, 9, 8),
      row('Charlie', 12, 13, 9),
      row('Delta', 4, 10, 10),
      row('Echo', 4, 7, 9),
      row('Golf', 9, 10, 10),
      row('Hotel', 4, 3, 10),
    ];
    // Previously 5th (5 points, above three 4-point teams), now 7th.
    expect(computeStanding(table, TEAM, previous)?.change).toBe(-2);
  });

  it('is zero gap when the team is safe', () => {
    expect(computeStanding(table, 'Bravo')).toMatchObject({
      position: 5,
      secondFromBottom: false,
      inRelegation: false,
      gapToSafety: 0,
    });
  });

  it('returns null for a team that is not in the table', () => {
    expect(computeStanding(table, 'Unknown FC')).toBeNull();
  });
});

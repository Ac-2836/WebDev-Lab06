import type { Match, TableRow } from '../api/schemas.ts';

// Derived values for the tracker (ported from the homework): computed
// during render, never stored.

export interface LosingStreak {
  current: number;
  longest: number;
}

export function computeLosingStreak(matches: Match[]): LosingStreak {
  const byDate = matches.toSorted((a, b) => a.date.localeCompare(b.date));
  let current = 0;
  let longest = 0;
  for (const m of byDate) {
    current = m.goalsFor < m.goalsAgainst ? current + 1 : 0;
    longest = Math.max(longest, current);
  }
  return { current, longest };
}

export interface Standing {
  position: number;
  total: number;
  /** Places gained since the previous table (negative = dropped). */
  change: number | null;
  secondFromBottom: boolean;
  inRelegation: boolean;
  /** Points needed to reach the lowest safe place; 0 when safe. */
  gapToSafety: number;
}

const RELEGATION_PLACES = 2;

const goalDifference = (r: TableRow) => r.goalsFor - r.goalsAgainst;

export const sortTable = (table: TableRow[]) =>
  table.toSorted(
    (a, b) =>
      b.points - a.points ||
      goalDifference(b) - goalDifference(a) ||
      b.goalsFor - a.goalsFor ||
      a.team.localeCompare(b.team)
  );

const positionOf = (sorted: TableRow[], team: string) => sorted.findIndex((r) => r.team === team) + 1;

export function computeStanding(
  table: TableRow[],
  team: string,
  previousTable?: TableRow[]
): Standing | null {
  const sorted = sortTable(table);
  const position = positionOf(sorted, team);
  if (position === 0) return null;

  const total = sorted.length;
  const previous = previousTable ? positionOf(sortTable(previousTable), team) : 0;
  const lowestSafe = sorted[total - RELEGATION_PLACES - 1];
  const inRelegation = position > total - RELEGATION_PLACES;
  const points = sorted[position - 1]?.points ?? 0;

  return {
    position,
    total,
    change: previous ? previous - position : null,
    secondFromBottom: position === total - 1,
    inRelegation,
    gapToSafety: inRelegation && lowestSafe ? lowestSafe.points - points : 0,
  };
}

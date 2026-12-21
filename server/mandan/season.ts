// Fictional league simulation shared by the seed and `npm run mandan:record`.
// Man Dan FC's score is given; every other fixture of the matchday gets a
// deterministic score from the matchday number, so reruns are stable.

export const MAN_DAN = 'Man Dan FC';

export const TEAMS = [
  MAN_DAN,
  'Sao Bắc FC',
  'Cảng Đông',
  'Hải Long United',
  'Thép Xanh',
  'Phố Núi FC',
  'Sông Hàn City',
  'Đồi Chè Rovers',
];

export interface Row {
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}

export interface Matchday {
  matchday: number;
  date: Date;
  opponent: string;
  home: boolean;
  goalsFor: number;
  goalsAgainst: number;
  table: Row[];
  reactions: { author: string; text: string }[];
}

const SEASON_START = Date.UTC(2026, 8, 5, 19); // Sat 5 Sep 2026, 19:00 UTC
const WEEK = 7 * 24 * 3600 * 1000;

export const emptyTable = (): Row[] =>
  TEAMS.map((team) => ({
    team,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    points: 0,
  }));

/** Circle-method round robin: the pairs of round r (Man Dan fixed first). */
function pairings(round: number): [string, string][] {
  const rest = TEAMS.slice(1);
  const k = round % rest.length;
  const rotated = [...rest.slice(k), ...rest.slice(0, k)];
  const circle = [TEAMS[0] ?? MAN_DAN, ...rotated];
  const half = circle.length / 2;
  return Array.from({ length: half }, (_, i) => [
    circle[i] ?? '',
    circle[circle.length - 1 - i] ?? '',
  ]);
}

function apply(table: Row[], team: string, scored: number, conceded: number) {
  const row = table.find((r) => r.team === team);
  if (!row) throw new Error(`Unknown team ${team}`);
  row.played += 1;
  row.goalsFor += scored;
  row.goalsAgainst += conceded;
  if (scored > conceded) {
    row.won += 1;
    row.points += 3;
  } else if (scored === conceded) {
    row.drawn += 1;
    row.points += 1;
  } else {
    row.lost += 1;
  }
}

const REACTIONS = {
  loss: [
    'Lại thua. Tuần sau tôi vẫn ra sân, nhưng mang theo khăn giấy.',
    'Hàng thủ hôm nay như cửa hàng tiện lợi: mở 24/7.',
    'Chuỗi thua dài hơn cả hàng chờ vé.',
  ],
  draw: [
    'Một điểm cũng là điểm. Cả khán đài thở phào.',
    'Hòa mà như thắng, vì mấy tuần nay toàn thua.',
  ],
  win: [
    'THẮNG RỒI! Khán đài B hát tới tận nửa đêm.',
    'Ba điểm quý như vàng trong cuộc đua trụ hạng.',
  ],
};

/** Plays one matchday on top of the previous table. */
export function playMatchday(
  previous: Row[],
  matchday: number,
  goalsFor: number,
  goalsAgainst: number
): Matchday {
  const table = previous.map((r) => ({ ...r }));
  let opponent = '';
  let home = matchday % 2 === 1;
  for (const [a, b] of pairings(matchday - 1)) {
    if (a === MAN_DAN || b === MAN_DAN) {
      opponent = a === MAN_DAN ? b : a;
      apply(table, MAN_DAN, goalsFor, goalsAgainst);
      apply(table, opponent, goalsAgainst, goalsFor);
      continue;
    }
    // Deterministic 0-3 goals per side from the matchday and team names.
    const seed = (matchday * 31 + a.length * 7 + b.length * 3) % 16;
    const goalsA = seed % 4;
    const goalsB = Math.floor(seed / 4);
    apply(table, a, goalsA, goalsB);
    apply(table, b, goalsB, goalsA);
  }
  const kind =
    goalsFor < goalsAgainst ? 'loss' : goalsFor === goalsAgainst ? 'draw' : 'win';
  const pool = REACTIONS[kind];
  const reactions = [0, 1].map((i) => ({
    author: `CĐV Man Dan #${((matchday * 7 + i * 13) % 90) + 10}`,
    text: pool[(matchday + i) % pool.length] ?? '',
  }));
  if (!opponent) home = true;
  return {
    matchday,
    date: new Date(SEASON_START + (matchday - 1) * WEEK),
    opponent,
    home,
    goalsFor,
    goalsAgainst,
    table,
    reactions,
  };
}

/** Man Dan FC scores of the seeded season: a long losing run at the end. */
export const SEED_SCORES: [number, number][] = [
  [2, 1],
  [1, 1],
  [0, 2],
  [1, 0],
  [0, 1],
  [1, 3],
  [0, 2],
  [2, 4],
];

export function seasonFrom(scores: [number, number][]): Matchday[] {
  const days: Matchday[] = [];
  let table = emptyTable();
  scores.forEach(([gf, ga], i) => {
    const day = playMatchday(table, i + 1, gf, ga);
    days.push(day);
    table = day.table;
  });
  return days;
}

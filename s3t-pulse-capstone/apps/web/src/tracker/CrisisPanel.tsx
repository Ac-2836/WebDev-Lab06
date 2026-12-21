import type { Match } from '../api/schemas.ts';
import { computeLosingStreak, computeStanding, sortTable } from './standing.ts';
import styles from './Tracker.module.css';

export const MAN_DAN = 'Man Dan FC';

function ordinal(n: number) {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function changeText(change: number | null, since: number) {
  if (change === null) return null;
  if (change === 0) return `No change since matchday ${since}`;
  const direction = change > 0 ? 'Up' : 'Down';
  return `${direction} ${plural(Math.abs(change), 'place')} since matchday ${since}`;
}

/** Streak, standing and table from the matches (newest first). */
export function CrisisPanel({ matches }: { matches: Match[] }) {
  const [latest, previous] = matches;
  if (!latest) return null;
  const streak = computeLosingStreak(matches);
  const standing = computeStanding(latest.table, MAN_DAN, previous?.table);
  const sorted = sortTable(latest.table);

  return (
    <>
      <section aria-labelledby='streak-heading' className={styles.cards}>
        <h2 id='streak-heading'>Losing streak</h2>
        <p className={styles.big}>
          {streak.current === 0
            ? 'No current losing run'
            : streak.current === 1
              ? '1 consecutive loss'
              : `${streak.current} consecutive losses`}
        </p>
        <p>Longest run: {streak.longest}</p>
        <p>
          Last result: Man Dan FC {latest.goalsFor}-{latest.goalsAgainst} {latest.opponent} (
          {latest.home ? 'home' : 'away'}, matchday {latest.matchday})
        </p>
      </section>
      {standing && (
        <section aria-labelledby='standing-heading' className={styles.cards}>
          <h2 id='standing-heading'>Standing</h2>
          <p className={styles.big}>
            {ordinal(standing.position)} of {standing.total}
          </p>
          {previous && <p>{changeText(standing.change, previous.matchday)}</p>}
          <p>
            {standing.inRelegation
              ? `${plural(standing.gapToSafety, 'point')} from safety`
              : 'Outside the relegation places'}
          </p>
        </section>
      )}
      <div className={styles.scroll}>
        <table className={styles.table}>
          <caption>League table after matchday {latest.matchday}</caption>
          <thead>
            <tr>
              <th scope='col'>Pos</th>
              <th scope='col'>Team</th>
              <th scope='col'>P</th>
              <th scope='col'>W</th>
              <th scope='col'>D</th>
              <th scope='col'>L</th>
              <th scope='col'>GD</th>
              <th scope='col'>Pts</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r, i) => (
              <tr key={r.team} className={r.team === MAN_DAN ? styles.us : undefined}>
                <td>{i + 1}</td>
                <th scope='row'>
                  {r.team}
                  {i === sorted.length - 2 && <span className={styles.flag}>Second from bottom</span>}
                </th>
                <td>{r.played}</td>
                <td>{r.won}</td>
                <td>{r.drawn}</td>
                <td>{r.lost}</td>
                <td>{r.goalsFor - r.goalsAgainst}</td>
                <td>{r.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

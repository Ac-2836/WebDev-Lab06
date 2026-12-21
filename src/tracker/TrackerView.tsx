import { useEffect, useId, useState } from 'react';
import { fetchMatches } from '../api/matches.ts';
import { createPusherClient } from '../lib/pusher.ts';
import type { Match } from '../types/match.ts';
import { mergeMatchDelta } from './merge-match-delta.ts';
import { computeLosingStreak, computeStanding, sortTable, type Standing } from './standing.ts';
import styles from './Tracker.module.css';

const TEAM = 'Man Dan FC';
const CHANNEL = 'mandan';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success' };

const DATE_FORMAT = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeZone: 'Asia/Ho_Chi_Minh',
});

const resultOf = (m: Match) =>
  m.goalsFor < m.goalsAgainst ? 'Thua' : m.goalsFor === m.goalsAgainst ? 'Hòa' : 'Thắng';

function changeText(change: number | null) {
  if (change === null) return 'Chưa có vòng trước để so sánh';
  if (change === 0) return 'Giữ nguyên so với vòng trước';
  return change < 0
    ? `Tụt ${-change} bậc so với vòng trước`
    : `Lên ${change} bậc so với vòng trước`;
}

// Fetches the season once; after that only Pusher deltas change it.
// shortcut: a match recorded between the fetch and the subscription is
// missed until reload; subscribe before fetching if that ever matters.
export function TrackerView() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchMatches(controller.signal)
      .then((data) => {
        setMatches(data);
        setLoad({ status: 'success' });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setLoad({
          status: 'error',
          message: err instanceof Error ? err.message : 'Không tải được',
        });
      });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    const pusher = createPusherClient();
    const channel = pusher.subscribe(CHANNEL);
    channel.bind('recorded', (rawDoc: unknown) => {
      setMatches((prev) => mergeMatchDelta(prev, rawDoc));
    });
    return () => {
      channel.unbind_all();
      pusher.unsubscribe(CHANNEL);
      // Same 0 ms deferral as the feed (Lab 5 failure 01).
      setTimeout(() => pusher.disconnect(), 0);
    };
  }, []);

  return (
    <>
      <h1>Man Dan FC: chuỗi thua và cuộc đua trụ hạng</h1>
      <p className='notice'>
        Giải đấu hư cấu: Man Dan FC, các đội và mọi kết quả trên trang này
        đều do bài lab đặt ra.
      </p>
      {load.status === 'loading' && <p aria-busy='true'>Đang tải dữ liệu mùa giải...</p>}
      {load.status === 'error' && (
        <div role='alert'>
          <p>Không tải được dữ liệu: {load.message}</p>
          <button
            type='button'
            onClick={() => {
              setLoad({ status: 'loading' });
              setAttempt((n) => n + 1);
            }}
          >
            Thử lại
          </button>
        </div>
      )}
      {load.status === 'success' && <Season matches={matches} />}
    </>
  );
}

function Season({ matches }: { matches: Match[] }) {
  const ids = { streak: useId(), standing: useId(), table: useId(), fans: useId(), results: useId() };
  const byDate = matches.toSorted((a, b) => b.date.localeCompare(a.date));
  const [latest, previous] = byDate;
  if (!latest) return <p>Chưa có trận nào trong mùa giải.</p>;

  const streak = computeLosingStreak(matches);
  const standing = computeStanding(latest.table, TEAM, previous?.table);

  return (
    <div className={styles.grid}>
      <section className={styles.panel} aria-labelledby={ids.streak}>
        <h2 id={ids.streak}>Chuỗi thua</h2>
        <p className={styles.big}>
          Hiện tại: <strong>{streak.current}</strong> trận
        </p>
        <p>Dài nhất: {streak.longest} trận</p>
      </section>

      <section className={styles.panel} aria-labelledby={ids.standing}>
        <h2 id={ids.standing}>Vị trí</h2>
        {standing ? <StandingSummary standing={standing} /> : <p>Man Dan FC chưa có trong bảng.</p>}
        <p>
          Vòng {latest.matchday}: Man Dan FC {latest.goalsFor}-{latest.goalsAgainst}{' '}
          {latest.opponent} ({latest.home ? 'sân nhà' : 'sân khách'}, {resultOf(latest)})
        </p>
      </section>

      <section className={`${styles.panel} ${styles.wide}`} aria-labelledby={ids.table}>
        <h2 id={ids.table}>Bảng xếp hạng</h2>
        <LeagueTable match={latest} standing={standing} />
      </section>

      <section className={styles.panel} aria-labelledby={ids.fans}>
        <h2 id={ids.fans}>Cảm xúc của fan sau vòng {latest.matchday}</h2>
        {latest.reactions.length === 0 ? (
          <p>Chưa có cảm xúc nào.</p>
        ) : (
          <ul className={styles.reactions}>
            {latest.reactions.map((r) => (
              <li key={r._id}>
                <p>{r.text}</p>
                <p className={styles.author}>{r.author}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.panel} aria-labelledby={ids.results}>
        <h2 id={ids.results}>Kết quả gần đây</h2>
        <ol className={styles.results}>
          {byDate.slice(0, 5).map((m) => (
            <li key={m._id}>
              <span>
                Vòng {m.matchday} · <time dateTime={m.date}>{DATE_FORMAT.format(new Date(m.date))}</time>
              </span>
              <span>
                {m.opponent} {m.goalsFor}-{m.goalsAgainst}
              </span>
              <strong>{resultOf(m)}</strong>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function StandingSummary({ standing }: { standing: Standing }) {
  return (
    <>
      <p className={styles.big}>
        Hạng{' '}
        <strong>
          {standing.position}/{standing.total}
        </strong>
      </p>
      <p>{changeText(standing.change)}</p>
      {standing.inRelegation && <p>Cách nhóm an toàn: {standing.gapToSafety} điểm</p>}
    </>
  );
}

function LeagueTable({ match, standing }: { match: Match; standing: Standing | null }) {
  const rows = sortTable(match.table);
  const relegationFrom = rows.length - 1; // bottom two places

  return (
    <table className={styles.table}>
      <caption>Bảng xếp hạng sau vòng {match.matchday}</caption>
      <thead>
        <tr>
          <th scope='col'>Hạng</th>
          <th scope='col'>Đội</th>
          <th scope='col'>Trận</th>
          <th scope='col'>Hiệu số</th>
          <th scope='col'>Điểm</th>
          <th scope='col'>Ghi chú</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const position = i + 1;
          const isTeam = r.team === TEAM;
          const notes = [
            isTeam && standing?.secondFromBottom ? 'Áp chót' : '',
            position >= relegationFrom ? 'Xuống hạng' : '',
          ].filter(Boolean);
          const gd = r.goalsFor - r.goalsAgainst;
          return (
            <tr key={r.team} className={isTeam ? styles.us : undefined}>
              <td>{position}</td>
              <th scope='row'>{r.team}</th>
              <td>{r.played}</td>
              <td>{gd > 0 ? `+${gd}` : gd}</td>
              <td>{r.points}</td>
              <td>{notes.join(', ')}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

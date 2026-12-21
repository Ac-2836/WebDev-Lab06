import { watchInserts, type WatchOptions } from '../realtime/watch-inserts.ts';
import { Match } from './model.ts';
import type { Row } from './season.ts';

interface MatchDoc {
  _id: { toString(): string };
  matchday: number;
  date: Date;
  opponent: string;
  home: boolean;
  goalsFor: number;
  goalsAgainst: number;
  table: Row[];
  reactions: { _id: { toString(): string }; author: string; text: string }[];
}

// Same shape as the client MatchSchema: string ids, ISO date.
const toEvent = (doc: MatchDoc) => ({
  _id: doc._id.toString(),
  matchday: doc.matchday,
  date: doc.date.toISOString(),
  opponent: doc.opponent,
  home: doc.home,
  goalsFor: doc.goalsFor,
  goalsAgainst: doc.goalsAgainst,
  table: doc.table,
  reactions: doc.reactions.map((r) => ({
    _id: r._id.toString(),
    author: r.author,
    text: r.text,
  })),
});

// Every recorded match becomes one `mandan` / `recorded` delta.
export const watchMatches = (options: WatchOptions) =>
  watchInserts<MatchDoc>({ ...options, model: Match, channel: 'mandan', event: 'recorded', toEvent });

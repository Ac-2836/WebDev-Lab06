import type Pusher from 'pusher';
import type { Model, mongo } from 'mongoose';
import { Match, Reaction, Reel } from './models.ts';

export const PULSE_CHANNEL = 'pulse';

type Id = { toString(): string };

interface PetitionChange {
  documentKey: { _id: Id };
  updateDescription?: { updatedFields?: Record<string, unknown> };
}

/** `petition` delta for an update that set petitionCount; null otherwise. */
export function toPetitionEvent(change: PetitionChange) {
  const count = change.updateDescription?.updatedFields?.petitionCount;
  if (typeof count !== 'number') return null;
  return { reelId: change.documentKey._id.toString(), petitionCount: count };
}

interface ReactionDoc {
  _id: Id;
  authorUid: string;
  author: string;
  text: string;
  mediaUrl?: string;
  clientRequestId: string;
  createdAt: Date;
}

// Same shape as the REST answer: no author uid, string id, ISO date.
export const toReactionEvent = (doc: ReactionDoc) => ({
  _id: doc._id.toString(),
  author: doc.author,
  text: doc.text,
  ...(doc.mediaUrl ? { mediaUrl: doc.mediaUrl } : {}),
  clientRequestId: doc.clientRequestId,
  createdAt: doc.createdAt.toISOString(),
});

interface MatchDoc {
  _id: Id;
  matchday: number;
  date: Date;
  opponent: string;
  home: boolean;
  goalsFor: number;
  goalsAgainst: number;
  table: unknown[];
}

export const toMatchEvent = (doc: MatchDoc) => ({
  _id: doc._id.toString(),
  matchday: doc.matchday,
  date: doc.date.toISOString(),
  opponent: doc.opponent,
  home: doc.home,
  goalsFor: doc.goalsFor,
  goalsAgainst: doc.goalsAgainst,
  table: doc.table,
});

interface Watch {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- any schema
  model: Model<any>;
  operation: 'insert' | 'update';
  event: string;
  toEvent: (change: mongo.ChangeStreamDocument) => unknown;
}

const WATCHES: Watch[] = [
  {
    model: Reel,
    operation: 'update',
    event: 'petition',
    toEvent: (c) => toPetitionEvent(c as unknown as PetitionChange),
  },
  {
    model: Reaction,
    operation: 'insert',
    event: 'reaction',
    toEvent: (c) => toReactionEvent((c as unknown as { fullDocument: ReactionDoc }).fullDocument),
  },
  {
    model: Match,
    operation: 'insert',
    event: 'match',
    toEvent: (c) => toMatchEvent((c as unknown as { fullDocument: MatchDoc }).fullDocument),
  },
];

// Push, not poll: each change becomes one delta. A failed stream reopens
// after retryMs and resumes after the last event it saw.
export function watchPulse(pusher: Pick<Pusher, 'trigger'>, retryMs = 2000) {
  const closers = WATCHES.map(({ model, operation, event, toEvent }) => {
    let stream: mongo.ChangeStream | undefined;
    let resumeAfter: mongo.ResumeToken | undefined;
    let timer: NodeJS.Timeout | undefined;
    let closed = false;
    const open = () => {
      stream = model.watch([{ $match: { operationType: operation } }], resumeAfter ? { resumeAfter } : {});
      stream.on('change', async (change: mongo.ChangeStreamDocument) => {
        resumeAfter = change._id;
        const data = toEvent(change);
        if (data === null) return;
        try {
          await pusher.trigger(PULSE_CHANNEL, event, data);
        } catch (err) {
          console.error(`Pusher ${event} failed:`, (err as Error).message);
        }
      });
      stream.on('error', (err) => {
        console.error(`Change stream ${event} error, reopening:`, err.message);
        stream?.close().catch(() => {});
        if (!closed) timer = setTimeout(open, retryMs);
      });
    };
    open();
    return async () => {
      closed = true;
      clearTimeout(timer);
      await stream?.close();
    };
  });
  return () => Promise.all(closers.map((close) => close()));
}

import type Pusher from 'pusher';
import type { Model, mongo } from 'mongoose';

export interface WatchOptions {
  pusher: Pick<Pusher, 'trigger'>;
  retryMs?: number;
}

interface WatchInsertsOptions<Doc> extends WatchOptions {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- any schema
  model: Model<any>;
  channel: string;
  event: string;
  /** Maps the inserted document to the client schema's shape. */
  toEvent: (doc: Doc) => unknown;
}

// Push, not poll: every insert becomes one Pusher delta, so clients never
// refetch the whole list. On error the stream reopens after retryMs and
// resumes after the last event it saw. Returns a close function.
export function watchInserts<Doc>({
  model,
  channel,
  event,
  toEvent,
  pusher,
  retryMs = 2000,
}: WatchInsertsOptions<Doc>) {
  let stream: mongo.ChangeStream | undefined;
  let resumeAfter: mongo.ResumeToken | undefined;
  let timer: NodeJS.Timeout | undefined;
  let closed = false;

  const open = () => {
    stream = model.watch([{ $match: { operationType: 'insert' } }], {
      ...(resumeAfter ? { resumeAfter } : {}),
    });
    stream.on('change', async (change) => {
      resumeAfter = change._id;
      if (change.operationType !== 'insert') return;
      try {
        await pusher.trigger(channel, event, toEvent(change.fullDocument as Doc));
      } catch (err) {
        console.error(`Pusher trigger ${channel}/${event} failed:`, (err as Error).message);
      }
    });
    stream.on('error', (err) => {
      console.error(`Change stream ${channel} error, reopening:`, err.message);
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
}

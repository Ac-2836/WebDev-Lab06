import type Pusher from 'pusher';
import type { mongo } from 'mongoose';
import { Post } from './model.ts';

interface PostDoc {
  _id: { toString(): string };
  authorUid: string;
  username: string;
  caption: string;
  mediaUrl: string;
  createdAt: Date;
}

// Same shape as the client PostSchema: string _id, ISO createdAt.
const toEvent = (doc: PostDoc) => ({
  _id: doc._id.toString(),
  authorUid: doc.authorUid,
  username: doc.username,
  caption: doc.caption,
  mediaUrl: doc.mediaUrl,
  createdAt: doc.createdAt.toISOString(),
});

interface WatchOptions {
  pusher: Pick<Pusher, 'trigger'>;
  retryMs?: number;
}

// Push, not poll: every insert into posts becomes one `posts` / `inserted`
// delta, so clients never refetch the whole feed. On error the stream
// reopens after retryMs and resumes after the last event it saw.
// Returns a close function.
export function watchPosts({ pusher, retryMs = 2000 }: WatchOptions) {
  let stream: mongo.ChangeStream | undefined;
  let resumeAfter: mongo.ResumeToken | undefined;
  let timer: NodeJS.Timeout | undefined;
  let closed = false;

  const open = () => {
    stream = Post.watch([{ $match: { operationType: 'insert' } }], {
      ...(resumeAfter ? { resumeAfter } : {}),
    });
    stream.on('change', async (change) => {
      resumeAfter = change._id;
      if (change.operationType !== 'insert') return;
      try {
        await pusher.trigger(
          'posts',
          'inserted',
          toEvent(change.fullDocument as PostDoc)
        );
      } catch (err) {
        console.error('Pusher trigger failed:', (err as Error).message);
      }
    });
    stream.on('error', (err) => {
      console.error('Change stream error, reopening:', err.message);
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

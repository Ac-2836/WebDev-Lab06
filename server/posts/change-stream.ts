import { watchInserts, type WatchOptions } from '../realtime/watch-inserts.ts';
import { Post } from './model.ts';

interface PostDoc {
  _id: { toString(): string };
  authorUid: string;
  username: string;
  caption: string;
  mediaUrl: string;
  createdAt: Date;
  clientRequestId?: string;
}

// Same shape as the client PostSchema: string _id, ISO createdAt, and the
// clientRequestId the open feeds dedupe pending cards on (A1).
export const toPostEvent = (doc: PostDoc) => ({
  _id: doc._id.toString(),
  authorUid: doc.authorUid,
  username: doc.username,
  caption: doc.caption,
  mediaUrl: doc.mediaUrl,
  createdAt: doc.createdAt.toISOString(),
  ...(doc.clientRequestId && { clientRequestId: doc.clientRequestId }),
});

// Every insert into posts becomes one `posts` / `inserted` delta, and every
// delete (a moderator removal, A2) one `posts` / `removed` delta.
export const watchPosts = (options: WatchOptions) =>
  watchInserts<PostDoc>({
    ...options,
    model: Post,
    channel: 'posts',
    event: 'inserted',
    toEvent: toPostEvent,
    removedEvent: 'removed',
  });

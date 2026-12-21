import { watchInserts, type WatchOptions } from '../realtime/watch-inserts.ts';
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

// Every insert into posts becomes one `posts` / `inserted` delta.
export const watchPosts = (options: WatchOptions) =>
  watchInserts<PostDoc>({ ...options, model: Post, channel: 'posts', event: 'inserted', toEvent });

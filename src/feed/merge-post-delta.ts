import { z } from 'zod';
import { PostSchema, type Post } from '../types/post.ts';

/**
 * Merges one real-time payload into the feed. Invalid payloads and
 * already-known `_id`s return `prev` itself, so React can skip the render.
 */
export function mergePostDelta(prev: Post[], raw: unknown): Post[] {
  const parsed = PostSchema.safeParse(raw);
  if (!parsed.success) return prev;
  const doc = parsed.data;
  return prev.some((p) => p._id === doc._id) ? prev : [doc, ...prev];
}

const RemovedSchema = z.object({ _id: z.string() });

/** Drops the post a `posts/removed` delta names; anything else is ignored. */
export function dropRemovedPost(prev: Post[], raw: unknown): Post[] {
  const parsed = RemovedSchema.safeParse(raw);
  if (!parsed.success || !prev.some((p) => p._id === parsed.data._id)) return prev;
  return prev.filter((p) => p._id !== parsed.data._id);
}

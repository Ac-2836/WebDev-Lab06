// @vitest-environment node
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { PostSchema } from '../../src/types/post.ts';
import { toPostEvent } from './change-stream.ts';

// The `posts` / `inserted` delta must carry what the client dedupes on
// (A1, slide 36): a delta that lands before the 201 hides the pending card
// only if it has the same clientRequestId.
const doc = {
  _id: new Types.ObjectId('665f00000000000000000011'),
  authorUid: 'u1',
  username: 'Khai Hung',
  caption: 'Khung hình (hư cấu).',
  mediaUrl: 'http://cdn.test/lab6-evidence/evidence/u1/1-a.webp',
  createdAt: new Date('2026-12-22T09:00:00.000Z'),
};

describe('posts change stream delta', () => {
  it('carries the clientRequestId of a published post', () => {
    const clientRequestId = '0b9f6a3e-8f1c-4c2a-9d4e-2f7b1a6c5d10';
    const event = PostSchema.parse(toPostEvent({ ...doc, clientRequestId }));

    expect(event).toEqual({
      _id: '665f00000000000000000011',
      authorUid: 'u1',
      username: 'Khai Hung',
      caption: 'Khung hình (hư cấu).',
      mediaUrl: doc.mediaUrl,
      createdAt: '2026-12-22T09:00:00.000Z',
      clientRequestId,
    });
  });

  it('leaves it out for a seeded post that has none', () => {
    expect(toPostEvent(doc)).not.toHaveProperty('clientRequestId');
    expect(PostSchema.safeParse(toPostEvent(doc)).success).toBe(true);
  });
});

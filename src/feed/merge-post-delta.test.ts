import { describe, expect, it } from 'vitest';
import { PostSchema, type Post } from '../types/post.ts';
import { mergePostDelta } from './merge-post-delta.ts';

const VALID: Post = {
  _id: '665f00000000000000000001',
  authorUid: 'uid-himass',
  username: 'Himass',
  caption: 'Handcam POV, round 14',
  mediaUrl: 'http://localhost:9000/lab6-evidence/evidence/a.webp',
  createdAt: '2026-09-23T10:15:00.000Z',
};

const OLDER: Post = {
  ...VALID,
  _id: '665f00000000000000000000',
  createdAt: '2026-09-23T09:00:00.000Z',
};

describe('PostSchema', () => {
  it('accepts a valid post', () => {
    expect(PostSchema.safeParse(VALID).success).toBe(true);
  });

  it('rejects a media URL that is not a URL', () => {
    const raw = { ...VALID, mediaUrl: 'not a url' };
    expect(PostSchema.safeParse(raw).success).toBe(false);
  });

  it('rejects a createdAt that is not an ISO datetime', () => {
    const raw = { ...VALID, createdAt: '23/09/2026' };
    expect(PostSchema.safeParse(raw).success).toBe(false);
  });

  it('rejects a payload with a missing field', () => {
    const raw: Partial<Post> = { ...VALID };
    delete raw.caption;
    expect(PostSchema.safeParse(raw).success).toBe(false);
  });
});

describe('mergePostDelta', () => {
  it('prepends a new post', () => {
    const prev = [OLDER];
    const next = mergePostDelta(prev, VALID);
    expect(next.map((p) => p._id)).toEqual([VALID._id, OLDER._id]);
    expect(prev).toEqual([OLDER]);
  });

  it('returns the same array for a duplicate _id', () => {
    const prev = [VALID, OLDER];
    expect(mergePostDelta(prev, { ...VALID })).toBe(prev);
  });

  it('returns the same array for an invalid payload', () => {
    const prev = [OLDER];
    expect(mergePostDelta(prev, { _id: 'x' })).toBe(prev);
    expect(mergePostDelta(prev, null)).toBe(prev);
  });
});

// @vitest-environment node
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PostSchema } from '../../src/types/post.ts';
import { createApp } from '../app.ts';
import { connectMongo } from '../db-connect.ts';
import { Post } from './model.ts';
import { createPostsRouter } from './routes.ts';

// Contract (slide 25, project-rules section 6):
//   GET  /api/v2/posts  200 newest 20 posts, each matching the client
//        PostSchema (string _id, ISO createdAt).
//   POST /api/v2/posts  Authorization: Bearer <Firebase ID token>;
//        body { caption: 1-500 chars after trim, mediaUrl under
//        CDN_BASE_URL/ }; 401 missing / invalid token (nothing written);
//        400 invalid body; 201 with authorUid / username from the token
//        only (extra body fields dropped).
//   A4 (slide 39, project-rules section 11): the image went straight to the
//   bucket, so before writing the post the server reads only the first 12
//   bytes of the object and sniffs them:
//        403 mediaUrl outside evidence/<token uid>/ (object never read)
//        422 'Uploaded file not found' when the object is missing
//        422 'Uploaded file is not a JPEG, PNG or WebP image' when the bytes
//            are no image or do not match the stored content type; the
//            object is deleted
//        nothing is written in any of these cases.
//   A1 (slide 36): body.clientRequestId is required (UUID); 400 otherwise.
//        The same author repeating an id gets 200 with the post already
//        saved (no media read, nothing written), also when the repeats race;
//        the id is scoped per author.
const CDN = 'http://cdn.test/lab6-evidence';

const PNG_HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d];
const WEBP_HEAD = [...'RIFF'].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 0], [...'WEBP'].map((c) => c.charCodeAt(0)));
const HTML_HEAD = [...'<!doctype ht'].map((c) => c.charCodeAt(0));

// In-memory bucket: key -> stored content type and first bytes.
const bucket = new Map<string, { contentType: string; bytes: number[] }>();
const reads: { key: string; bytes: number }[] = [];
const removed: string[] = [];
const media = {
  async readHead(key: string, bytes: number) {
    reads.push({ key, bytes });
    const object = bucket.get(key);
    return object
      ? { head: Uint8Array.from(object.bytes.slice(0, bytes)), contentType: object.contentType }
      : null;
  },
  async remove(key: string) {
    removed.push(key);
    bucket.delete(key);
  },
};

const verifyToken = async (token: string) => {
  if (token === 'good-token') return { uid: 'u1', name: 'Khai Hung', email: 'kh@s3t.test' };
  if (token === 'other-token') return { uid: 'u2', name: 'Fan S3T', email: 'fan@s3t.test' };
  throw new Error('invalid');
};

let server: Server;
let base: string;

beforeAll(async () => {
  await connectMongo(process.env.MONGODB_URI, { dbName: 'lab6_test_posts' });
  await Post.init();
  const app = createApp({
    clientOrigin: 'http://localhost:5175',
    routers: [createPostsRouter({ verifyToken, cdnBaseUrl: CDN, media })],
  });
  server = app.listen(0);
  await once(server, 'listening');
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.close();
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

beforeEach(async () => {
  await Post.deleteMany({});
  bucket.clear();
  bucket.set('evidence/u1/1-a.webp', { contentType: 'image/webp', bytes: WEBP_HEAD });
  reads.length = 0;
  removed.length = 0;
});

const create = (body: unknown, token?: string) =>
  fetch(`${base}/api/v2/posts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });

const VALID = {
  caption: 'Handcam POV vòng 14',
  mediaUrl: `${CDN}/evidence/u1/1-a.webp`,
  clientRequestId: '0b9f6a3e-8f1c-4c2a-9d4e-2f7b1a6c5d10',
};

describe('posts api', () => {
  it('rejects a missing or forged token and writes nothing', async () => {
    expect((await create(VALID)).status).toBe(401);
    expect((await create(VALID, 'forged')).status).toBe(401);
    expect(await Post.countDocuments()).toBe(0);
  });

  it.each([
    ['a blank caption', { ...VALID, caption: '   ' }],
    ['a caption over 500 characters', { ...VALID, caption: 'x'.repeat(501) }],
    ['a media URL on another host', { ...VALID, mediaUrl: 'https://evil.test/a.png' }],
    [
      'a media URL that only shares the CDN prefix',
      { ...VALID, mediaUrl: `${CDN}-evil/a.png` },
    ],
    ['a missing media URL', { caption: 'no media', clientRequestId: VALID.clientRequestId }],
    ['a missing client request id', { caption: VALID.caption, mediaUrl: VALID.mediaUrl }],
    ['a client request id that is no UUID', { ...VALID, clientRequestId: 'retry-1' }],
  ])('answers 400 for %s and writes nothing', async (_label, body) => {
    expect((await create(body, 'good-token')).status).toBe(400);
    expect(await Post.countDocuments()).toBe(0);
  });

  it('creates a post with the author taken from the token', async () => {
    const res = await create(
      {
        ...VALID,
        caption: '  Handcam POV vòng 14  ',
        authorUid: 'someone-else',
        username: 'Impostor',
      },
      'good-token'
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(PostSchema.parse(body)).toMatchObject({
      authorUid: 'u1',
      username: 'Khai Hung',
      caption: 'Handcam POV vòng 14',
      mediaUrl: VALID.mediaUrl,
      clientRequestId: VALID.clientRequestId,
    });
    expect(await Post.countDocuments()).toBe(1);
  });

  it('answers a repeated request with the saved post and writes nothing', async () => {
    const first = await create(VALID, 'good-token');
    expect(first.status).toBe(201);
    const saved = await first.json();
    const again = await create({ ...VALID, caption: 'retried' }, 'good-token');
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(saved);
    expect(reads).toHaveLength(1);
    expect(await Post.countDocuments()).toBe(1);
  });

  it('saves one post when the same request races five times', async () => {
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => create(VALID, 'good-token'))
    );
    expect(responses.map((r) => r.status).sort()).toEqual([200, 200, 200, 200, 201]);
    const ids = new Set(
      await Promise.all(responses.map(async (r) => ((await r.json()) as { _id: string })._id))
    );
    expect(ids.size).toBe(1);
    expect(await Post.countDocuments()).toBe(1);
  });

  it('scopes the request id to its author', async () => {
    bucket.set('evidence/u2/1-b.webp', { contentType: 'image/webp', bytes: WEBP_HEAD });
    expect((await create(VALID, 'good-token')).status).toBe(201);
    const other = await create(
      { ...VALID, mediaUrl: `${CDN}/evidence/u2/1-b.webp` },
      'other-token'
    );
    expect(other.status).toBe(201);
    expect(await other.json()).toMatchObject({ authorUid: 'u2' });
    expect(await Post.countDocuments()).toBe(2);
  });

  it('reads only the first 12 bytes of the uploaded object', async () => {
    expect((await create(VALID, 'good-token')).status).toBe(201);
    expect(reads).toEqual([{ key: 'evidence/u1/1-a.webp', bytes: 12 }]);
    expect(removed).toEqual([]);
  });

  it('answers 403 for an object outside the poster\'s own folder', async () => {
    bucket.set('evidence/u2/1-b.png', { contentType: 'image/png', bytes: PNG_HEAD });
    const res = await create(
      { ...VALID, mediaUrl: `${CDN}/evidence/u2/1-b.png` },
      'good-token'
    );
    expect(res.status).toBe(403);
    expect(reads).toEqual([]);
    expect(await Post.countDocuments()).toBe(0);
  });

  it('answers 422 when the object was never uploaded', async () => {
    const res = await create(
      { ...VALID, mediaUrl: `${CDN}/evidence/u1/2-missing.png` },
      'good-token'
    );
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: 'Uploaded file not found' });
    expect(await Post.countDocuments()).toBe(0);
  });

  it.each([
    ['HTML signed as a PNG', 'image/png', HTML_HEAD],
    ['a PNG stored as a JPEG', 'image/jpeg', PNG_HEAD],
    ['an empty object', 'image/webp', []],
  ])('deletes %s and answers 422', async (_label, contentType, bytes) => {
    bucket.set('evidence/u1/3-x.png', { contentType, bytes });
    const res = await create(
      { ...VALID, mediaUrl: `${CDN}/evidence/u1/3-x.png` },
      'good-token'
    );
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({
      error: 'Uploaded file is not a JPEG, PNG or WebP image',
    });
    expect(removed).toEqual(['evidence/u1/3-x.png']);
    expect(await Post.countDocuments()).toBe(0);
  });

  it('lists the newest 20 posts first', async () => {
    const start = Date.parse('2026-09-23T00:00:00.000Z');
    await Post.insertMany(
      Array.from({ length: 25 }, (_, i) => ({
        authorUid: 'u1',
        username: 'Khai Hung',
        caption: `post ${i}`,
        mediaUrl: `${CDN}/evidence/u1/${i}.webp`,
        createdAt: new Date(start + i * 60_000),
      }))
    );
    const res = await fetch(`${base}/api/v2/posts`);
    expect(res.status).toBe(200);
    const posts = PostSchema.array().parse(await res.json());
    expect(posts).toHaveLength(20);
    expect(posts[0]?.caption).toBe('post 24');
    expect(posts[19]?.caption).toBe('post 5');
  });

  it('declares the createdAt descending index', () => {
    const keys = Post.schema.indexes().map(([fields]) => fields);
    expect(keys).toContainEqual({ createdAt: -1 });
  });
});

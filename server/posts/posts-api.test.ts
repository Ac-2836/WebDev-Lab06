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
const CDN = 'http://cdn.test/lab6-evidence';

const verifyToken = async (token: string) => {
  if (token !== 'good-token') throw new Error('invalid');
  return { uid: 'u1', name: 'Khai Hung', email: 'kh@s3t.test' };
};

let server: Server;
let base: string;

beforeAll(async () => {
  await connectMongo(process.env.MONGODB_URI, { dbName: 'lab6_test_posts' });
  await Post.init();
  const app = createApp({
    clientOrigin: 'http://localhost:5175',
    routers: [createPostsRouter({ verifyToken, cdnBaseUrl: CDN })],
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
    ['a missing media URL', { caption: 'no media' }],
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
    });
    expect(await Post.countDocuments()).toBe(1);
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

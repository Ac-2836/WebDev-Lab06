import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createPulseApp } from './app.ts';
import { Match, Reaction, Reel, Signature } from './models.ts';
import { seedMatches, seedReels } from './seed.ts';
import { createStorage } from './storage.ts';

// Contract: docs/project-rules.md section 12 (capstone).
//   GET  /api/reels                  newest first
//   GET  /api/reels/:id              400 malformed id, 404 unknown
//   POST /api/reels/:id/petition     Bearer; 401; 201 SIGNED / 200 ALREADY,
//                                    count moves by $inc only
//   GET  /api/reactions              latest 30, newest first
//   POST /api/reactions              Bearer; text 1-280, clientRequestId
//                                    UUID (repeat 200), mediaUrl under the
//                                    author's reactions/<uid>/ prefix (403),
//                                    first bytes JPEG / PNG / WebP (422)
//   POST /api/media/sign             Bearer; presigned PUT, 120 s
//   GET  /api/matches                newest first
const MEDIA = 'http://media.test/pulse';
const PNG_HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d];
const HTML_HEAD = [...'<!doctype ht'].map((c) => c.charCodeAt(0));
const UUID = '0b9f6a3e-8f1c-4c2a-9d4e-2f7b1a6c5d10';

const users: Record<string, { uid: string; name: string }> = {
  'token-a': { uid: 'ua', name: 'Fan A' },
  'token-b': { uid: 'ub', name: 'Fan B' },
};
const verifyToken = async (token: string) => {
  const user = users[token] ?? (token.startsWith('fan-') ? { uid: token, name: token } : null);
  if (!user) throw new Error('invalid token');
  return user;
};

// Offline presigner (fake keys) plus an in-memory bucket for the sniffing.
const bucket = new Map<string, { contentType: string; bytes: number[] }>();
const removed: string[] = [];
const storage = {
  ...createStorage({
    endpoint: 'http://s3.test',
    region: 'us-east-1',
    bucket: 'pulse',
    accessKeyId: 'test-key',
    secretAccessKey: 'test-secret',
    forcePathStyle: true,
    publicBaseUrl: MEDIA,
  }),
  async readHead(key: string, bytes: number) {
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

let server: Server;
let base: string;

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI ?? '', { dbName: 's3tpulse_test' });
  await Promise.all([Reel.init(), Signature.init(), Reaction.init(), Match.init()]);
  const app = createPulseApp({
    clientOrigin: 'http://localhost:5176',
    verifyToken,
    storage,
    mediaBaseUrl: MEDIA,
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
  await Promise.all([
    Reel.deleteMany({}),
    Signature.deleteMany({}),
    Reaction.deleteMany({}),
    Match.deleteMany({}),
  ]);
  bucket.clear();
  removed.length = 0;
  await seedReels();
  await seedMatches();
});

const json = (path: string, init: RequestInit = {}, token?: string) =>
  fetch(`${base}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  });

const firstReel = async () => {
  const reels = (await (await json('/api/reels')).json()) as { _id: string; petitionCount: number }[];
  const reel = reels[0];
  if (!reel) throw new Error('no seeded reel');
  return reel;
};

const sign = (id: string, token?: string) =>
  json(`/api/reels/${id}/petition`, { method: 'POST' }, token);

describe('reels and dossiers', () => {
  it('lists the seeded reels newest first with telemetry and counts', async () => {
    const res = await json('/api/reels');
    const reels = (await res.json()) as Record<string, unknown>[];

    expect(res.status).toBe(200);
    expect(reels.length).toBeGreaterThanOrEqual(4);
    const dates = reels.map((r) => String(r.createdAt));
    expect(dates).toEqual(dates.toSorted().reverse());
    expect(reels[0]).toMatchObject({
      _id: expect.stringMatching(/^[0-9a-f]{24}$/),
      title: expect.any(String),
      player: expect.stringMatching(/^(himass|tanvuu)$/),
      zone: expect.any(String),
      videoUrl: expect.stringMatching(/^\/reels\/.+\.webm$/),
      fps: expect.any(Number),
      verticalRecoilDeg: expect.any(Number),
      syncOffsetMs: expect.any(Number),
      petitionCount: 0,
    });
  });

  it('serves one dossier, 400 for a malformed id and 404 for an unknown one', async () => {
    const reel = await firstReel();

    const ok = await json(`/api/reels/${reel._id}`);
    const dossier = (await ok.json()) as { evidence: unknown[] };
    expect(ok.status).toBe(200);
    expect(dossier.evidence.length).toBeGreaterThan(0);
    expect(dossier.evidence[0]).toMatchObject({
      label: expect.any(String),
      detail: expect.any(String),
      source: expect.any(String),
    });

    expect((await json('/api/reels/not-an-id')).status).toBe(400);
    expect((await json('/api/reels/0123456789abcdef01234567')).status).toBe(404);
  });
});

describe('petition', () => {
  it('needs a valid token and writes nothing without one', async () => {
    const reel = await firstReel();

    expect((await sign(reel._id)).status).toBe(401);
    expect((await sign(reel._id, 'forged')).status).toBe(401);

    expect(await Signature.countDocuments()).toBe(0);
    expect((await Reel.findById(reel._id).lean())?.petitionCount).toBe(0);
  });

  it('counts the first signature and answers ALREADY for a repeat', async () => {
    const reel = await firstReel();

    const first = await sign(reel._id, 'token-a');
    expect(first.status).toBe(201);
    expect(await first.json()).toEqual({ status: 'SIGNED', petitionCount: 1 });

    const again = await sign(reel._id, 'token-a');
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ status: 'ALREADY', petitionCount: 1 });

    const other = await sign(reel._id, 'token-b');
    expect(await other.json()).toEqual({ status: 'SIGNED', petitionCount: 2 });
  });

  it('counts a racing repeat once', async () => {
    const reel = await firstReel();

    const statuses = await Promise.all(
      Array.from({ length: 6 }, () => sign(reel._id, 'token-a').then((r) => r.status))
    );

    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 200)).toHaveLength(5);
    expect((await Reel.findById(reel._id).lean())?.petitionCount).toBe(1);
  });

  it('loses no signature when many users sign at once', async () => {
    const reel = await firstReel();

    await Promise.all(Array.from({ length: 20 }, (_, i) => sign(reel._id, `fan-${i}`)));

    expect((await Reel.findById(reel._id).lean())?.petitionCount).toBe(20);
    expect(await Signature.countDocuments({ reelId: reel._id })).toBe(20);
  });

  it('answers 404 for an unknown reel and records nothing', async () => {
    const res = await sign('0123456789abcdef01234567', 'token-a');

    expect(res.status).toBe(404);
    expect(await Signature.countDocuments()).toBe(0);
  });
});

describe('fan reactions', () => {
  const post = (body: unknown, token = 'token-a') =>
    json('/api/reactions', { method: 'POST', body: JSON.stringify(body) }, token);

  it('needs a token', async () => {
    const res = await json('/api/reactions', {
      method: 'POST',
      body: JSON.stringify({ text: 'Lại thua', clientRequestId: UUID }),
    });

    expect(res.status).toBe(401);
    expect(await Reaction.countDocuments()).toBe(0);
  });

  it.each([
    [{ text: '   ', clientRequestId: UUID }],
    [{ text: 'x'.repeat(281), clientRequestId: UUID }],
    [{ text: 'Lại thua' }],
    [{ text: 'Lại thua', clientRequestId: 'not-a-uuid' }],
  ])('rejects %j with 400', async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(await Reaction.countDocuments()).toBe(0);
  });

  it('saves a reaction with the author from the token and lists it first', async () => {
    const res = await post({ text: '  Chuỗi thua thứ 4.  ', clientRequestId: UUID, author: 'spoof' });
    const saved = (await res.json()) as Record<string, unknown>;

    expect(res.status).toBe(201);
    expect(saved).toMatchObject({ text: 'Chuỗi thua thứ 4.', author: 'Fan A', clientRequestId: UUID });

    const list = (await (await json('/api/reactions')).json()) as { _id: string }[];
    expect(list[0]?._id).toBe(saved._id);
  });

  it('answers a repeated clientRequestId with the saved reaction, also when racing', async () => {
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        post({ text: 'Một lần thôi', clientRequestId: UUID }).then(async (r) => ({
          status: r.status,
          body: (await r.json()) as { _id: string },
        }))
      )
    );

    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(new Set(results.map((r) => r.body._id)).size).toBe(1);
    expect(await Reaction.countDocuments()).toBe(1);

    // The id is scoped per author.
    expect((await post({ text: 'Của B', clientRequestId: UUID }, 'token-b')).status).toBe(201);
  });

  it('keeps at most 30 in the list', async () => {
    await Reaction.insertMany(
      Array.from({ length: 35 }, (_, i) => ({
        authorUid: 'seed',
        author: 'CĐV',
        text: `#${i}`,
        clientRequestId: crypto.randomUUID(),
      }))
    );

    expect(((await (await json('/api/reactions')).json()) as unknown[]).length).toBe(30);
  });

  it('refuses media outside the author prefix with 403, without reading it', async () => {
    bucket.set('reactions/ub/x.png', { contentType: 'image/png', bytes: PNG_HEAD });

    const res = await post({ text: 'Ảnh', clientRequestId: UUID, mediaUrl: `${MEDIA}/reactions/ub/x.png` });

    expect(res.status).toBe(403);
    expect(await Reaction.countDocuments()).toBe(0);
  });

  it('answers 422 for missing media and deletes a non-image upload', async () => {
    const missing = await post({ text: 'Ảnh', clientRequestId: UUID, mediaUrl: `${MEDIA}/reactions/ua/none.png` });
    expect(missing.status).toBe(422);

    bucket.set('reactions/ua/fake.png', { contentType: 'image/png', bytes: HTML_HEAD });
    const fake = await post({
      text: 'Ảnh',
      clientRequestId: crypto.randomUUID(),
      mediaUrl: `${MEDIA}/reactions/ua/fake.png`,
    });
    expect(fake.status).toBe(422);
    expect(removed).toEqual(['reactions/ua/fake.png']);
    expect(await Reaction.countDocuments()).toBe(0);
  });

  it('saves a reaction with a real image', async () => {
    bucket.set('reactions/ua/ok.png', { contentType: 'image/png', bytes: PNG_HEAD });

    const res = await post({ text: 'Ảnh khán đài', clientRequestId: UUID, mediaUrl: `${MEDIA}/reactions/ua/ok.png` });

    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ mediaUrl: `${MEDIA}/reactions/ua/ok.png` });
  });
});

describe('media sign', () => {
  const signMedia = (body: unknown, token?: string) =>
    json('/api/media/sign', { method: 'POST', body: JSON.stringify(body) }, token);

  it('needs a token and a small JPEG, PNG or WebP', async () => {
    expect((await signMedia({ contentType: 'image/png', size: 10 })).status).toBe(401);
    expect((await signMedia({ contentType: 'image/gif', size: 10 }, 'token-a')).status).toBe(400);
    expect((await signMedia({ contentType: 'image/png', size: 0 }, 'token-a')).status).toBe(400);
    expect((await signMedia({ contentType: 'image/png', size: 5 * 1024 * 1024 + 1 }, 'token-a')).status).toBe(400);
  });

  it('presigns a PUT under the author prefix for 120 s', async () => {
    const res = await signMedia({ contentType: 'image/webp', size: 2048 }, 'token-a');
    const body = (await res.json()) as { uploadUrl: string; publicUrl: string; expiresIn: number };
    const url = new URL(body.uploadUrl);

    expect(res.status).toBe(200);
    expect(url.pathname).toMatch(/^\/pulse\/reactions\/ua\/[0-9a-f-]{36}\.webp$/);
    expect(url.searchParams.get('X-Amz-Expires')).toBe('120');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain('content-type');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain('content-length');
    expect(body.publicUrl).toBe(`${MEDIA}${url.pathname.replace('/pulse', '')}`);
    expect(body.expiresIn).toBe(120);
  });
});

describe('matches', () => {
  it('lists the fictional season newest first with the table', async () => {
    const res = await json('/api/matches');
    const matches = (await res.json()) as { matchday: number; table: unknown[] }[];

    expect(res.status).toBe(200);
    expect(matches.map((m) => m.matchday)).toEqual([8, 7, 6, 5, 4, 3, 2, 1]);
    expect(matches[0]?.table).toHaveLength(8);
  });
});

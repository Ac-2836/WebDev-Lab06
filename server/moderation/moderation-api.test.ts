// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.ts';
import { connectMongo } from '../db-connect.ts';
import { Post } from '../posts/model.ts';
import { createPrisma } from '../postgres.ts';
import { createRbac } from '../rbac/rbac.ts';
import { createAuditLog } from './audit.ts';
import { createModerationRouter } from './routes.ts';

// Contract (A2, project-rules section 11):
//   GET    /api/v2/me                     401 without a token; 200
//          { uid, roles } and the user is created as a member on first sight
//   DELETE /api/v2/posts/:id { reason }   401 no token, 403 without the
//          moderator or admin role, 400 bad id or reason (1-300 chars after
//          trim), 404 no such post; 200 { removed: id } with the post gone
//          from MongoDB and one audit row in PostgreSQL. A failed MongoDB
//          delete leaves no row; a failed audit write deletes nothing.
//   GET    /api/v2/moderation/audit?targetId=   moderators only; 400
//          without targetId; entries newest first.
// MongoDB and PostgreSQL are real; the users are fresh on every run.
const run = randomUUID();
const MOD = { uid: `mod-${run}`, email: `mod-${run}@lab6.test`, name: 'Moderator S3T' };
const MOD2 = { uid: `mod2-${run}`, email: `mod2-${run}@lab6.test`, name: 'Moderator Two' };
const MEMBER = { uid: `member-${run}`, email: `member-${run}@lab6.test`, name: 'Fan S3T' };
const tokens: Record<string, typeof MOD> = { mod: MOD, mod2: MOD2, member: MEMBER };
const verifyToken = async (token: string) => {
  const user = tokens[token];
  if (!user) throw new Error('invalid');
  return user;
};

const prisma = createPrisma();
const rbac = createRbac(prisma);
const audit = createAuditLog(prisma);
const down = createPrisma('postgresql://lab6:wrong@127.0.0.1:1/lab6');

const servers: Server[] = [];
async function listen(router: ReturnType<typeof createModerationRouter>) {
  const server = createApp({ clientOrigin: 'http://localhost:5175', routers: [router] }).listen(0);
  servers.push(server);
  await once(server, 'listening');
  return `http://localhost:${(server.address() as AddressInfo).port}`;
}

let base: string;
let postId: string;

beforeAll(async () => {
  await connectMongo(process.env.MONGODB_URI, { dbName: 'lab6_test_moderation' });
  for (const user of [MOD, MOD2]) {
    await rbac.ensureUser(user.uid, user.email);
    await rbac.grantRole(user.email, 'moderator');
  }
  base = await listen(createModerationRouter({ verifyToken, rbac, audit }));
});

afterAll(async () => {
  servers.forEach((server) => server.close());
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  await Promise.all([prisma.$disconnect(), down.$disconnect()]);
});

beforeEach(async () => {
  await Post.deleteMany({});
  const post = await Post.create({
    authorUid: 'u1',
    username: 'Khai Hung',
    caption: 'Ảnh không liên quan (hư cấu).',
    mediaUrl: 'http://cdn.test/lab6-evidence/evidence/u1/1-a.webp',
  });
  postId = post._id.toString();
});

afterEach(() => {
  vi.restoreAllMocks();
});

const remove = (id: string, token?: string, body: unknown = { reason: 'Không liên quan trận đấu.' }, at = base) =>
  fetch(`${at}/api/v2/posts/${id}`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });

const get = (path: string, token?: string) =>
  fetch(`${base}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });

const stillThere = async () => (await Post.countDocuments({ _id: postId })) === 1;

describe('DELETE /api/v2/posts/:id', () => {
  it('needs a token', async () => {
    expect((await remove(postId)).status).toBe(401);
    expect(await stillThere()).toBe(true);
  });

  it('refuses a member', async () => {
    const res = await remove(postId, 'member');

    expect(res.status).toBe(403);
    expect(await stillThere()).toBe(true);
    expect(await audit.forTarget(postId)).toEqual([]);
  });

  it.each([
    ['no reason', {}],
    ['a blank reason', { reason: '   ' }],
    ['a reason over 300 characters', { reason: 'x'.repeat(301) }],
  ])('refuses %s', async (_label, body) => {
    expect((await remove(postId, 'mod', body)).status).toBe(400);
    expect(await stillThere()).toBe(true);
  });

  it('answers 400 for a malformed id and 404 for a post that does not exist', async () => {
    expect((await remove('not-an-id', 'mod')).status).toBe(400);
    expect((await remove('665f000000000000000000ff', 'mod')).status).toBe(404);
    expect(await audit.forTarget('665f000000000000000000ff')).toEqual([]);
  });

  it('removes the post and logs who, why and what', async () => {
    const res = await remove(postId, 'mod', { reason: '  Ảnh không liên quan.  ' });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ removed: postId });
    expect(await stillThere()).toBe(false);
    const entries = await audit.forTarget(postId);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      action: 'remove_post',
      targetId: postId,
      actorUid: MOD.uid,
      reason: 'Ảnh không liên quan.',
      snapshot: {
        authorUid: 'u1',
        username: 'Khai Hung',
        caption: 'Ảnh không liên quan (hư cấu).',
        mediaUrl: 'http://cdn.test/lab6-evidence/evidence/u1/1-a.webp',
      },
    });
  });

  it('logs nothing when the MongoDB delete fails', async () => {
    vi.spyOn(Post, 'deleteOne').mockImplementationOnce(() => {
      throw new Error('MongoDB is down');
    });

    expect((await remove(postId, 'mod')).status).toBe(500);
    expect(await stillThere()).toBe(true);
    expect(await audit.forTarget(postId)).toEqual([]);
  });

  it('deletes nothing when the audit log cannot be written', async () => {
    const at = await listen(
      createModerationRouter({ verifyToken, rbac, audit: createAuditLog(down) })
    );

    expect((await remove(postId, 'mod', undefined, at)).status).toBe(500);
    expect(await stillThere()).toBe(true);
  });

  it('removes once when two moderators race', async () => {
    const statuses = (await Promise.all([remove(postId, 'mod'), remove(postId, 'mod2')]))
      .map((res) => res.status)
      .sort();

    expect(statuses).toEqual([200, 404]);
    expect(await audit.forTarget(postId)).toHaveLength(1);
  });
});

describe('GET /api/v2/me', () => {
  it('needs a token', async () => {
    expect((await get('/api/v2/me')).status).toBe(401);
  });

  it('creates a member on first sight and returns the roles', async () => {
    const res = await get('/api/v2/me', 'member');

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ uid: MEMBER.uid, roles: ['member'] });
    expect(await get('/api/v2/me', 'mod').then((r) => r.json())).toEqual({
      uid: MOD.uid,
      roles: ['member', 'moderator'],
    });
  });
});

describe('GET /api/v2/moderation/audit', () => {
  it('is for moderators only and needs a targetId', async () => {
    expect((await get(`/api/v2/moderation/audit?targetId=${postId}`)).status).toBe(401);
    expect((await get(`/api/v2/moderation/audit?targetId=${postId}`, 'member')).status).toBe(403);
    expect((await get('/api/v2/moderation/audit', 'mod')).status).toBe(400);
  });

  it('lists the entries of one post', async () => {
    await remove(postId, 'mod', { reason: 'Lý do gỡ.' });

    const res = await get(`/api/v2/moderation/audit?targetId=${postId}`, 'mod');
    expect(res.status).toBe(200);
    const entries = (await res.json()) as { reason: string; actorUid: string }[];
    expect(entries.map((e) => [e.reason, e.actorUid])).toEqual([['Lý do gỡ.', MOD.uid]]);
  });
});

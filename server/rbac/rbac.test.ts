// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { createPrisma } from '../postgres.ts';
import { createRbac } from './rbac.ts';

// Real PostgreSQL (DATABASE_URL, migrated). Every test uses fresh uids, so
// nothing is cleaned up and nothing else in the database is touched.
const prisma = createPrisma();
const rbac = createRbac(prisma);

const fresh = () => {
  const id = randomUUID();
  return { uid: `rbac-${id}`, email: `rbac-${id}@lab6.test` };
};

afterAll(async () => {
  await prisma.$disconnect();
});

describe('postgres rbac', () => {
  it('creates a member on first sight, once', async () => {
    const user = fresh();
    await rbac.ensureUser(user.uid, user.email);
    await rbac.ensureUser(user.uid, user.email);

    expect(await rbac.rolesOf(user.uid)).toEqual(['member']);
    expect(await prisma.user.count({ where: { uid: user.uid } })).toBe(1);
  });

  it('survives first sight from several requests at once', async () => {
    const user = fresh();
    await Promise.all(Array.from({ length: 5 }, () => rbac.ensureUser(user.uid, user.email)));

    expect(await rbac.rolesOf(user.uid)).toEqual(['member']);
    expect(await prisma.user.count({ where: { uid: user.uid } })).toBe(1);
  });

  it('grants a role by email, and a second grant changes nothing', async () => {
    const user = fresh();
    await rbac.ensureUser(user.uid, user.email);
    await rbac.grantRole(user.email, 'moderator');
    await rbac.grantRole(user.email, 'moderator');

    expect(await rbac.rolesOf(user.uid)).toEqual(['member', 'moderator']);
  });

  it('refuses an unknown role and an email never seen', async () => {
    const user = fresh();
    await rbac.ensureUser(user.uid, user.email);

    await expect(rbac.grantRole(user.email, 'owner')).rejects.toThrow(/Unknown role/);
    await expect(rbac.grantRole(fresh().email, 'moderator')).rejects.toThrow(/No user/);
    expect(await rbac.rolesOf(user.uid)).toEqual(['member']);
  });

  it('knows no roles for a uid never seen', async () => {
    expect(await rbac.rolesOf(fresh().uid)).toEqual([]);
  });

  it('keeps the foreign keys', async () => {
    const user = fresh();
    await rbac.ensureUser(user.uid, user.email);
    const row = await prisma.user.findUniqueOrThrow({ where: { uid: user.uid } });

    // No such role: the user_roles row is refused.
    await expect(
      prisma.$executeRaw`INSERT INTO user_roles (user_id, role_id) VALUES (${row.id}, ${-1})`
    ).rejects.toThrow();
    // A role still held cannot be deleted.
    await expect(prisma.role.delete({ where: { name: 'member' } })).rejects.toThrow();
    // Deleting the user takes its role rows with it.
    await prisma.user.delete({ where: { id: row.id } });
    expect(await prisma.userRole.count({ where: { userId: row.id } })).toBe(0);
  });
});

// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createPrisma } from '../postgres.ts';
import { createAuditLog, type AuditEntryInput } from './audit.ts';

// Real PostgreSQL (DATABASE_URL, migrated). The table is append-only, so
// every test writes under a fresh target id and nothing is cleaned up.
const prisma = createPrisma();
const audit = createAuditLog(prisma);

const entry = (over: Partial<AuditEntryInput> = {}): AuditEntryInput => ({
  action: 'remove_post',
  targetId: `post-${randomUUID()}`,
  actorUid: 'audit-moderator',
  reason: 'Ảnh không liên quan trận đấu.',
  snapshot: { caption: 'Khung hình (hư cấu).', authorUid: 'u1' },
  ...over,
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('moderation audit log', () => {
  it('stores an entry and returns the result of the work', async () => {
    const input = entry();
    const result = await audit.record(input, async () => 'removed');

    expect(result).toBe('removed');
    const [saved] = await audit.forTarget(input.targetId);
    expect(saved).toMatchObject({
      action: 'remove_post',
      targetId: input.targetId,
      actorUid: 'audit-moderator',
      reason: input.reason,
      snapshot: input.snapshot,
    });
    expect(saved?.id).toMatch(/^\d+$/);
    expect(new Date(saved?.actionTimestamp ?? '').getTime()).not.toBeNaN();
  });

  it('keeps SQL in a reason as plain text', async () => {
    const reason = "x'); DROP TABLE moderation_audit; --";
    const input = entry({ reason });
    await audit.record(input, async () => undefined);

    expect((await audit.forTarget(input.targetId))[0]?.reason).toBe(reason);
    expect(await prisma.moderationAudit.count()).toBeGreaterThan(0);
  });

  it('lists one target newest first', async () => {
    const first = entry();
    await audit.record(first, async () => undefined);
    await audit.record({ ...first, reason: 'Lần hai.' }, async () => undefined);
    await audit.record(entry(), async () => undefined);

    const list = await audit.forTarget(first.targetId);
    expect(list.map((e) => e.reason)).toEqual(['Lần hai.', first.reason]);
  });

  it('writes no entry when the work fails', async () => {
    const input = entry();
    await expect(
      audit.record(input, async () => {
        throw new Error('MongoDB refused the delete');
      })
    ).rejects.toThrow('MongoDB refused the delete');

    expect(await audit.forTarget(input.targetId)).toEqual([]);
  });

  it('does not run the work when the entry cannot be written', async () => {
    const down = createPrisma('postgresql://lab6:wrong@127.0.0.1:1/lab6');
    const work = vi.fn(async () => undefined);
    try {
      await expect(createAuditLog(down).record(entry(), work)).rejects.toThrow();
    } finally {
      await down.$disconnect();
    }
    expect(work).not.toHaveBeenCalled();
  });

  it('refuses to change or delete an entry', async () => {
    const input = entry();
    await audit.record(input, async () => undefined);

    await expect(
      prisma.$executeRaw`UPDATE moderation_audit SET reason = 'edited' WHERE target_id = ${input.targetId}`
    ).rejects.toThrow(/append-only/);
    await expect(
      prisma.$executeRaw`DELETE FROM moderation_audit WHERE target_id = ${input.targetId}`
    ).rejects.toThrow(/append-only/);
    expect((await audit.forTarget(input.targetId))[0]?.reason).toBe(input.reason);
  });

  it('reads a target through the composite index', async () => {
    const targetId = `post-${randomUUID()}`;
    // The table is small, so the planner would rather scan it: turning the
    // sequential scan off shows the index serves this exact query.
    const plan = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL enable_seqscan = off`;
      return tx.$queryRaw<{ 'QUERY PLAN': string }[]>`
        EXPLAIN SELECT * FROM moderation_audit
        WHERE target_id = ${targetId} ORDER BY action_timestamp DESC`;
    });
    expect(plan.map((row) => row['QUERY PLAN']).join('\n')).toContain(
      'moderation_audit_target_id_action_timestamp_idx'
    );
  });
});

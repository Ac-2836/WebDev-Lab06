import type { PrismaClient } from '../generated/prisma/client.ts';

export interface AuditEntryInput {
  action: string;
  targetId: string;
  actorUid: string;
  reason: string;
  snapshot: Record<string, unknown>;
}

export interface AuditEntry extends AuditEntryInput {
  id: string;
  actionTimestamp: string;
}

interface AuditRow {
  id: bigint;
  action: string;
  target_id: string;
  actor_uid: string;
  reason: string;
  snapshot: Record<string, unknown>;
  action_timestamp: Date;
}

export type AuditLog = ReturnType<typeof createAuditLog>;

export function createAuditLog(prisma: PrismaClient) {
  return {
    /**
     * Writes the entry, then runs the work, in one PostgreSQL transaction:
     * work that throws rolls the entry back, and an entry that cannot be
     * written means the work never runs. Parameterized SQL only.
     */
    record<T>(entry: AuditEntryInput, work: () => Promise<T>): Promise<T> {
      return prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`
            INSERT INTO moderation_audit (action, target_id, actor_uid, reason, snapshot)
            VALUES (${entry.action}, ${entry.targetId}, ${entry.actorUid},
                    ${entry.reason}, ${JSON.stringify(entry.snapshot)}::jsonb)`;
          return work();
        },
        { timeout: 10_000 }
      );
    },

    /** Newest first, through the (target_id, action_timestamp) index. */
    async forTarget(targetId: string): Promise<AuditEntry[]> {
      const rows = await prisma.$queryRaw<AuditRow[]>`
        SELECT id, action, target_id, actor_uid, reason, snapshot, action_timestamp
        FROM moderation_audit
        WHERE target_id = ${targetId}
        ORDER BY action_timestamp DESC, id DESC`;
      return rows.map((row) => ({
        id: row.id.toString(),
        action: row.action,
        targetId: row.target_id,
        actorUid: row.actor_uid,
        reason: row.reason,
        snapshot: row.snapshot,
        actionTimestamp: row.action_timestamp.toISOString(),
      }));
    },
  };
}

import type { PrismaClient } from '../generated/prisma/client.ts';

export type Rbac = ReturnType<typeof createRbac>;

export function createRbac(prisma: PrismaClient) {
  return {
    /**
     * First authenticated sight: a user row with the `member` role. One
     * statement, so concurrent first requests still make one user.
     */
    async ensureUser(uid: string, email?: string): Promise<void> {
      await prisma.$executeRaw`
        WITH created AS (
          INSERT INTO users (uid, email) VALUES (${uid}, ${email ?? null})
          ON CONFLICT (uid) DO NOTHING
          RETURNING id
        )
        INSERT INTO user_roles (user_id, role_id)
        SELECT created.id, roles.id FROM created, roles WHERE roles.name = 'member'`;
    },

    /** Command line only (`npm run rbac:grant`); no route calls it. */
    async grantRole(email: string, role: string): Promise<void> {
      const found = await prisma.role.findUnique({ where: { name: role } });
      if (!found) throw new Error(`Unknown role: ${role}`);
      const user = await prisma.user.findFirst({ where: { email } });
      if (!user) throw new Error(`No user with email ${email}; sign in once first`);
      await prisma.userRole.createMany({
        data: [{ userId: user.id, roleId: found.id }],
        skipDuplicates: true,
      });
    },

    async rolesOf(uid: string): Promise<string[]> {
      const rows = await prisma.userRole.findMany({
        where: { user: { uid } },
        select: { role: { select: { name: true } } },
        orderBy: { roleId: 'asc' },
      });
      return rows.map((row) => row.role.name);
    },
  };
}

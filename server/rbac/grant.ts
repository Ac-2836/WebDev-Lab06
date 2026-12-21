// npm run rbac:grant -- <email> <role>
import { createPrisma } from '../postgres.ts';
import { createRbac } from './rbac.ts';

const [email, role] = process.argv.slice(2);
if (!email || !role) {
  console.error('Usage: npm run rbac:grant -- <email> <role>');
  process.exit(2);
}
const prisma = createPrisma();
try {
  await createRbac(prisma).grantRole(email, role);
  console.log(`Granted ${role} to ${email}`);
} catch (err) {
  console.error((err as Error).message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

import { fileURLToPath } from 'node:url';
import { initializeApp } from 'firebase-admin/app';
import Pusher from 'pusher';
import { createApp } from './app.ts';
import { connectMongo } from './db-connect.ts';
import { watchMatches } from './mandan/change-stream.ts';
import { createMandanRouter } from './mandan/routes.ts';
import { seedMatches } from './mandan/seed.ts';
import { createAvatarRouter } from './media/avatar.ts';
import { createMediaRouter } from './media/routes.ts';
import { createStorage, storageConfigFromEnv } from './media/storage.ts';
import { createAuditLog } from './moderation/audit.ts';
import { createModerationRouter } from './moderation/routes.ts';
import { watchPosts } from './posts/change-stream.ts';
import { createPostsRouter } from './posts/routes.ts';
import { seedPosts } from './posts/seed.ts';
import { createPrisma } from './postgres.ts';
import { createRbac } from './rbac/rbac.ts';
import { cspSourcesFromEnv } from './security-headers.ts';

const { PORT, CLIENT_ORIGIN, MONGODB_URI } = process.env;
if (!PORT || !CLIENT_ORIGIN) {
  throw new Error('PORT and CLIENT_ORIGIN must be set (see .env.example)');
}

// Project id only: token checks need no service-account secret.
initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID });

await connectMongo(MONGODB_URI);
// A2: roles and the moderation audit log live in PostgreSQL.
const prisma = createPrisma();
await prisma.$connect();
const storageConfig = storageConfigFromEnv();
const storage = createStorage(storageConfig);
// Seed images are served by the first (primary) client origin.
await seedPosts(CLIENT_ORIGIN.split(',')[0]?.trim() ?? CLIENT_ORIGIN);
await seedMatches();

const pusher = new Pusher({
  appId: process.env.PUSHER_APP_ID ?? '',
  key: process.env.PUSHER_KEY ?? '',
  secret: process.env.PUSHER_SECRET ?? '',
  cluster: process.env.PUSHER_CLUSTER ?? 'mt1',
  useTLS: process.env.PUSHER_USE_TLS !== 'false',
  // Host/port only for a local soketi; hosted Pusher uses the cluster.
  ...(process.env.PUSHER_HOST && {
    host: process.env.PUSHER_HOST,
    port: process.env.PUSHER_PORT,
  }),
});
const stopWatchingPosts = watchPosts({ pusher });
const stopWatchingMatches = watchMatches({ pusher });

// SERVE_CLIENT=true (production): the same service serves the Vite build.
const staticDir =
  process.env.SERVE_CLIENT === 'true'
    ? fileURLToPath(new URL('../dist', import.meta.url))
    : undefined;

const app = createApp({
  clientOrigin: CLIENT_ORIGIN,
  csp: cspSourcesFromEnv(),
  routers: [
    createMediaRouter({ storage }),
    createAvatarRouter({ storage }),
    createPostsRouter({ cdnBaseUrl: storageConfig.cdnBaseUrl, media: storage }),
    createMandanRouter(),
    createModerationRouter({ rbac: createRbac(prisma), audit: createAuditLog(prisma) }),
  ],
  staticDir,
});
const server = app.listen(Number(PORT), () => {
  console.log(`API listening on http://localhost:${PORT}`);
});

// Hosting platforms send SIGTERM on deploys; Ctrl+C sends SIGINT.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    server.close();
    await Promise.all([stopWatchingPosts(), stopWatchingMatches(), prisma.$disconnect()]);
    process.exit(0);
  });
}

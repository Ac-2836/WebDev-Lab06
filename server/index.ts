import { fileURLToPath } from 'node:url';
import { initializeApp } from 'firebase-admin/app';
import { createApp } from './app.ts';
import { connectMongo } from './db-connect.ts';
import { createMediaRouter } from './media/routes.ts';
import { createStorage, storageConfigFromEnv } from './media/storage.ts';
import { createPostsRouter } from './posts/routes.ts';

const { PORT, CLIENT_ORIGIN, MONGODB_URI } = process.env;
if (!PORT || !CLIENT_ORIGIN) {
  throw new Error('PORT and CLIENT_ORIGIN must be set (see .env.example)');
}

// Project id only: token checks need no service-account secret.
initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID });

await connectMongo(MONGODB_URI);
const storageConfig = storageConfigFromEnv();
const storage = createStorage(storageConfig);

// SERVE_CLIENT=true (production): the same service serves the Vite build.
const staticDir =
  process.env.SERVE_CLIENT === 'true'
    ? fileURLToPath(new URL('../dist', import.meta.url))
    : undefined;

const app = createApp({
  clientOrigin: CLIENT_ORIGIN,
  routers: [
    createMediaRouter({ storage }),
    createPostsRouter({ cdnBaseUrl: storageConfig.cdnBaseUrl }),
  ],
  staticDir,
});
const server = app.listen(Number(PORT), () => {
  console.log(`API listening on http://localhost:${PORT}`);
});

// Hosting platforms send SIGTERM on deploys; Ctrl+C sends SIGINT.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close();
    process.exit(0);
  });
}

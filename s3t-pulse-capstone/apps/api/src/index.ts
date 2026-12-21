import { initializeApp } from 'firebase-admin/app';
import mongoose from 'mongoose';
import Pusher from 'pusher';
import { createPulseApp } from './app.ts';
import { verifyWithFirebase } from './auth.ts';
import { watchPulse } from './realtime.ts';
import { seedMatches, seedReactions, seedReels } from './seed.ts';
import { createStorage, storageConfigFromEnv } from './storage.ts';

const { PORT, CLIENT_ORIGIN, MONGODB_URI } = process.env;
if (!PORT || !CLIENT_ORIGIN || !MONGODB_URI) {
  throw new Error('PORT, CLIENT_ORIGIN and MONGODB_URI must be set (see .env.example)');
}

// Project id only: token checks need no service-account secret.
initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID });
await mongoose.connect(MONGODB_URI);
await Promise.all([seedReels(), seedMatches(), seedReactions()]);

const storageConfig = storageConfigFromEnv();
const pusher = new Pusher({
  appId: process.env.PUSHER_APP_ID ?? '',
  key: process.env.PUSHER_KEY ?? '',
  secret: process.env.PUSHER_SECRET ?? '',
  cluster: process.env.PUSHER_CLUSTER ?? 'mt1',
  useTLS: process.env.PUSHER_USE_TLS !== 'false',
  ...(process.env.PUSHER_HOST && {
    host: process.env.PUSHER_HOST,
    port: process.env.PUSHER_PORT,
  }),
});
const stopWatching = watchPulse(pusher);

const app = createPulseApp({
  clientOrigin: CLIENT_ORIGIN,
  verifyToken: verifyWithFirebase,
  storage: createStorage(storageConfig),
  mediaBaseUrl: storageConfig.publicBaseUrl,
});
const server = app.listen(Number(PORT), () => {
  console.warn(`S3T Pulse API on http://localhost:${PORT}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    server.close();
    await stopWatching();
    await mongoose.disconnect();
    process.exit(0);
  });
}

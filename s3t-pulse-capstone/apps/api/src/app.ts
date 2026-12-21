import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import type { VerifyToken } from './auth.ts';
import { createMatchesRouter } from './matches.ts';
import { createMediaRouter } from './media.ts';
import { createReactionsRouter } from './reactions.ts';
import { createReelsRouter } from './reels.ts';
import type { Storage } from './storage.ts';

interface PulseAppDeps {
  clientOrigin: string;
  verifyToken: VerifyToken;
  storage: Storage;
  mediaBaseUrl: string;
}

// Express 5 passes rejected async handlers here; answers stay JSON.
const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({ error: 'Invalid request', issues: err.issues });
    return;
  }
  const { status, message } = (err ?? {}) as { status?: number; message?: string };
  const code = status ?? 500;
  if (code >= 500) console.error(err);
  res.status(code).json({ error: code >= 500 ? 'Internal server error' : message });
};

export function createPulseApp({ clientOrigin, verifyToken, storage, mediaBaseUrl }: PulseAppDeps) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(cors({ origin: clientOrigin.split(',').map((o) => o.trim()) }));
  app.use(express.json({ limit: '16kb' }));
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use(createReelsRouter(verifyToken));
  app.use(createReactionsRouter({ verifyToken, media: storage, mediaBaseUrl }));
  app.use(createMediaRouter(verifyToken, storage));
  app.use(createMatchesRouter());
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });
  app.use(errorHandler);
  return app;
}

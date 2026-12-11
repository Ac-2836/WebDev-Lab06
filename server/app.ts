import cors from 'cors';
import express, {
  type ErrorRequestHandler,
  type Router,
} from 'express';
import { ZodError } from 'zod';

interface AppOptions {
  clientOrigin: string;
  routers?: Router[];
  staticDir?: string;
}

interface HttpError {
  name?: string;
  status?: number;
  message?: string;
}

// Express 5 routes rejected async handlers here; answers stay JSON.
// Express detects an error handler by its four parameters.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({ error: 'Invalid request', issues: err.issues });
    return;
  }
  const { name, status, message } = (err ?? {}) as HttpError;
  const code = name === 'CastError' ? 400 : (status ?? 500);
  res.status(code).json({
    error: code >= 500 ? 'Internal server error' : message,
  });
};

// staticDir: the Vite build, served from the same origin in production.
export function createApp({ clientOrigin, routers = [], staticDir }: AppOptions) {
  const app = express();
  // Behind a hosting proxy: req.ip is the client, not the load balancer.
  app.set('trust proxy', 1);
  app.use(cors({ origin: clientOrigin }));
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });
  routers.forEach((router) => app.use(router));
  // Unknown API paths answer JSON, never the HTML page.
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });
  if (staticDir) app.use(express.static(staticDir));

  app.use(errorHandler);
  return app;
}

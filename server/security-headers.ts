import type { RequestHandler } from 'express';

export interface CspSources {
  connectSrc: string[];
  imgSrc: string[];
}

type Env = Record<string, string | undefined>;

const originOf = (url: string | undefined) =>
  url && URL.canParse(url) ? new URL(url).origin : null;

// Slide 39: CSP sources follow the services this deployment really uses,
// so the local stack and production get the same policy shape.
export function cspSourcesFromEnv(env: Env = process.env): CspSources {
  const pusher = env.VITE_PUSHER_HOST
    ? [`ws://${env.VITE_PUSHER_HOST}:${env.VITE_PUSHER_PORT}`]
    : [
        `wss://ws-${env.VITE_PUSHER_CLUSTER}.pusher.com`,
        `https://sockjs-${env.VITE_PUSHER_CLUSTER}.pusher.com`,
      ];
  const auth = env.VITE_FIREBASE_AUTH_EMULATOR_URL
    ? [originOf(env.VITE_FIREBASE_AUTH_EMULATOR_URL)]
    : ['https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com'];
  const connectSrc = [
    ...pusher,
    ...auth,
    originOf(env.S3_ENDPOINT),
    originOf(env.VITE_SENTRY_DSN),
  ].filter((source): source is string => Boolean(source));
  const cdn = originOf(env.CDN_BASE_URL);
  return { connectSrc: [...new Set(connectSrc)], imgSrc: cdn ? [cdn] : [] };
}

export function securityHeaders({ connectSrc, imgSrc }: CspSources): RequestHandler {
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    ["img-src 'self' blob: data:", ...imgSrc].join(' '),
    ["connect-src 'self'", ...connectSrc].join(' '),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
  return (_req, res, next) => {
    res.set({
      'Content-Security-Policy': csp,
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    });
    next();
  };
}

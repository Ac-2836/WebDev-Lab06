// @vitest-environment node
import { once } from 'node:events';
import { mkdtemp, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { cspSourcesFromEnv } from './security-headers.ts';

// Contract (slide 39, project-rules section 11, A4):
//   Every response (API JSON and the static client) carries
//     X-Content-Type-Options: nosniff
//     Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
//     Referrer-Policy: strict-origin-when-cross-origin
//     Content-Security-Policy: default-src 'self'; script-src 'self';
//       style-src 'self'; img-src 'self' blob: data: <imgSrc>;
//       connect-src 'self' <connectSrc>; object-src 'none';
//       base-uri 'self'; form-action 'self'; frame-ancestors 'none'
//   CORS: clientOrigin is a comma-separated allowlist; an allowlisted Origin
//   is echoed in Access-Control-Allow-Origin, any other gets none.
//   cspSourcesFromEnv(env) -> { connectSrc, imgSrc }: origins only, from
//   Pusher (soketi host or the hosted cluster), Firebase Auth (emulator or
//   Google endpoints), the S3 endpoint, the media CDN and the Sentry DSN.

let server: Server;
let base: string;

beforeAll(async () => {
  const staticDir = await mkdtemp(join(tmpdir(), 'lab6-static-'));
  await writeFile(join(staticDir, 'index.html'), '<!doctype html><title>t</title>');
  const app = createApp({
    clientOrigin: 'http://localhost:5175, https://lab6.example.test',
    csp: {
      connectSrc: ['wss://ws-ap1.pusher.com'],
      imgSrc: ['https://cdn.example.test'],
    },
    staticDir,
  });
  server = app.listen(0);
  await once(server, 'listening');
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.close();
});

const directives = (csp: string | null) =>
  Object.fromEntries(
    (csp ?? '')
      .split(';')
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => {
        const [name = '', ...values] = d.split(/\s+/);
        return [name, values];
      })
  );

describe('security headers', () => {
  it.each(['/api/health', '/api/nope', '/', '/index.html'])(
    'sets nosniff, HSTS, referrer policy and CSP on %s',
    async (path) => {
      const res = await fetch(`${base}${path}`);
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('strict-transport-security')).toBe(
        'max-age=63072000; includeSubDomains; preload'
      );
      expect(res.headers.get('referrer-policy')).toBe(
        'strict-origin-when-cross-origin'
      );
      expect(directives(res.headers.get('content-security-policy'))).toEqual({
        'default-src': ["'self'"],
        'script-src': ["'self'"],
        'style-src': ["'self'"],
        'img-src': ["'self'", 'blob:', 'data:', 'https://cdn.example.test'],
        'connect-src': ["'self'", 'wss://ws-ap1.pusher.com'],
        'object-src': ["'none'"],
        'base-uri': ["'self'"],
        'form-action': ["'self'"],
        'frame-ancestors': ["'none'"],
      });
    }
  );
});

describe('cors allowlist', () => {
  const preflight = (origin: string) =>
    fetch(`${base}/api/health`, {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    });

  it.each(['http://localhost:5175', 'https://lab6.example.test'])(
    'echoes the allowlisted origin %s',
    async (origin) => {
      const res = await preflight(origin);
      expect(res.headers.get('access-control-allow-origin')).toBe(origin);
    }
  );

  it('gives any other origin no allow-origin header', async () => {
    const res = await preflight('https://evil.example.test');
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('cspSourcesFromEnv', () => {
  it('lists the local soketi, auth emulator and RustFS origins', () => {
    expect(
      cspSourcesFromEnv({
        VITE_PUSHER_HOST: 'localhost',
        VITE_PUSHER_PORT: '6002',
        VITE_PUSHER_CLUSTER: 'mt1',
        VITE_FIREBASE_AUTH_EMULATOR_URL: 'http://127.0.0.1:9199',
        S3_ENDPOINT: 'http://localhost:9000',
        CDN_BASE_URL: 'http://localhost:9000/lab6-evidence',
      })
    ).toEqual({
      connectSrc: [
        'ws://localhost:6002',
        'http://127.0.0.1:9199',
        'http://localhost:9000',
      ],
      imgSrc: ['http://localhost:9000'],
    });
  });

  it('lists the hosted Pusher, Firebase, R2 and Sentry origins', () => {
    expect(
      cspSourcesFromEnv({
        VITE_PUSHER_CLUSTER: 'ap1',
        S3_ENDPOINT: 'https://acct.r2.cloudflarestorage.com',
        CDN_BASE_URL: 'https://pub-abc.r2.dev',
        VITE_SENTRY_DSN: 'https://public@o1.ingest.sentry.io/2',
      })
    ).toEqual({
      connectSrc: [
        'wss://ws-ap1.pusher.com',
        'https://sockjs-ap1.pusher.com',
        'https://identitytoolkit.googleapis.com',
        'https://securetoken.googleapis.com',
        'https://acct.r2.cloudflarestorage.com',
        'https://o1.ingest.sentry.io',
      ],
      imgSrc: ['https://pub-abc.r2.dev'],
    });
  });
});

// @vitest-environment node
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.ts';
import { createMediaRouter } from './routes.ts';
import { createStorage } from './storage.ts';

// Contract (slide 25, project-rules section 6):
//   POST /api/v2/media/sign  Authorization: Bearer <Firebase ID token>
//   body { mimeType: 'image/jpeg' | 'image/png' | 'image/webp',
//          size: integer bytes, 1..5 MiB }
//   401 missing / invalid token (nothing signed); 400 invalid body;
//   200 { uploadUrl, publicUrl, expiresIn: 120 } where uploadUrl is a
//   presigned PUT for key evidence/<uid>/<timestamp>-<uuid>.<ext> that signs
//   content-type and content-length, and publicUrl = CDN_BASE_URL/<key>.
// createStorage(config) presigns offline, so fake credentials are enough.
const CDN = 'http://cdn.test/lab6-evidence';
const MiB = 1024 * 1024;

const verifyToken = async (token: string) => {
  if (token !== 'good-token') throw new Error('invalid');
  return { uid: 'u1', name: 'Khai Hung' };
};

const storage = createStorage({
  endpoint: 'http://s3.test',
  region: 'us-east-1',
  bucket: 'lab6-evidence',
  accessKeyId: 'test-key',
  secretAccessKey: 'test-secret',
  forcePathStyle: true,
  cdnBaseUrl: CDN,
});
const signSpy = vi.spyOn(storage, 'signUpload');

let server: Server;
let base: string;

beforeAll(async () => {
  const app = createApp({
    clientOrigin: 'http://localhost:5175',
    routers: [createMediaRouter({ verifyToken, storage })],
  });
  server = app.listen(0);
  await once(server, 'listening');
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.close();
});

beforeEach(() => {
  signSpy.mockClear();
});

const sign = (body: unknown, token?: string) =>
  fetch(`${base}/api/v2/media/sign`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const VALID = { mimeType: 'image/png', size: 2 * MiB };

describe('media sign api', () => {
  it('rejects a missing or forged token and signs nothing', async () => {
    expect((await sign(VALID)).status).toBe(401);
    expect((await sign(VALID, 'forged')).status).toBe(401);
    expect(signSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['a disallowed MIME type', { mimeType: 'image/gif', size: 1000 }],
    ['an empty file', { mimeType: 'image/png', size: 0 }],
    ['a file over 5 MiB', { mimeType: 'image/png', size: 5 * MiB + 1 }],
    ['a fractional size', { mimeType: 'image/png', size: 10.5 }],
    ['a missing size', { mimeType: 'image/png' }],
    ['a size sent as a string', { mimeType: 'image/png', size: '1000' }],
  ])('answers 400 for %s', async (_label, body) => {
    const res = await sign(body, 'good-token');
    expect(res.status).toBe(400);
    expect(await res.json()).toHaveProperty('error');
    expect(signSpy).not.toHaveBeenCalled();
  });

  it('answers 400 for a body that is not JSON', async () => {
    expect((await sign('{not json', 'good-token')).status).toBe(400);
  });

  it('signs a short-lived PUT bound to type and size', async () => {
    const res = await sign({ mimeType: 'image/webp', size: 5 * MiB }, 'good-token');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.expiresIn).toBe(120);

    const url = new URL(body.uploadUrl);
    expect(url.origin).toBe('http://s3.test');
    expect(url.pathname).toMatch(
      /^\/lab6-evidence\/evidence\/u1\/\d+-[0-9a-f-]{36}\.webp$/
    );
    expect(url.searchParams.get('X-Amz-Expires')).toBe('120');
    const signed = url.searchParams.get('X-Amz-SignedHeaders')?.split(';');
    expect(signed).toEqual(
      expect.arrayContaining(['content-type', 'content-length'])
    );

    const key = url.pathname.replace('/lab6-evidence/', '');
    expect(body.publicUrl).toBe(`${CDN}/${key}`);
  });

  it('gives every upload its own key', async () => {
    const a = await (await sign(VALID, 'good-token')).json();
    const b = await (await sign(VALID, 'good-token')).json();
    expect(a.publicUrl).not.toBe(b.publicUrl);
  });
});

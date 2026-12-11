// @vitest-environment node
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.ts';
import { createAvatarRouter } from './avatar.ts';

// Contract (slide 11, project-rules section 6):
//   POST /api/v2/media/avatar  Authorization: Bearer <Firebase ID token>;
//   multipart field `avatar`, one file, memory storage, max 5 MiB.
//   401 missing / invalid token (nothing stored); 413 over 5 MiB;
//   400 missing file, MIME type outside jpeg/png/webp (sync fileFilter), or
//   bytes whose magic number does not match the declared type;
//   201 { url } after storage.putObject(avatars/<uid>/<uuid>.<ext>, bytes).
const CDN = 'http://cdn.test/lab6-evidence';
const MiB = 1024 * 1024;

const verifyToken = async (token: string) => {
  if (token !== 'good-token') throw new Error('invalid');
  return { uid: 'u1', name: 'Khai Hung' };
};

const storage = {
  putObject: vi.fn(async (_key: string, _body: Buffer, _type: string) => {}),
  publicUrl: (key: string) => `${CDN}/${key}`,
};

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const WEBP = [...Buffer.from('RIFF'), 0, 0, 0, 0, ...Buffer.from('WEBP')];
const EXE = [...Buffer.from('MZ'), 0x90, 0x00, 0x03];

const bytes = (head: number[], size = 64) => {
  const buf = new Uint8Array(Math.max(size, head.length));
  buf.set(head);
  return buf;
};

let server: Server;
let base: string;

beforeAll(async () => {
  const app = createApp({
    clientOrigin: 'http://localhost:5175',
    routers: [createAvatarRouter({ verifyToken, storage })],
  });
  server = app.listen(0);
  await once(server, 'listening');
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.close();
});

beforeEach(() => {
  storage.putObject.mockClear();
});

function upload(
  file: { data: Uint8Array<ArrayBuffer>; type: string; name: string } | null,
  token?: string
) {
  const form = new FormData();
  if (file) {
    form.append('avatar', new Blob([file.data], { type: file.type }), file.name);
  }
  return fetch(`${base}/api/v2/media/avatar`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
}

describe('avatar ingestion guard', () => {
  it('rejects a missing or forged token and stores nothing', async () => {
    const file = { data: bytes(PNG), type: 'image/png', name: 'a.png' };
    expect((await upload(file)).status).toBe(401);
    expect((await upload(file, 'forged')).status).toBe(401);
    expect(storage.putObject).not.toHaveBeenCalled();
  });

  it('answers 413 for a file over 5 MiB', async () => {
    const file = {
      data: bytes(PNG, 5 * MiB + 1),
      type: 'image/png',
      name: 'big.png',
    };
    expect((await upload(file, 'good-token')).status).toBe(413);
    expect(storage.putObject).not.toHaveBeenCalled();
  });

  it.each([
    ['no file', null],
    ['a GIF', { data: bytes([...Buffer.from('GIF89a')]), type: 'image/gif', name: 'a.gif' }],
    ['an executable renamed .png', { data: bytes(EXE), type: 'image/png', name: 'evil.png' }],
    ['PNG bytes declared as JPEG', { data: bytes(PNG), type: 'image/jpeg', name: 'a.jpg' }],
  ])('answers 400 for %s and stores nothing', async (_label, file) => {
    const res = await upload(file, 'good-token');
    expect(res.status).toBe(400);
    expect(await res.json()).toHaveProperty('error');
    expect(storage.putObject).not.toHaveBeenCalled();
  });

  it.each([
    ['png', PNG, 'image/png'],
    ['jpg', JPEG, 'image/jpeg'],
    ['webp', WEBP, 'image/webp'],
  ])('stores a real %s and answers 201 with its URL', async (ext, head, type) => {
    const data = bytes(head);
    const res = await upload({ data, type, name: `a.${ext}` }, 'good-token');
    expect(res.status).toBe(201);
    const { url } = await res.json();
    expect(url).toMatch(
      new RegExp(`^${CDN}/avatars/u1/[0-9a-f-]{36}\\.${ext}$`)
    );
    expect(storage.putObject).toHaveBeenCalledTimes(1);
    const [key, body, mime] = storage.putObject.mock.calls[0] ?? [];
    expect(`${CDN}/${key}`).toBe(url);
    expect(Buffer.compare(body ?? Buffer.alloc(0), Buffer.from(data))).toBe(0);
    expect(mime).toBe(type);
  });
});

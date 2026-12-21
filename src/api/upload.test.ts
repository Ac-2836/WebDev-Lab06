import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NetworkError,
  createPost,
  putWithProgress,
  requestSignature,
  validateUploadFile,
} from './upload.ts';

// Contract (slide 24 + Challenge D, project-rules section 6):
//   validateUploadFile(file) -> error message | null, before any request.
//   requestSignature(file, token) POSTs { mimeType, size } with the bearer
//     token; throws on any non-ok status or a malformed body.
//   putWithProgress(url, file, onProgress, signal) PUTs the File with XHR,
//     reports progress 0..1, resolves on 2xx, rejects otherwise / on abort.
//   createPost({ caption, mediaUrl, clientRequestId }, token) POSTs only
//     those three fields (clientRequestId: A1 idempotency key);
//     throws on non-ok; returns the parsed Post.
//   A1 deadlines (slide 36, no ghost cards): requestSignature and createPost
//     take an optional signal and give up after 15 s; putWithProgress sets
//     xhr.timeout = 120 s. A failed connection or a deadline rejects with
//     NetworkError (offline-queue material); an HTTP error or the caller's
//     own abort does not.
const MiB = 1024 * 1024;
const fileOf = (type: string, size: number, name = 'evidence') =>
  new File([new Uint8Array(size)], name, { type });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const fetchMock = vi.fn<typeof fetch>();

// Minimal XMLHttpRequest double driven by the test.
class FakeXhr {
  static last: FakeXhr | undefined;
  method = '';
  url = '';
  headers: Record<string, string> = {};
  body: unknown;
  status = 0;
  timeout = 0;
  ontimeout: (() => void) | null = null;
  upload: { onprogress: ((e: ProgressEvent) => void) | null } = {
    onprogress: null,
  };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  abort = vi.fn(() => this.onabort?.());
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name.toLowerCase()] = value;
  }
  send(body: unknown) {
    this.body = body;
  }
  constructor() {
    FakeXhr.last = this;
  }
}

const lastXhr = () => {
  if (!FakeXhr.last) throw new Error('no XMLHttpRequest was opened');
  return FakeXhr.last;
};

beforeEach(() => {
  fetchMock.mockReset();
  FakeXhr.last = undefined;
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('XMLHttpRequest', FakeXhr);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('validateUploadFile', () => {
  it.each([
    ['a GIF', fileOf('image/gif', 1000)],
    ['a file over 5 MiB', fileOf('image/png', 5 * MiB + 1)],
    ['an empty file', fileOf('image/png', 0)],
  ])('rejects %s', (_label, file) => {
    expect(validateUploadFile(file)).toEqual(expect.any(String));
  });

  it('accepts a 5 MiB WebP', () => {
    expect(validateUploadFile(fileOf('image/webp', 5 * MiB))).toBeNull();
  });
});

describe('requestSignature', () => {
  const signed = {
    uploadUrl: 'http://s3.test/b/evidence/u1/1-a.png?X-Amz-Signature=x',
    publicUrl: 'http://cdn.test/b/evidence/u1/1-a.png',
    expiresIn: 120,
  };

  it('sends type, size and the bearer token', async () => {
    fetchMock.mockResolvedValue(json(signed));
    const result = await requestSignature(fileOf('image/png', 2048), 'tok');
    expect(result).toEqual(signed);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toMatch(/\/api\/v2\/media\/sign$/);
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer tok');
    expect(JSON.parse(String(init?.body))).toEqual({
      mimeType: 'image/png',
      size: 2048,
    });
  });

  it.each([
    [401, { error: 'Unauthorized' }, /Unauthorized/],
    [500, { error: 'Internal server error' }, /Internal server error/],
  ])('throws on HTTP %i', async (status, body, message) => {
    fetchMock.mockResolvedValue(json(body, status));
    await expect(
      requestSignature(fileOf('image/png', 10), 'tok')
    ).rejects.toThrow(message);
  });

  it('throws on a 200 body without an upload URL', async () => {
    fetchMock.mockResolvedValue(json({ publicUrl: signed.publicUrl }));
    await expect(
      requestSignature(fileOf('image/png', 10), 'tok')
    ).rejects.toThrow();
  });
});

describe('putWithProgress', () => {
  it('PUTs the file with its type and reports progress', async () => {
    const file = fileOf('image/jpeg', 100);
    const progress: number[] = [];
    const done = putWithProgress('http://s3.test/put', file, (p) =>
      progress.push(p)
    );
    const xhr = lastXhr();
    expect(xhr.method).toBe('PUT');
    expect(xhr.url).toBe('http://s3.test/put');
    expect(xhr.headers['content-type']).toBe('image/jpeg');
    expect(xhr.body).toBe(file);
    xhr.upload.onprogress?.({
      lengthComputable: true,
      loaded: 50,
      total: 100,
    } as ProgressEvent);
    xhr.status = 200;
    xhr.onload?.();
    await expect(done).resolves.toBeUndefined();
    expect(progress).toEqual([0.5, 1]);
  });

  it('rejects when storage answers 403', async () => {
    const done = putWithProgress('u', fileOf('image/png', 1), () => {});
    const xhr = lastXhr();
    xhr.status = 403;
    xhr.onload?.();
    await expect(done).rejects.toThrow(/403/);
  });

  it('rejects on a network error', async () => {
    const done = putWithProgress('u', fileOf('image/png', 1), () => {});
    lastXhr().onerror?.();
    await expect(done).rejects.toThrow();
  });

  it('aborts the request when the signal fires', async () => {
    const controller = new AbortController();
    const done = putWithProgress(
      'u',
      fileOf('image/png', 1),
      () => {},
      controller.signal
    );
    controller.abort();
    expect(lastXhr().abort).toHaveBeenCalled();
    await expect(done).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('createPost', () => {
  const post = {
    _id: '665f00000000000000000009',
    authorUid: 'u1',
    username: 'Khai Hung',
    caption: 'Handcam',
    mediaUrl: 'http://cdn.test/b/evidence/u1/1-a.png',
    createdAt: '2026-09-23T10:15:00.000Z',
    updatedAt: '2026-09-23T10:15:00.000Z',
    __v: 0,
  };

  it('posts only caption, media URL and request id with the bearer token', async () => {
    fetchMock.mockResolvedValue(json(post, 201));
    const created = await createPost(
      { caption: 'Handcam', mediaUrl: post.mediaUrl, clientRequestId: '0b9f6a3e-8f1c-4c2a-9d4e-2f7b1a6c5d10' },
      'tok'
    );
    expect(created._id).toBe(post._id);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toMatch(/\/api\/v2\/posts$/);
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer tok');
    expect(JSON.parse(String(init?.body))).toEqual({
      caption: 'Handcam',
      mediaUrl: post.mediaUrl,
      clientRequestId: '0b9f6a3e-8f1c-4c2a-9d4e-2f7b1a6c5d10',
    });
  });

  it('throws with the server message on 400', async () => {
    fetchMock.mockResolvedValue(json({ error: 'Invalid request' }, 400));
    await expect(
      createPost({ caption: '', mediaUrl: post.mediaUrl, clientRequestId: '0b9f6a3e-8f1c-4c2a-9d4e-2f7b1a6c5d10' }, 'tok')
    ).rejects.toThrow(/Invalid request/);
  });
});

describe('A1 deadlines and network errors', () => {
  const RID = '0b9f6a3e-8f1c-4c2a-9d4e-2f7b1a6c5d10';
  const calls = {
    requestSignature: (signal?: AbortSignal) =>
      requestSignature(fileOf('image/png', 10), 'tok', signal),
    createPost: (signal?: AbortSignal) =>
      createPost(
        { caption: 'c', mediaUrl: 'http://cdn.test/b/x.png', clientRequestId: RID },
        'tok',
        signal
      ),
  };
  // A fetch that never answers but honours its abort signal.
  const hang: typeof fetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
    });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(Object.entries(calls))('%s gives up after 15 s with a NetworkError', async (_name, call) => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(hang);
    let settled: unknown = 'pending';
    const result = call().catch((err: unknown) => {
      settled = err;
    });
    await vi.advanceTimersByTimeAsync(14_999);
    expect(settled).toBe('pending');
    await vi.advanceTimersByTimeAsync(1);
    await result;
    expect(settled).toBeInstanceOf(NetworkError);
  });

  it.each(Object.entries(calls))('%s turns a failed connection into a NetworkError', async (_name, call) => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(call()).rejects.toBeInstanceOf(NetworkError);
  });

  it.each(Object.entries(calls))('%s keeps an HTTP error an ordinary error', async (_name, call) => {
    fetchMock.mockResolvedValue(json({ error: 'Internal server error' }, 500));
    const err = await call().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(NetworkError);
  });

  it.each(Object.entries(calls))('%s rejects with AbortError when the caller aborts', async (_name, call) => {
    fetchMock.mockImplementation(hang);
    const controller = new AbortController();
    const result = call(controller.signal);
    controller.abort();
    const err = await result.catch((e: unknown) => e);
    expect(err).toMatchObject({ name: 'AbortError' });
    expect(err).not.toBeInstanceOf(NetworkError);
  });

  it('gives the PUT a 120 s timeout and maps it to a NetworkError', async () => {
    const done = putWithProgress('u', fileOf('image/png', 1), () => {});
    const xhr = lastXhr();
    expect(xhr.timeout).toBe(120_000);
    xhr.ontimeout?.();
    await expect(done).rejects.toBeInstanceOf(NetworkError);
  });

  it('maps a PUT network error to a NetworkError', async () => {
    const done = putWithProgress('u', fileOf('image/png', 1), () => {});
    lastXhr().onerror?.();
    await expect(done).rejects.toBeInstanceOf(NetworkError);
  });

  it('keeps a storage rejection an ordinary error', async () => {
    const done = putWithProgress('u', fileOf('image/png', 1), () => {});
    const xhr = lastXhr();
    xhr.status = 403;
    xhr.onload?.();
    const err = await done.catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(NetworkError);
  });
});

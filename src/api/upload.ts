import { z } from 'zod';
import { PostSchema, type Post } from '../types/post.ts';
import { API_URL, readJson } from './posts.ts';

// Mirrors server/media/routes.ts; the server re-checks both.
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const SignedUploadSchema = z.object({
  uploadUrl: z.string().url(),
  publicUrl: z.string().url(),
  expiresIn: z.number(),
});
export type SignedUpload = z.infer<typeof SignedUploadSchema>;

/** Returns a user-facing error, or null when the file may be uploaded. */
export function validateUploadFile(file: File): string | null {
  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    return 'Chỉ nhận ảnh JPEG, PNG hoặc WebP.';
  }
  if (file.size === 0) return 'Tệp rỗng.';
  if (file.size > MAX_UPLOAD_BYTES) return 'Ảnh vượt quá 5 MB.';
  return null;
}

// Slide 36, no ghost cards: every request of a publish has a deadline.
export const REQUEST_DEADLINE_MS = 15_000;
// The PUT may carry 5 MB; the signature itself lives 120 s.
export const PUT_DEADLINE_MS = 120_000;

/**
 * The connection failed or a deadline passed: worth retrying later (the
 * offline queue), unlike an HTTP error, which the server meant.
 */
export class NetworkError extends Error {
  override name = 'NetworkError';
}

async function fetchWithin(url: string, init: RequestInit, signal?: AbortSignal) {
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), REQUEST_DEADLINE_MS);
  try {
    return await fetch(url, {
      ...init,
      signal: signal ? AbortSignal.any([signal, deadline.signal]) : deadline.signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err; // the caller's own abort stays an AbortError
    if (deadline.signal.aborted) throw new NetworkError('Máy chủ không phản hồi kịp.');
    if (err instanceof TypeError) throw new NetworkError('Mất kết nối mạng.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

const authJson = (token: string) => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${token}`,
});

export async function requestSignature(
  file: File,
  token: string,
  signal?: AbortSignal
): Promise<SignedUpload> {
  const res = await fetchWithin(
    `${API_URL}/api/v2/media/sign`,
    {
      method: 'POST',
      headers: authJson(token),
      body: JSON.stringify({ mimeType: file.type, size: file.size }),
    },
    signal
  );
  return SignedUploadSchema.parse(await readJson(res));
}

/** XHR instead of fetch: only XHR reports upload progress. */
export function putWithProgress(
  url: string,
  file: File,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const onAbort = () => xhr.abort();
    const settle = (fn: () => void) => {
      signal?.removeEventListener('abort', onAbort);
      fn();
    };
    xhr.open('PUT', url);
    xhr.timeout = PUT_DEADLINE_MS;
    // Must equal the signed type, or storage answers 403.
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () =>
      settle(() => {
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress(1);
          resolve();
        } else {
          reject(new Error(`Storage rejected the upload (${xhr.status})`));
        }
      });
    xhr.onerror = () =>
      settle(() => reject(new NetworkError('Mất kết nối khi tải ảnh lên.')));
    xhr.ontimeout = () =>
      settle(() => reject(new NetworkError('Tải ảnh lên quá thời gian.')));
    xhr.onabort = () =>
      settle(() => reject(new DOMException('Upload aborted', 'AbortError')));
    if (signal?.aborted) {
      reject(new DOMException('Upload aborted', 'AbortError'));
      return;
    }
    signal?.addEventListener('abort', onAbort);
    xhr.send(file);
  });
}

export async function createPost(
  {
    caption,
    mediaUrl,
    clientRequestId,
  }: { caption: string; mediaUrl: string; clientRequestId: string },
  token: string,
  signal?: AbortSignal
): Promise<Post> {
  const res = await fetchWithin(
    `${API_URL}/api/v2/posts`,
    {
      method: 'POST',
      headers: authJson(token),
      body: JSON.stringify({ caption, mediaUrl, clientRequestId }),
    },
    signal
  );
  return PostSchema.parse(await readJson(res));
}

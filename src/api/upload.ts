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

const authJson = (token: string) => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${token}`,
});

export async function requestSignature(
  file: File,
  token: string
): Promise<SignedUpload> {
  const res = await fetch(`${API_URL}/api/v2/media/sign`, {
    method: 'POST',
    headers: authJson(token),
    body: JSON.stringify({ mimeType: file.type, size: file.size }),
  });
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
      settle(() => reject(new Error('Network error during upload')));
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
  token: string
): Promise<Post> {
  const res = await fetch(`${API_URL}/api/v2/posts`, {
    method: 'POST',
    headers: authJson(token),
    body: JSON.stringify({ caption, mediaUrl, clientRequestId }),
  });
  return PostSchema.parse(await readJson(res));
}

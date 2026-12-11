import { PostSchema, type Post } from '../types/post.ts';

export const API_URL = import.meta.env.VITE_API_URL ?? '';

/** Reads a JSON body and throws with the server's message on non-2xx. */
export async function readJson(res: Response): Promise<unknown> {
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      body && typeof body === 'object' && 'error' in body
        ? String(body.error)
        : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return body;
}

export async function fetchPosts(signal?: AbortSignal): Promise<Post[]> {
  const res = await fetch(`${API_URL}/api/v2/posts`, { signal });
  return PostSchema.array().parse(await readJson(res));
}

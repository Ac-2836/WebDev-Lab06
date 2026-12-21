import { auth } from '../lib/firebase.ts';

const API_URL = import.meta.env.VITE_API_URL ?? '';

async function request(path: string, init: RequestInit = {}, withToken = false) {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('content-type', 'application/json');
  if (withToken) {
    const user = auth.currentUser;
    if (!user) throw new Error('Sign in first');
    headers.set('authorization', `Bearer ${await user.getIdToken()}`);
  }
  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = (body as { error?: unknown } | null)?.error;
    throw new Error(typeof message === 'string' ? message : `HTTP ${res.status}`);
  }
  return body;
}

// Raw JSON: callers parse it with the Zod schemas in ./schemas.ts.
export const fetchReels = (signal?: AbortSignal) => request('/api/reels', { signal });

export const fetchReel = (id: string, signal?: AbortSignal) =>
  request(`/api/reels/${encodeURIComponent(id)}`, { signal });

export const signPetition = (reelId: string) =>
  request(`/api/reels/${encodeURIComponent(reelId)}/petition`, { method: 'POST' }, true);

export const fetchMatches = (signal?: AbortSignal) => request('/api/matches', { signal });

export const fetchReactions = (signal?: AbortSignal) => request('/api/reactions', { signal });

export const postReaction = (body: { text: string; clientRequestId: string; mediaUrl?: string }) =>
  request('/api/reactions', { method: 'POST', body: JSON.stringify(body) }, true);

export const signMedia = (file: { type: string; size: number }) =>
  request(
    '/api/media/sign',
    { method: 'POST', body: JSON.stringify({ contentType: file.type, size: file.size }) },
    true
  );

/** Direct PUT to the bucket with the presigned URL: no API in between. */
export async function uploadMedia(uploadUrl: string, file: File) {
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'content-type': file.type },
    body: file,
  });
  if (!res.ok) throw new Error(`Upload failed: HTTP ${res.status}`);
}

import { z } from 'zod';
import { API_URL, readJson } from './posts.ts';

const MeSchema = z.object({ uid: z.string(), roles: z.array(z.string()) });

/** The caller's roles, from PostgreSQL (A2); never read from the token. */
export async function fetchMyRoles(token: string, signal?: AbortSignal): Promise<string[]> {
  const res = await fetch(`${API_URL}/api/v2/me`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  return MeSchema.parse(await readJson(res)).roles;
}

/** Moderator removal; the server logs it before the post goes. */
export async function removePost(id: string, reason: string, token: string): Promise<void> {
  const res = await fetch(`${API_URL}/api/v2/posts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ reason }),
  });
  await readJson(res);
}

import { MatchSchema, type Match } from '../types/match.ts';
import { API_URL, readJson } from './posts.ts';

export async function fetchMatches(signal?: AbortSignal): Promise<Match[]> {
  const res = await fetch(`${API_URL}/api/v2/mandan/matches`, { signal });
  return MatchSchema.array().parse(await readJson(res));
}

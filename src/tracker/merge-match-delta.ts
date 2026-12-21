import { MatchSchema, type Match } from '../types/match.ts';

/** Adds or replaces one Pusher match delta by _id; ignores invalid data. */
export function mergeMatchDelta(prev: Match[], rawDoc: unknown): Match[] {
  const parsed = MatchSchema.safeParse(rawDoc);
  if (!parsed.success) return prev;
  return [parsed.data, ...prev.filter((m) => m._id !== parsed.data._id)];
}

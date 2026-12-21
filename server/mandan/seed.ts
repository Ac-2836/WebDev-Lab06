import { Match } from './model.ts';
import { SEED_SCORES, seasonFrom } from './season.ts';

// Fictional season; runs on start and only fills an empty collection.
export async function seedMatches() {
  if ((await Match.estimatedDocumentCount()) > 0) return;
  await Match.insertMany(seasonFrom(SEED_SCORES));
}

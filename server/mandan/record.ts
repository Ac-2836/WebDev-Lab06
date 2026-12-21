// npm run mandan:record -- <goalsFor> <goalsAgainst>
// Plays the next matchday of the fictional season on top of the latest
// table and inserts it; the change stream broadcasts it to open pages.
import mongoose from 'mongoose';
import { connectMongo } from '../db-connect.ts';
import { Match } from './model.ts';
import { emptyTable, playMatchday, type Row } from './season.ts';

const [goalsFor, goalsAgainst] = process.argv.slice(2).map(Number);
if (
  goalsFor === undefined ||
  goalsAgainst === undefined ||
  ![goalsFor, goalsAgainst].every((n) => Number.isInteger(n) && n >= 0 && n < 20)
) {
  console.error('Usage: npm run mandan:record -- <goalsFor> <goalsAgainst>');
  process.exit(1);
}

await connectMongo(process.env.MONGODB_URI);
const last = await Match.findOne().sort({ matchday: -1 }).lean<{ matchday: number; table: Row[] }>();
const day = playMatchday(last?.table ?? emptyTable(), (last?.matchday ?? 0) + 1, goalsFor, goalsAgainst);
await Match.create(day);
console.error(
  `Recorded matchday ${day.matchday}: Man Dan FC ${goalsFor}-${goalsAgainst} ${day.opponent}`
);
await mongoose.disconnect();

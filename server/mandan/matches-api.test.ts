// @vitest-environment node
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MatchSchema } from '../../src/types/match.ts';
import { createApp } from '../app.ts';
import { connectMongo } from '../db-connect.ts';
import { Match } from './model.ts';
import { createMandanRouter } from './routes.ts';
import { seedMatches } from './seed.ts';

// Contract (slide 21, project-rules section 10):
//   GET /api/v2/mandan/matches  200, every match newest first by date,
//       each matching the client MatchSchema (string _id, ISO date,
//       table rows, reactions with string _id).
//   No public write route: POST / PUT / DELETE answer 404 and write
//       nothing; new matches come from `npm run mandan:record`.
//   seedMatches() fills an empty collection with a fictional season and
//       does nothing on later runs.

let server: Server;
let base: string;

beforeAll(async () => {
  await connectMongo(process.env.MONGODB_URI, { dbName: 'lab6_test_mandan' });
  await Match.init();
  await Match.deleteMany({});
  await seedMatches();
  const app = createApp({
    clientOrigin: 'http://localhost:5175',
    routers: [createMandanRouter()],
  });
  server = app.listen(0);
  await once(server, 'listening');
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.close();
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const URL_PATH = '/api/v2/mandan/matches';

describe('man dan fc matches api', () => {
  it('lists every match newest first in the client schema', async () => {
    const res = await fetch(`${base}${URL_PATH}`);
    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    const matches = MatchSchema.array().parse(body);
    expect(matches.length).toBe(await Match.countDocuments());
    expect(matches.length).toBeGreaterThan(3);
    const dates = matches.map((m) => m.date);
    expect(dates).toEqual(dates.toSorted().reverse());
    expect(matches[0]?.table.some((r) => r.team === 'Man Dan FC')).toBe(true);
  });

  it('seeds only once', async () => {
    const before = await Match.countDocuments();
    await seedMatches();
    expect(await Match.countDocuments()).toBe(before);
  });

  it.each(['POST', 'PUT', 'DELETE'])('has no public %s route', async (method) => {
    const before = await Match.countDocuments();
    const res = await fetch(`${base}${URL_PATH}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: method === 'DELETE' ? undefined : JSON.stringify({ opponent: 'x' }),
    });
    expect(res.status).toBe(404);
    expect(await Match.countDocuments()).toBe(before);
  });
});

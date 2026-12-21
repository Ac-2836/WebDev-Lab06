import { Router } from 'express';
import { Match } from './model.ts';

// Read-only: new matches come from `npm run mandan:record`, never the web.
export function createMandanRouter() {
  const router = Router();
  router.get('/api/v2/mandan/matches', async (_req, res) => {
    const matches = await Match.find()
      .sort({ date: -1 })
      .select('-__v')
      .lean();
    res.json(matches);
  });
  return router;
}

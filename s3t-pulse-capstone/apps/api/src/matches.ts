import { Router } from 'express';
import { Match } from './models.ts';

export function createMatchesRouter() {
  const router = Router();
  router.get('/api/matches', async (_req, res) => {
    res.json(await Match.find().sort({ date: -1 }).select('-__v').lean());
  });
  return router;
}

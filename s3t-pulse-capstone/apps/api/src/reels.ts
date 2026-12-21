import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { createTokenGuard, requireUser, type VerifyToken } from './auth.ts';
import { isDuplicateKey, Reel, Signature } from './models.ts';

export function createReelsRouter(verifyToken: VerifyToken) {
  const router = Router();
  const guard = createTokenGuard(verifyToken);

  router.get('/api/reels', async (_req, res) => {
    res.json(await Reel.find().sort({ createdAt: -1 }).select('-__v').lean());
  });

  router.get('/api/reels/:id', async (req, res) => {
    if (!isValidObjectId(req.params.id)) {
      res.status(400).json({ error: 'Invalid reel id' });
      return;
    }
    const reel = await Reel.findById(req.params.id).select('-__v').lean();
    if (!reel) {
      res.status(404).json({ error: 'Reel not found' });
      return;
    }
    res.json(reel);
  });

  router.post('/api/reels/:id/petition', guard, async (req, res) => {
    const { uid } = requireUser(req.user);
    const reelId = req.params.id;
    if (!isValidObjectId(reelId)) {
      res.status(400).json({ error: 'Invalid reel id' });
      return;
    }
    if (!(await Reel.exists({ _id: reelId }))) {
      res.status(404).json({ error: 'Reel not found' });
      return;
    }
    try {
      // The unique { reelId, uid } index decides who signed first.
      await Signature.create({ reelId, uid });
    } catch (err) {
      if (!isDuplicateKey(err)) throw err;
      const reel = await Reel.findById(reelId, 'petitionCount').lean();
      res.status(200).json({ status: 'ALREADY', petitionCount: reel?.petitionCount ?? 0 });
      return;
    }
    // Atomic increment: concurrent signers never overwrite each other.
    const reel = await Reel.findByIdAndUpdate(
      reelId,
      { $inc: { petitionCount: 1 } },
      { new: true, projection: 'petitionCount' }
    ).lean();
    res.status(201).json({ status: 'SIGNED', petitionCount: reel?.petitionCount ?? 0 });
  });

  return router;
}

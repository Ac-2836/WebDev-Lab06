import { Router } from 'express';
import { z } from 'zod';
import { createTokenGuard, requireUser, type VerifyToken } from './auth.ts';
import { detectImageType } from './magic-bytes.ts';
import { isDuplicateKey, Reaction } from './models.ts';
import type { Storage } from './storage.ts';

export const REACTION_LIMIT = 30;
const SNIFF_BYTES = 12;

const ReactionBodySchema = z.object({
  text: z.string().trim().min(1).max(280),
  clientRequestId: z.uuid(),
  mediaUrl: z.url().optional(),
});

const PUBLIC_FIELDS = '-__v -authorUid';

interface ReactionsDeps {
  verifyToken: VerifyToken;
  media: Pick<Storage, 'readHead' | 'remove'>;
  mediaBaseUrl: string;
}

export function createReactionsRouter({ verifyToken, media, mediaBaseUrl }: ReactionsDeps) {
  const router = Router();
  const guard = createTokenGuard(verifyToken);

  router.get('/api/reactions', async (_req, res) => {
    res.json(
      await Reaction.find()
        .sort({ createdAt: -1 })
        .limit(REACTION_LIMIT)
        .select(PUBLIC_FIELDS)
        .lean()
    );
  });

  router.post('/api/reactions', guard, async (req, res) => {
    const user = requireUser(req.user);
    // Whitelisted fields only; a ZodError becomes 400.
    const { text, clientRequestId, mediaUrl } = ReactionBodySchema.parse(req.body);
    const findSaved = () =>
      Reaction.findOne({ authorUid: user.uid, clientRequestId }).select(PUBLIC_FIELDS).lean();

    // A repeat of the same request: answer with what was saved, read nothing.
    const saved = await findSaved();
    if (saved) {
      res.status(200).json(saved);
      return;
    }

    if (mediaUrl) {
      const prefix = `${mediaBaseUrl}/reactions/${user.uid}/`;
      if (!mediaUrl.startsWith(prefix)) {
        res.status(403).json({ error: 'mediaUrl must be one of your own uploads' });
        return;
      }
      const key = mediaUrl.slice(mediaBaseUrl.length + 1);
      const object = await media.readHead(key, SNIFF_BYTES);
      if (!object) {
        res.status(422).json({ error: 'Uploaded file not found' });
        return;
      }
      const type = detectImageType(object.head);
      if (!type || type !== object.contentType) {
        await media.remove(key);
        res.status(422).json({ error: 'Uploaded file is not a JPEG, PNG or WebP image' });
        return;
      }
    }

    try {
      const created = await Reaction.create({
        authorUid: user.uid,
        author: user.name ?? user.email ?? 'Fan',
        text,
        clientRequestId,
        ...(mediaUrl ? { mediaUrl } : {}),
      });
      const { authorUid: _uid, __v: _v, ...reaction } = created.toObject();
      res.status(201).json(reaction);
    } catch (err) {
      if (!isDuplicateKey(err)) throw err;
      res.status(200).json(await findSaved());
    }
  });

  return router;
}

import { Router } from 'express';
import { z } from 'zod';
import {
  createTokenGuard,
  requireUser,
  type VerifyToken,
} from '../middleware/verify-firebase-token.ts';
import { detectImageType } from '../media/magic-bytes.ts';
import type { Storage } from '../media/storage.ts';
import { Post } from './model.ts';

export const FEED_LIMIT = 20;
// Longest signature checked: RIFF <size> WEBP.
const SNIFF_BYTES = 12;

interface PostsRouterDeps {
  verifyToken?: VerifyToken;
  cdnBaseUrl: string;
  media: Pick<Storage, 'readHead' | 'remove'>;
}

export function createPostsRouter({ verifyToken, cdnBaseUrl, media }: PostsRouterDeps) {
  const router = Router();
  const verifyFirebaseToken = createTokenGuard(verifyToken);
  // The trailing slash stops look-alike hosts such as `${cdn}-evil/...`.
  const cdnPrefix = `${cdnBaseUrl}/`;

  // Whitelist: only caption and mediaUrl are read from the body.
  const CreatePostSchema = z.object({
    clientRequestId: z.string().uuid(),
    caption: z.string().trim().min(1).max(500),
    mediaUrl: z
      .string()
      .url()
      .refine((url) => url.startsWith(cdnPrefix), {
        message: 'mediaUrl must point at the media CDN',
      }),
  });

  router.get('/api/v2/posts', async (_req, res) => {
    const posts = await Post.find()
      .sort({ createdAt: -1 })
      .limit(FEED_LIMIT)
      .lean();
    res.json(posts);
  });

  router.post('/api/v2/posts', verifyFirebaseToken, async (req, res) => {
    const { caption, mediaUrl, clientRequestId } = CreatePostSchema.parse(req.body);
    const user = requireUser(req.user);
    const findSaved = () =>
      Post.findOne({ authorUid: user.uid, clientRequestId }).lean();

    // Slide 36: a retry of a request that was already saved gets that post.
    const saved = await findSaved();
    if (saved) {
      res.status(200).json(saved);
      return;
    }

    // Slide 39: the file went straight to the bucket, so sniff it here.
    const key = mediaUrl.slice(cdnPrefix.length);
    if (!key.startsWith(`evidence/${user.uid}/`)) {
      res.status(403).json({ error: 'mediaUrl must be one of your own uploads' });
      return;
    }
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

    try {
      const post = await Post.create({
        authorUid: user.uid,
        username: user.name ?? user.email ?? 'Ẩn danh',
        caption,
        mediaUrl,
        clientRequestId,
      });
      res.status(201).json(post);
    } catch (err) {
      // A concurrent repeat won the unique index: answer with its post.
      if ((err as { code?: number }).code !== 11000) throw err;
      res.status(200).json(await findSaved());
    }
  });

  return router;
}

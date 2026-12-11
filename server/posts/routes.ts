import { Router } from 'express';
import { z } from 'zod';
import {
  createTokenGuard,
  requireUser,
  type VerifyToken,
} from '../middleware/verify-firebase-token.ts';
import { Post } from './model.ts';

export const FEED_LIMIT = 20;

interface PostsRouterDeps {
  verifyToken?: VerifyToken;
  cdnBaseUrl: string;
}

export function createPostsRouter({ verifyToken, cdnBaseUrl }: PostsRouterDeps) {
  const router = Router();
  const verifyFirebaseToken = createTokenGuard(verifyToken);
  // The trailing slash stops look-alike hosts such as `${cdn}-evil/...`.
  const cdnPrefix = `${cdnBaseUrl}/`;

  // Whitelist: only caption and mediaUrl are read from the body.
  const CreatePostSchema = z.object({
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
    const { caption, mediaUrl } = CreatePostSchema.parse(req.body);
    const user = requireUser(req.user);
    const post = await Post.create({
      authorUid: user.uid,
      username: user.name ?? user.email ?? 'Ẩn danh',
      caption,
      mediaUrl,
    });
    res.status(201).json(post);
  });

  return router;
}

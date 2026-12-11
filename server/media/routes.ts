import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  createTokenGuard,
  requireUser,
  type VerifyToken,
} from '../middleware/verify-firebase-token.ts';
import { SIGN_TTL_SECONDS, type Storage } from './storage.ts';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

// Slide 25 schema, tightened: size must be a whole, non-zero byte count.
export const SignRequestSchema = z.object({
  mimeType: z.enum(ALLOWED_MIME_TYPES),
  size: z.number().int().min(1).max(MAX_UPLOAD_BYTES),
});

interface MediaRouterDeps {
  verifyToken?: VerifyToken;
  storage: Storage;
}

export function createMediaRouter({ verifyToken, storage }: MediaRouterDeps) {
  const router = Router();
  const verifyFirebaseToken = createTokenGuard(verifyToken);

  router.post('/api/v2/media/sign', verifyFirebaseToken, async (req, res) => {
    // A ZodError reaches the error middleware, which answers 400.
    const { mimeType, size } = SignRequestSchema.parse(req.body);
    const { uid } = requireUser(req.user);
    const ext = mimeType.split('/')[1];
    const key = `evidence/${uid}/${Date.now()}-${randomUUID()}.${ext}`;
    const uploadUrl = await storage.signUpload({ key, mimeType, size });
    res.json({
      uploadUrl,
      publicUrl: storage.publicUrl(key),
      expiresIn: SIGN_TTL_SECONDS,
    });
  });

  return router;
}

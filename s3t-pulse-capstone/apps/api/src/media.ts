import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { createTokenGuard, requireUser, type VerifyToken } from './auth.ts';
import { SIGN_TTL_SECONDS, type Storage } from './storage.ts';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const SignBodySchema = z.object({
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  size: z.number().int().min(1).max(MAX_UPLOAD_BYTES),
});

// The browser PUTs the file straight to the bucket: no media byte passes
// through this server.
export function createMediaRouter(
  verifyToken: VerifyToken,
  storage: Pick<Storage, 'signUpload' | 'publicUrl'>
) {
  const router = Router();
  router.post('/api/media/sign', createTokenGuard(verifyToken), async (req, res) => {
    const { contentType, size } = SignBodySchema.parse(req.body);
    const { uid } = requireUser(req.user);
    const key = `reactions/${uid}/${randomUUID()}.${contentType.split('/')[1]}`;
    res.json({
      uploadUrl: await storage.signUpload({ key, contentType, size }),
      publicUrl: storage.publicUrl(key),
      expiresIn: SIGN_TTL_SECONDS,
    });
  });
  return router;
}

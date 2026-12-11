import { randomUUID } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import {
  createTokenGuard,
  requireUser,
  type VerifyToken,
} from '../middleware/verify-firebase-token.ts';
import { detectImageType } from './magic-bytes.ts';
import { ALLOWED_MIME_TYPES, MAX_UPLOAD_BYTES } from './routes.ts';
import type { Storage } from './storage.ts';

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const httpError = (status: number, message: string) =>
  Object.assign(new Error(message), { status });

// multer >= 2.3.0 (GHSA-qvfw-j98x-7q72): memory storage for small avatars
// only, hard size and count limits, synchronous MIME pre-filter.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter(_req, file, cb) {
    if ((ALLOWED_MIME_TYPES as readonly string[]).includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(httpError(400, 'Only JPEG, PNG or WebP images are accepted'));
    }
  },
});

// Maps multer's own errors to HTTP codes before the generic error handler.
const receiveAvatar: RequestHandler = (req, res, next) => {
  upload.single('avatar')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      next(
        err.code === 'LIMIT_FILE_SIZE'
          ? httpError(413, 'Avatar exceeds 5 MiB')
          : httpError(400, err.message)
      );
      return;
    }
    next(err);
  });
};

interface AvatarRouterDeps {
  verifyToken?: VerifyToken;
  storage: Pick<Storage, 'putObject' | 'publicUrl'>;
}

export function createAvatarRouter({ verifyToken, storage }: AvatarRouterDeps) {
  const router = Router();

  router.post(
    '/api/v2/media/avatar',
    createTokenGuard(verifyToken),
    receiveAvatar,
    async (req, res) => {
      const { uid } = requireUser(req.user);
      const file = req.file;
      if (!file) throw httpError(400, 'Missing avatar file');
      // The declared MIME type must match the bytes actually received.
      if (detectImageType(file.buffer) !== file.mimetype) {
        throw httpError(400, 'File content does not match its image type');
      }
      const key = `avatars/${uid}/${randomUUID()}.${EXTENSIONS[file.mimetype]}`;
      await storage.putObject(key, file.buffer, file.mimetype);
      res.status(201).json({ url: storage.publicUrl(key) });
    }
  );

  return router;
}

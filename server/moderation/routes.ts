import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import {
  createTokenGuard,
  requireUser,
  type VerifyToken,
} from '../middleware/verify-firebase-token.ts';
import { Post } from '../posts/model.ts';
import type { Rbac } from '../rbac/rbac.ts';
import type { AuditLog } from './audit.ts';

interface ModerationRouterDeps {
  verifyToken?: VerifyToken;
  rbac: Rbac;
  audit: AuditLog;
}

const MODERATOR_ROLES = new Set(['moderator', 'admin']);
const OBJECT_ID = /^[0-9a-f]{24}$/i;
const RemoveSchema = z.object({ reason: z.string().trim().min(1).max(300) });
const AuditQuerySchema = z.object({ targetId: z.string().min(1).max(100) });

const httpError = (status: number, message: string) =>
  Object.assign(new Error(message), { status });

export function createModerationRouter({ verifyToken, rbac, audit }: ModerationRouterDeps) {
  const router = Router();
  const verifyFirebaseToken = createTokenGuard(verifyToken);

  // Roles come from PostgreSQL on every call, never from the token.
  const requireModerator: RequestHandler = async (req, res, next) => {
    const roles = await rbac.rolesOf(requireUser(req.user).uid);
    if (!roles.some((role) => MODERATOR_ROLES.has(role))) {
      res.status(403).json({ error: 'Moderator role required' });
      return;
    }
    next();
  };

  router.get('/api/v2/me', verifyFirebaseToken, async (req, res) => {
    const user = requireUser(req.user);
    await rbac.ensureUser(user.uid, user.email);
    res.json({ uid: user.uid, roles: await rbac.rolesOf(user.uid) });
  });

  router.delete(
    '/api/v2/posts/:id',
    verifyFirebaseToken,
    requireModerator,
    async (req, res) => {
      const id = String(req.params.id);
      if (!OBJECT_ID.test(id)) throw httpError(400, 'Invalid post id');
      const { reason } = RemoveSchema.parse(req.body ?? {});
      const post = await Post.findById(id).lean();
      if (!post) throw httpError(404, 'Post not found');

      // The audit row and the MongoDB delete commit together or not at all;
      // a moderator who lost a race deletes nothing and rolls the row back.
      await audit.record(
        {
          action: 'remove_post',
          targetId: id,
          actorUid: requireUser(req.user).uid,
          reason,
          snapshot: {
            authorUid: post.authorUid,
            username: post.username,
            caption: post.caption,
            mediaUrl: post.mediaUrl,
            createdAt: post.createdAt?.toISOString(),
          },
        },
        async () => {
          const { deletedCount } = await Post.deleteOne({ _id: id });
          if (deletedCount !== 1) throw httpError(404, 'Post not found');
        }
      );
      res.json({ removed: id });
    }
  );

  router.get(
    '/api/v2/moderation/audit',
    verifyFirebaseToken,
    requireModerator,
    async (req, res) => {
      const { targetId } = AuditQuerySchema.parse(req.query);
      res.json(await audit.forTarget(targetId));
    }
  );

  return router;
}

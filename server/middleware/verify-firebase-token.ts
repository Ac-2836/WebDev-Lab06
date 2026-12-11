import type { RequestHandler } from 'express';
import { getAuth } from 'firebase-admin/auth';

export interface AuthUser {
  uid: string;
  name?: string;
  email?: string;
}

export type VerifyToken = (token: string) => Promise<AuthUser>;

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

// Default verifier: firebase-admin checks signature, expiry and project.
// FIREBASE_AUTH_EMULATOR_HOST makes it accept Auth Emulator tokens in dev.
export const verifyWithFirebase: VerifyToken = (token) =>
  getAuth().verifyIdToken(token);

// Runs before any storage or database work: no valid token, no write.
export function createTokenGuard(
  verifyToken: VerifyToken = verifyWithFirebase
): RequestHandler {
  return async function verifyFirebaseToken(req, res, next) {
    const authHeader = req.headers.authorization ?? '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing token' });
      return;
    }
    try {
      req.user = await verifyToken(authHeader.slice('Bearer '.length));
    } catch {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    next();
  };
}

/** The verified user; only call after the token guard. */
export function requireUser(user: AuthUser | undefined): AuthUser {
  if (!user) throw Object.assign(new Error('Unauthorized'), { status: 401 });
  return user;
}

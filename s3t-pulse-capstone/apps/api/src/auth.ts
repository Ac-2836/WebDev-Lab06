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

// firebase-admin checks signature, expiry and project; with
// FIREBASE_AUTH_EMULATOR_HOST it accepts Auth Emulator tokens.
export const verifyWithFirebase: VerifyToken = (token) =>
  getAuth().verifyIdToken(token);

// Runs before any database or storage work: no valid token, no write.
export function createTokenGuard(verifyToken: VerifyToken): RequestHandler {
  return async (req, res, next) => {
    const header = req.headers.authorization ?? '';
    if (!header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing token' });
      return;
    }
    try {
      req.user = await verifyToken(header.slice('Bearer '.length));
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

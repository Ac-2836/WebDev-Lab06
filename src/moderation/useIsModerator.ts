import { useEffect, useState } from 'react';
import { fetchMyRoles } from '../api/moderation.ts';
import { auth } from '../lib/firebase.ts';

const MODERATOR_ROLES = new Set(['moderator', 'admin']);

// Only hides or shows the remove buttons; the server checks the role again.
export function useIsModerator(signedIn: boolean): boolean {
  const [roles, setRoles] = useState<string[]>([]);

  useEffect(() => {
    const user = auth.currentUser;
    if (!signedIn || !user) return;
    const controller = new AbortController();
    user
      .getIdToken()
      .then((token) => fetchMyRoles(token, controller.signal))
      .then(setRoles)
      .catch(() => setRoles([]));
    return () => controller.abort();
  }, [signedIn]);

  return signedIn && roles.some((role) => MODERATOR_ROLES.has(role));
}

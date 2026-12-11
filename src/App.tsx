import { useState } from 'react';
import { signOut } from 'firebase/auth';
import { AuthDialog } from './auth/AuthDialog.tsx';
import { useAuthUser } from './auth/useAuthUser.ts';
import { auth } from './lib/firebase.ts';

export function App() {
  const user = useAuthUser();
  const [authOpen, setAuthOpen] = useState(false);

  return (
    <>
      <header>
        <p>Lab 06</p>
        {user ? (
          <>
            <span>{user.displayName ?? user.email}</span>
            <button type='button' onClick={() => void signOut(auth)}>
              Đăng xuất
            </button>
          </>
        ) : (
          <button
            type='button'
            onClick={() => setAuthOpen(true)}
            disabled={user === undefined}
          >
            Đăng nhập
          </button>
        )}
      </header>
      <main>
        <h1>Lab 06</h1>
      </main>
      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  );
}

import { useEffect } from 'react';
import { signOut } from 'firebase/auth';
import { NavLink, Outlet } from 'react-router';
import { WebMcpBridge } from '../agent/WebMcpBridge.tsx';
import { AuthDialog } from '../auth/AuthDialog.tsx';
import { useAuthUser } from '../auth/useAuthUser.ts';
import { auth } from '../lib/firebase.ts';
import { usePulseDispatch, usePulseState } from '../state/PulseProvider.tsx';
import styles from './Layout.module.css';

const MAIN_ID = 'main';

export function Layout() {
  const { theme, signInOpen } = usePulseState();
  const dispatch = usePulseDispatch();
  const user = useAuthUser();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  return (
    <div className={styles.shell}>
      <a className={styles.skip} href={`#${MAIN_ID}`}>
        Skip to content
      </a>
      <header className={styles.header}>
        <p className={styles.brand}>S3T Pulse</p>
        <nav aria-label='Main'>
          <ul className={styles.nav}>
            <li>
              <NavLink to='/' end>
                Handcam reels
              </NavLink>
            </li>
            <li>
              <NavLink to='/tracker'>Crisis tracker</NavLink>
            </li>
          </ul>
        </nav>
        <button
          type='button'
          className={styles.theme}
          aria-pressed={theme === 'dark'}
          onClick={() => dispatch({ type: 'toggle-theme' })}
        >
          Dark theme
        </button>
        {user ? (
          <button type='button' onClick={() => signOut(auth)}>
            Sign out {user.displayName ?? user.email}
          </button>
        ) : (
          <button type='button' onClick={() => dispatch({ type: 'open-sign-in' })}>
            Sign in
          </button>
        )}
      </header>
      <WebMcpBridge />
      <AuthDialog open={signInOpen} onClose={() => dispatch({ type: 'close-sign-in' })} />
      <main id={MAIN_ID} tabIndex={-1} className={styles.main}>
        <Outlet />
      </main>
      <footer className={styles.footer}>
        <p>
          Tình huống luyện tập hư cấu (Lab 6 capstone): người, đội bóng, tỉ số
          và bằng chứng đều không có thật.
        </p>
      </footer>
    </div>
  );
}

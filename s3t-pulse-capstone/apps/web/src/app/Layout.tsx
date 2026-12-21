import { useEffect } from 'react';
import { NavLink, Outlet } from 'react-router';
import { usePulseDispatch, usePulseState } from '../state/PulseProvider.tsx';
import styles from './Layout.module.css';

const MAIN_ID = 'main';

export function Layout() {
  const { theme } = usePulseState();
  const dispatch = usePulseDispatch();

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
      </header>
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

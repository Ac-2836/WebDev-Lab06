import { useState } from 'react';
import { signOut } from 'firebase/auth';
import { AuthDialog } from './auth/AuthDialog.tsx';
import { useAuthUser } from './auth/useAuthUser.ts';
import { FeedLoader } from './components/FeedLoader.tsx';
import styles from './components/Feed.module.css';
import { auth } from './lib/firebase.ts';
import { TrackerView } from './tracker/TrackerView.tsx';

// Each view has its own URL; an unknown value falls back to the feed.
const view =
  new URLSearchParams(window.location.search).get('view') === 'tracker'
    ? 'tracker'
    : 'feed';

export function App() {
  const user = useAuthUser();
  const [authOpen, setAuthOpen] = useState(false);

  return (
    <>
      <header className='site-header'>
        <p>Lab 06 · #JusticeForHimassTanVuu</p>
        <nav aria-label='Trang' className='site-nav'>
          <a href='/' aria-current={view === 'feed' ? 'page' : undefined}>
            Bảng tin
          </a>
          <a
            href='/?view=tracker'
            aria-current={view === 'tracker' ? 'page' : undefined}
          >
            Man Dan FC
          </a>
        </nav>
        {user ? (
          <div className='site-user'>
            <span>{user.displayName ?? user.email}</span>
            <button type='button' onClick={() => void signOut(auth)}>
              Đăng xuất
            </button>
          </div>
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
        {view === 'tracker' ? (
          <TrackerView />
        ) : (
          <>
            <h1>Bảng tin bằng chứng cộng đồng</h1>
            <p className='notice'>
              Tình huống luyện tập hư cấu: mọi tên, thời điểm và sự kiện về
              Himass và TanVuu trên trang này đều do bài lab đặt ra.
            </p>
            <div className={styles.layout}>
              <FeedLoader signedIn={Boolean(user)} />
            </div>
          </>
        )}
      </main>
      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  );
}

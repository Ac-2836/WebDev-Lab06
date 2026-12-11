import { useState } from 'react';
import { signOut } from 'firebase/auth';
import { AuthDialog } from './auth/AuthDialog.tsx';
import { useAuthUser } from './auth/useAuthUser.ts';
import { EvidenceUploadForm } from './components/EvidenceUploadForm.tsx';
import { PostStream } from './components/PostStream.tsx';
import { StoriesStrip } from './components/StoriesStrip.tsx';
import styles from './components/Feed.module.css';
import { SEED_STORIES, seedPosts } from './data/seed.ts';
import { auth } from './lib/firebase.ts';

const INITIAL_POSTS = seedPosts();

export function App() {
  const user = useAuthUser();
  const [authOpen, setAuthOpen] = useState(false);

  return (
    <>
      <header className='site-header'>
        <p>Lab 06 · #JusticeForHimassTanVuu</p>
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
        <h1>Bảng tin bằng chứng cộng đồng</h1>
        <p className='notice'>
          Tình huống luyện tập hư cấu: mọi tên, thời điểm và sự kiện về
          Himass và TanVuu trên trang này đều do bài lab đặt ra.
        </p>
        <div className={styles.layout}>
          <div className={styles.side}>
            <StoriesStrip stories={SEED_STORIES} />
            <EvidenceUploadForm signedIn={Boolean(user)} />
          </div>
          <PostStream initialPosts={INITIAL_POSTS} />
        </div>
      </main>
      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  );
}

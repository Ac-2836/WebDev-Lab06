import { useEffect, useState } from 'react';
import { fetchPosts } from '../api/posts.ts';
import type { Post } from '../types/post.ts';
import { SEED_STORIES } from '../data/seed.ts';
import { EvidenceFeed } from './EvidenceFeed.tsx';
import { EvidenceUploadForm } from './EvidenceUploadForm.tsx';
import { StoriesStrip } from './StoriesStrip.tsx';
import styles from './Feed.module.css';

type FeedState =
  | { status: 'loading' }
  | { status: 'success'; posts: Post[] }
  | { status: 'error'; message: string };

// Loads the feed once per mount; after that only Pusher deltas change it.
// shortcut: a post inserted between this fetch and the socket subscription
// is missed until reload; subscribe before fetching if that ever matters.
export function FeedLoader({ signedIn }: { signedIn: boolean }) {
  const [state, setState] = useState<FeedState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchPosts(controller.signal)
      .then((posts) => setState({ status: 'success', posts }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          status: 'error',
          message: err instanceof Error ? err.message : 'Không tải được',
        });
      });
    return () => controller.abort();
  }, [attempt]);

  if (state.status === 'success') {
    return <EvidenceFeed initialPosts={state.posts} signedIn={signedIn} />;
  }
  // Stories and the form stay usable while the feed loads or fails.
  return (
    <>
      <div className={styles.side}>
        <StoriesStrip stories={SEED_STORIES} />
        <EvidenceUploadForm signedIn={signedIn} />
      </div>
      <section className={styles.stream} aria-busy={state.status === 'loading'}>
        <h2>Bảng tin bằng chứng</h2>
        {state.status === 'loading' ? (
          <p>Đang tải bảng tin...</p>
        ) : (
          <div role='alert'>
            <p>Không tải được bảng tin: {state.message}</p>
            <button
              type='button'
              onClick={() => {
                setState({ status: 'loading' });
                setAttempt((n) => n + 1);
              }}
            >
              Thử lại
            </button>
          </div>
        )}
      </section>
    </>
  );
}

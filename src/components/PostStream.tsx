import { useId } from 'react';
import type { PendingPost, Post } from '../types/post.ts';
import { EvidencePostCard, PendingPostCard } from './EvidencePostCard.tsx';
import styles from './Feed.module.css';

interface PostStreamProps {
  posts: Post[];
  pending: PendingPost[];
}

export function PostStream({ posts, pending }: PostStreamProps) {
  const headingId = useId();

  return (
    <section className={styles.stream} aria-labelledby={headingId}>
      <h2 id={headingId}>Bảng tin bằng chứng</h2>
      {posts.length === 0 && pending.length === 0 ? (
        <p>Chưa có bài nào.</p>
      ) : (
        <ol className={styles.posts}>
          {pending.map((item) => (
            <li key={item.clientId}>
              <PendingPostCard pending={item} />
            </li>
          ))}
          {posts.map((post) => (
            <li key={post._id}>
              <EvidencePostCard post={post} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

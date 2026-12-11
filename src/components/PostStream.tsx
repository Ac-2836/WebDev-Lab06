import { useId } from 'react';
import { useSocialFeed } from '../hooks/useSocialFeed.ts';
import type { Post } from '../types/post.ts';
import { EvidencePostCard } from './EvidencePostCard.tsx';
import styles from './Feed.module.css';

interface PostStreamProps {
  initialPosts: Post[];
}

export function PostStream({ initialPosts }: PostStreamProps) {
  const headingId = useId();
  const { posts } = useSocialFeed(initialPosts);

  return (
    <section className={styles.stream} aria-labelledby={headingId}>
      <h2 id={headingId}>Bảng tin bằng chứng</h2>
      {posts.length === 0 ? (
        <p>Chưa có bài nào.</p>
      ) : (
        <ol className={styles.posts}>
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

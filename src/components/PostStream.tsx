import { useId } from 'react';
import type { PendingPost, Post } from '../types/post.ts';
import type { QueuedUpload } from '../offline/upload-queue.ts';
import { EvidencePostCard, PendingPostCard, QueuedPostCard } from './EvidencePostCard.tsx';
import styles from './Feed.module.css';

interface PostStreamProps {
  posts: Post[];
  pending: PendingPost[];
  queued?: QueuedUpload[];
  /** Set for moderators only: each post gets a remove button. */
  onRemove?: (post: Post) => void;
}

export function PostStream({ posts, pending, queued = [], onRemove }: PostStreamProps) {
  const headingId = useId();

  return (
    <section className={styles.stream} aria-labelledby={headingId}>
      <h2 id={headingId}>Bảng tin bằng chứng</h2>
      {posts.length === 0 && pending.length === 0 && queued.length === 0 ? (
        <p>Chưa có bài nào.</p>
      ) : (
        <ol className={styles.posts}>
          {queued.map((item) => (
            <li key={item.clientRequestId}>
              <QueuedPostCard item={item} />
            </li>
          ))}
          {pending.map((item) => (
            <li key={item.clientId}>
              <PendingPostCard pending={item} />
            </li>
          ))}
          {posts.map((post) => (
            <li key={post._id}>
              <EvidencePostCard post={post} onRemove={onRemove && (() => onRemove(post))} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

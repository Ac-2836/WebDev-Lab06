import { useEffect, useId, useRef, useState } from 'react';
import { Heart, Share2, ShieldCheck, Trash2 } from 'lucide-react';
import type { QueuedUpload } from '../offline/upload-queue.ts';
import type { PendingPost, Post } from '../types/post.ts';
import styles from './Feed.module.css';

export interface PostProps {
  post: Post;
  /** Moderators only (A2): opens the remove dialog. */
  onRemove?: () => void;
}

const DATE_FORMAT = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

async function sharePost(post: Post) {
  const data = { title: `Bằng chứng của ${post.username}`, url: post.mediaUrl };
  try {
    if (navigator.share) await navigator.share(data);
    else await navigator.clipboard.writeText(post.mediaUrl);
  } catch {
    // The user dismissed the share sheet; nothing to recover.
  }
}

// Like and Verify keep a stable name and expose state through aria-pressed;
// the verified state is also shown as a text badge (never colour alone).
export function EvidencePostCard({ post, onRemove }: PostProps) {
  const headingId = useId();
  const [liked, setLiked] = useState(false);
  const [verified, setVerified] = useState(false);

  return (
    <article className={styles.card} aria-labelledby={headingId}>
      <header className={styles.cardHeader}>
        <h3 id={headingId}>{post.username}</h3>
        <time dateTime={post.createdAt}>
          {DATE_FORMAT.format(new Date(post.createdAt))}
        </time>
      </header>
      <img
        className={styles.media}
        src={post.mediaUrl}
        alt={post.caption}
        loading='lazy'
        width={800}
        height={450}
      />
      <p>{post.caption}</p>
      {verified && <p className={styles.badge}>Đã xác minh</p>}
      <div className={styles.actions}>
        <button
          type='button'
          aria-pressed={liked}
          onClick={() => setLiked((v) => !v)}
        >
          <Heart aria-hidden='true' size={18} />
          Thích
        </button>
        <button
          type='button'
          aria-pressed={verified}
          onClick={() => setVerified((v) => !v)}
        >
          <ShieldCheck aria-hidden='true' size={18} />
          Xác minh
        </button>
        <button
          type='button'
          aria-label={`Chia sẻ bài của ${post.username}`}
          onClick={() => void sharePost(post)}
        >
          <Share2 aria-hidden='true' size={18} />
          Chia sẻ
        </button>
        {onRemove && (
          <button
            type='button'
            aria-label={`Gỡ bài của ${post.username}`}
            onClick={onRemove}
          >
            <Trash2 aria-hidden='true' size={18} />
            Gỡ bài
          </button>
        )}
      </div>
    </article>
  );
}

interface PendingPostCardProps {
  pending: PendingPost;
}

// Shown while a post is being published: the local preview, no actions
// (there is nothing to like, verify or share until the API saves it).
export function PendingPostCard({ pending }: PendingPostCardProps) {
  const headingId = useId();

  return (
    <article
      className={`${styles.card} ${styles.pending}`}
      aria-labelledby={headingId}
      aria-busy='true'
    >
      <header className={styles.cardHeader}>
        <h3 id={headingId}>{pending.username}</h3>
        <p className={styles.pendingNote}>Đang đăng...</p>
      </header>
      <img
        className={styles.media}
        src={pending.previewUrl}
        alt={pending.caption}
        width={800}
        height={450}
      />
      <p>{pending.caption}</p>
    </article>
  );
}

interface QueuedPostCardProps {
  item: QueuedUpload;
}

// Saved on this device after the network dropped (slide 36): the badge says
// it is not published yet; it goes out by itself when the browser is online.
export function QueuedPostCard({ item }: QueuedPostCardProps) {
  const headingId = useId();
  const imgRef = useRef<HTMLImageElement>(null);

  // The object URL is an external resource: made and revoked with the card.
  useEffect(() => {
    const url = URL.createObjectURL(item.file);
    if (imgRef.current) imgRef.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [item.file]);

  return (
    <article className={`${styles.card} ${styles.pending}`} aria-labelledby={headingId}>
      <header className={styles.cardHeader}>
        <h3 id={headingId}>{item.username}</h3>
        <p className={styles.syncBadge}>Chờ đồng bộ</p>
      </header>
      <img
        ref={imgRef}
        className={styles.media}
        alt={item.caption}
        width={800}
        height={450}
      />
      <p>{item.caption}</p>
    </article>
  );
}

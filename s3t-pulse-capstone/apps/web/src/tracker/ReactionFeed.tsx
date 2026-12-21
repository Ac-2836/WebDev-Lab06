import type { Reaction } from '../api/schemas.ts';
import styles from './Tracker.module.css';

const time = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

export function ReactionFeed({ reactions }: { reactions: Reaction[] }) {
  return (
    <ul className={styles.feed} aria-label='Fan reactions'>
      {reactions.map((r) => (
        <li key={r._id} className={styles.reaction}>
          <p className={styles.meta}>
            <strong>{r.author}</strong> <time dateTime={r.createdAt}>{time.format(new Date(r.createdAt))}</time>
          </p>
          <p className={styles.text}>{r.text}</p>
          {r.mediaUrl && (
            <img className={styles.photo} src={r.mediaUrl} alt={`Photo by ${r.author}`} loading='lazy' />
          )}
        </li>
      ))}
    </ul>
  );
}

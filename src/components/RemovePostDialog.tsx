import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { removePost } from '../api/moderation.ts';
import { auth } from '../lib/firebase.ts';
import type { Post } from '../types/post.ts';
import styles from '../auth/AuthDialog.module.css';

interface RemovePostDialogProps {
  post: Post;
  onClose: () => void;
  onRemoved: (id: string) => void;
}

// Mounted only while a removal is open. Closing goes through the native
// dialog (Escape, "Huỷ", success), so the browser returns focus.
export function RemovePostDialog({ post, onClose, onRemoved }: RemovePostDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const reasonId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get('reason') ?? '').trim();
    if (!reason) {
      setError('Nhập lý do gỡ bài.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Hãy đăng nhập lại.');
      await removePost(post._id, reason, token);
      onRemoved(post._id);
      dialogRef.current?.close();
    } catch (err) {
      setError(`Không gỡ được bài: ${(err as Error).message}`);
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      onClose={onClose}
    >
      <form className={styles.form} onSubmit={handleSubmit}>
        <h2 id={titleId}>Gỡ bài của {post.username}</h2>
        <p>{post.caption}</p>
        <div className={styles.field}>
          <label htmlFor={reasonId}>Lý do gỡ</label>
          <textarea id={reasonId} name='reason' required maxLength={300} rows={3} />
        </div>
        {error && (
          <p role='alert' className={styles.formError}>
            {error}
          </p>
        )}
        <div className={styles.actions}>
          <button type='submit' disabled={busy} aria-busy={busy}>
            Gỡ bài
          </button>
          <button type='button' onClick={() => dialogRef.current?.close()}>
            Huỷ
          </button>
        </div>
      </form>
    </dialog>
  );
}

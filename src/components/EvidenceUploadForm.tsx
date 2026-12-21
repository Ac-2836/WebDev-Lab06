import {
  startTransition,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  createPost,
  putWithProgress,
  requestSignature,
  validateUploadFile,
} from '../api/upload.ts';
import { auth } from '../lib/firebase.ts';
import type { PendingPost, Post } from '../types/post.ts';
import { MediaUpload } from './MediaUpload.tsx';
import styles from './Feed.module.css';

interface EvidenceUploadFormProps {
  signedIn: boolean;
  /** Optimistic setter; called inside the publish transition. */
  onPending?: (pending: PendingPost) => void;
  /** Receives the saved post from the 201 response. */
  onPublished?: (post: Post) => void;
}

type UploadState =
  | { status: 'idle' }
  | { status: 'uploading'; progress: number }
  | { status: 'success' }
  | { status: 'error'; message: string };

// sign -> direct PUT to object storage -> POST the CDN URL to the API.
// The whole publish runs in one transition, so the optimistic pending card
// lasts exactly as long as the publish and disappears on success or error.
export function EvidenceUploadForm({
  signedIn,
  onPending,
  onPublished,
}: EvidenceUploadFormProps) {
  const ids = { heading: useId(), caption: useId() };
  const [state, setState] = useState<UploadState>({ status: 'idle' });
  const abortRef = useRef<AbortController | null>(null);

  // Abort an upload still running when the form unmounts.
  useEffect(() => () => abortRef.current?.abort(), []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get('file');
    const caption = String(data.get('caption') ?? '').trim();

    const fileError =
      file instanceof File && file.size > 0
        ? validateUploadFile(file)
        : 'Chọn một ảnh bằng chứng.';
    if (fileError || !(file instanceof File)) {
      setState({ status: 'error', message: fileError ?? 'Chọn một ảnh.' });
      return;
    }
    if (!caption) {
      setState({ status: 'error', message: 'Nhập mô tả cho bằng chứng.' });
      return;
    }
    const user = auth.currentUser;
    if (!user) {
      setState({ status: 'error', message: 'Đăng nhập để gửi bằng chứng.' });
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const previewUrl = URL.createObjectURL(file);
    setState({ status: 'uploading', progress: 0 });
    // One id per publish: the pending card's key and the server's
    // idempotency key, so a retry can never save the post twice.
    const clientRequestId = crypto.randomUUID();
    startTransition(async () => {
      onPending?.({
        clientId: clientRequestId,
        username: user.displayName ?? user.email ?? 'Bạn',
        caption,
        previewUrl,
      });
      try {
        const token = await user.getIdToken();
        const { uploadUrl, publicUrl } = await requestSignature(
          file,
          token,
          controller.signal
        );
        await putWithProgress(
          uploadUrl,
          file,
          (progress) => setState({ status: 'uploading', progress }),
          controller.signal
        );
        const post = await createPost(
          { caption, mediaUrl: publicUrl, clientRequestId },
          token,
          controller.signal
        );
        // Updates after an await leave the transition unless wrapped again;
        // inside it they commit together with the optimistic revert, so the
        // pending card never shows next to the saved post or the alert.
        form.reset();
        startTransition(() => {
          onPublished?.(post);
          setState({ status: 'success' });
        });
      } catch (err) {
        if (controller.signal.aborted) return;
        startTransition(() =>
          setState({
            status: 'error',
            message: err instanceof Error ? err.message : 'Tải lên thất bại.',
          })
        );
      } finally {
        URL.revokeObjectURL(previewUrl);
      }
    });
  }

  const busy = state.status === 'uploading';
  const disabled = !signedIn || busy;

  return (
    <section className={styles.panel} aria-labelledby={ids.heading}>
      <h2 id={ids.heading}>Gửi bằng chứng</h2>
      <form className={styles.uploadForm} onSubmit={handleSubmit} noValidate>
        <MediaUpload
          disabled={disabled}
          progress={busy ? state.progress : null}
        />
        <div className={styles.field}>
          <label htmlFor={ids.caption}>Mô tả</label>
          <textarea
            id={ids.caption}
            name='caption'
            rows={2}
            maxLength={500}
            required
            disabled={disabled}
          />
        </div>
        <button type='submit' disabled={disabled} aria-busy={busy}>
          {busy ? 'Đang gửi...' : 'Đăng bằng chứng'}
        </button>
        {!signedIn && <p>Đăng nhập để gửi bằng chứng.</p>}
        <div aria-live='polite'>
          {state.status === 'success' && <p>Đã đăng bằng chứng.</p>}
        </div>
        {state.status === 'error' && <p role='alert'>{state.message}</p>}
      </form>
    </section>
  );
}

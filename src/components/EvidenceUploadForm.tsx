import {
  startTransition,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { NetworkError, validateUploadFile } from '../api/upload.ts';
import { auth } from '../lib/firebase.ts';
import { publishUpload } from '../offline/publish.ts';
import type { QueuedUpload } from '../offline/upload-queue.ts';
import type { PendingPost, Post } from '../types/post.ts';
import { MediaUpload } from './MediaUpload.tsx';
import styles from './Feed.module.css';

interface EvidenceUploadFormProps {
  signedIn: boolean;
  /** Optimistic setter; called inside the publish transition. */
  onPending?: (pending: PendingPost) => void;
  /** Receives the saved post from the 201 response. */
  onPublished?: (post: Post) => void;
  /** Receives a publish that lost the network (offline queue). */
  onQueued?: (item: QueuedUpload) => void;
}

type UploadState =
  | { status: 'idle' }
  | { status: 'uploading'; progress: number }
  | { status: 'success' }
  | { status: 'queued' }
  | { status: 'error'; message: string };

// sign -> direct PUT to object storage -> POST the CDN URL to the API.
// The whole publish runs in one transition, so the optimistic pending card
// lasts exactly as long as the publish and disappears on success or error.
export function EvidenceUploadForm({
  signedIn,
  onPending,
  onPublished,
  onQueued,
}: EvidenceUploadFormProps) {
  const ids = { heading: useId(), caption: useId() };
  const [state, setState] = useState<UploadState>({ status: 'idle' });
  const abortRef = useRef<AbortController | null>(null);
  // Slide 36, double submit: state disables the button only after React
  // re-renders (a microtask later), so two clicks in one task would both
  // pass. A ref blocks the second one at once.
  const inFlight = useRef(false);

  // Abort an upload still running when the form unmounts.
  useEffect(() => () => abortRef.current?.abort(), []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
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
    inFlight.current = true;
    const previewUrl = URL.createObjectURL(file);
    setState({ status: 'uploading', progress: 0 });
    // One id per publish: the pending card's key and the server's
    // idempotency key, so a retry can never save the post twice.
    const clientRequestId = crypto.randomUUID();
    const username = user.displayName ?? user.email ?? 'Bạn';
    startTransition(async () => {
      onPending?.({
        clientId: clientRequestId,
        username,
        caption,
        previewUrl,
      });
      try {
        const token = await user.getIdToken();
        const post = await publishUpload(
          { file, caption, clientRequestId },
          token,
          (progress) => setState({ status: 'uploading', progress }),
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
        if (err instanceof NetworkError) {
          // Slide 36: keep it on this device and send it when online again.
          form.reset();
          startTransition(() => {
            onQueued?.({ clientRequestId, caption, file, username, queuedAt: Date.now() });
            setState({ status: 'queued' });
          });
          return;
        }
        startTransition(() =>
          setState({
            status: 'error',
            message: err instanceof Error ? err.message : 'Tải lên thất bại.',
          })
        );
      } finally {
        inFlight.current = false;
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
          {state.status === 'queued' && (
            <p>Mất mạng: bài đã được lưu trên máy này và sẽ tự gửi khi có mạng lại.</p>
          )}
        </div>
        {state.status === 'error' && <p role='alert'>{state.message}</p>}
      </form>
    </section>
  );
}

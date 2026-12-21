import { useId, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { postReaction, signMedia, uploadMedia } from '../api/pulse-api.ts';
import { ReactionSchema, SignedUploadSchema, type Reaction } from '../api/schemas.ts';
import { useAuthUser } from '../auth/useAuthUser.ts';
import { usePulseDispatch } from '../state/PulseProvider.tsx';
import styles from './Tracker.module.css';

const TextSchema = z.string().trim().min(1).max(280);
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

type Errors = { text?: string; file?: string };

export function ReactionComposer({ onSaved }: { onSaved: (reaction: Reaction) => void }) {
  const user = useAuthUser();
  const dispatch = usePulseDispatch();
  const ids = { text: useId(), file: useId() };
  const fileRef = useRef<HTMLInputElement>(null);
  // One id per reaction until it is saved, so a retry is the same request.
  const requestId = useRef<string | null>(null);
  const inFlight = useRef(false);
  const [text, setText] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<'idle' | 'sending'>('idle');
  const [failure, setFailure] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    if (!user) {
      dispatch({ type: 'open-sign-in' });
      return;
    }
    const parsed = TextSchema.safeParse(text);
    const file = fileRef.current?.files?.[0];
    const next: Errors = {
      text: parsed.success ? undefined : 'Write 1-280 characters.',
      file:
        file && (!IMAGE_TYPES.includes(file.type) || file.size > MAX_BYTES)
          ? 'Choose a JPEG, PNG or WebP image up to 5 MB.'
          : undefined,
    };
    setErrors(next);
    if (!parsed.success || next.file) return;

    inFlight.current = true;
    setStatus('sending');
    setFailure('');
    requestId.current ??= crypto.randomUUID();
    try {
      let mediaUrl: string | undefined;
      if (file) {
        const signed = SignedUploadSchema.parse(await signMedia(file));
        await uploadMedia(signed.uploadUrl, file);
        mediaUrl = signed.publicUrl;
      }
      const saved = ReactionSchema.parse(
        await postReaction({
          text: parsed.data,
          clientRequestId: requestId.current,
          ...(mediaUrl ? { mediaUrl } : {}),
        })
      );
      onSaved(saved);
      requestId.current = null;
      setText('');
      if (fileRef.current) fileRef.current.value = '';
    } catch (err) {
      setFailure((err as Error).message);
    } finally {
      inFlight.current = false;
      setStatus('idle');
    }
  }

  return (
    <form className={styles.composer} onSubmit={handleSubmit} noValidate>
      <label htmlFor={ids.text}>Your reaction</label>
      <textarea
        id={ids.text}
        name='text'
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-invalid={errors.text ? true : undefined}
        aria-describedby={errors.text ? `${ids.text}-error` : undefined}
      />
      {errors.text && (
        <p id={`${ids.text}-error`} className={styles.error}>
          {errors.text}
        </p>
      )}
      <label htmlFor={ids.file}>Photo (optional)</label>
      <input
        ref={fileRef}
        id={ids.file}
        name='photo'
        type='file'
        accept={IMAGE_TYPES.join(',')}
        aria-invalid={errors.file ? true : undefined}
        aria-describedby={errors.file ? `${ids.file}-error` : undefined}
      />
      {errors.file && (
        <p id={`${ids.file}-error`} className={styles.error}>
          {errors.file}
        </p>
      )}
      {failure && (
        <p role='alert' className={styles.error}>
          Could not post: {failure}
        </p>
      )}
      <button type='submit' disabled={status === 'sending'} aria-busy={status === 'sending'}>
        Post reaction
      </button>
    </form>
  );
}

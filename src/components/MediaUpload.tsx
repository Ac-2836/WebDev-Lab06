import { useId, useState, type ChangeEvent } from 'react';
import { validateUploadFile } from '../api/upload.ts';
import styles from './Feed.module.css';

interface MediaUploadProps {
  disabled: boolean;
  /** 0..1 while the PUT runs, null otherwise. */
  progress: number | null;
}

// Slide 24: the file field of the signed-upload flow. Checks type and size
// as soon as a file is picked; the form re-checks on submit.
export function MediaUpload({ disabled, progress }: MediaUploadProps) {
  const ids = { file: useId(), error: useId(), progress: useId() };
  const [error, setError] = useState<string | null>(null);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    setError(file ? validateUploadFile(file) : null);
  }

  return (
    <div className={styles.field}>
      <label htmlFor={ids.file}>Ảnh bằng chứng (JPEG, PNG, WebP, tối đa 5 MB)</label>
      <input
        id={ids.file}
        name='file'
        type='file'
        accept='image/jpeg,image/png,image/webp'
        required
        disabled={disabled}
        onChange={handleChange}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? ids.error : undefined}
      />
      {error && (
        <p id={ids.error} role='alert'>
          {error}
        </p>
      )}
      {progress !== null && (
        <>
          <label htmlFor={ids.progress}>
            Đang tải lên: {Math.round(progress * 100)}%
          </label>
          <progress id={ids.progress} max={1} value={progress} />
        </>
      )}
    </div>
  );
}

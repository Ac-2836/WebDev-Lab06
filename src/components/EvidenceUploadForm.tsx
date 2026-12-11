import { useId, type FormEvent } from 'react';
import styles from './Feed.module.css';

interface EvidenceUploadFormProps {
  signedIn: boolean;
}

// Sprint 1 shell: labelled fields and submit flow; the signed upload
// pipeline is wired in Sprint 2.
export function EvidenceUploadForm({ signedIn }: EvidenceUploadFormProps) {
  const ids = { heading: useId(), file: useId(), caption: useId() };

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
  }

  return (
    <section className={styles.panel} aria-labelledby={ids.heading}>
      <h2 id={ids.heading}>Gửi bằng chứng</h2>
      <form className={styles.uploadForm} onSubmit={handleSubmit}>
        <div className={styles.field}>
          <label htmlFor={ids.file}>Ảnh bằng chứng (JPEG, PNG, WebP)</label>
          <input
            id={ids.file}
            name='file'
            type='file'
            accept='image/jpeg,image/png,image/webp'
            disabled={!signedIn}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor={ids.caption}>Mô tả</label>
          <textarea
            id={ids.caption}
            name='caption'
            rows={2}
            maxLength={500}
            disabled={!signedIn}
          />
        </div>
        <button type='submit' disabled={!signedIn}>
          Đăng bằng chứng
        </button>
        {!signedIn && <p>Đăng nhập để gửi bằng chứng.</p>}
      </form>
    </section>
  );
}

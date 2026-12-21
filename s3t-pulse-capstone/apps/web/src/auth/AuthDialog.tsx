import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { z } from 'zod';
import { auth } from '../lib/firebase.ts';
import {
  CredentialsSchema,
  RegistrationSchema,
  type Credentials,
} from './schemas.ts';
import styles from './AuthDialog.module.css';

type Mode = 'signin' | 'register';
type Status = 'idle' | 'loading' | 'error';
type FieldErrors = Partial<Record<'email' | 'password' | 'username', string>>;

interface AuthDialogProps {
  open: boolean;
  onClose: () => void;
}

const TITLES: Record<Mode, string> = {
  signin: 'Đăng nhập',
  register: 'Tạo tài khoản',
};

// Firebase error codes are mapped to one generic message so the dialog
// never reveals whether an email is registered.
function authErrorMessage(mode: Mode): string {
  return mode === 'signin'
    ? 'Email hoặc mật khẩu không đúng.'
    : 'Không tạo được tài khoản (email có thể đã được dùng).';
}

export function AuthDialog({ open, onClose }: AuthDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<Mode>('signin');
  const [status, setStatus] = useState<Status>('idle');
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const ids = {
    title: useId(),
    email: useId(),
    password: useId(),
    username: useId(),
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function switchMode(next: Mode) {
    setMode(next);
    setStatus('idle');
    setFormError('');
    setFieldErrors({});
  }

  // Every close (Escape, "Đóng", success) starts the next open fresh.
  function close() {
    dialogRef.current?.querySelector('form')?.reset();
    switchMode('signin');
    onClose();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const raw = Object.fromEntries(new FormData(event.currentTarget));
    const parsed =
      mode === 'signin'
        ? CredentialsSchema.safeParse(raw)
        : RegistrationSchema.safeParse(raw);
    if (!parsed.success) {
      const errors: Partial<Record<string, string[]>> = z.flattenError(
        parsed.error
      ).fieldErrors;
      setFieldErrors({
        email: errors.email?.[0],
        password: errors.password?.[0],
        username: errors.username?.[0],
      });
      return;
    }

    setFieldErrors({});
    setStatus('loading');
    try {
      const data: Credentials & { username?: string } = parsed.data;
      const { email, password, username } = data;
      if (username === undefined) {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        const { user } = await createUserWithEmailAndPassword(
          auth,
          email,
          password
        );
        await updateProfile(user, { displayName: username });
        // Refresh the ID token so the server sees the new `name` claim.
        await user.getIdToken(true);
      }
      setStatus('idle');
      close();
    } catch {
      setStatus('error');
      setFormError(authErrorMessage(mode));
    }
  }

  const fieldProps = (name: keyof FieldErrors) => ({
    id: ids[name],
    name,
    'aria-invalid': fieldErrors[name] ? true : undefined,
    'aria-describedby': fieldErrors[name] ? `${ids[name]}-error` : undefined,
  });

  const fieldError = (name: keyof FieldErrors) =>
    fieldErrors[name] ? (
      <p id={`${ids[name]}-error`} className={styles.fieldError}>
        {fieldErrors[name]}
      </p>
    ) : null;

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={ids.title}
      onClose={close}
    >
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <h2 id={ids.title}>{TITLES[mode]}</h2>

        {mode === 'register' && (
          <div className={styles.field}>
            <label htmlFor={ids.username}>Tên hiển thị</label>
            <input
              {...fieldProps('username')}
              autoComplete='nickname'
              required
            />
            {fieldError('username')}
          </div>
        )}

        <div className={styles.field}>
          <label htmlFor={ids.email}>Email</label>
          <input
            {...fieldProps('email')}
            type='email'
            autoComplete='email'
            required
          />
          {fieldError('email')}
        </div>

        <div className={styles.field}>
          <label htmlFor={ids.password}>Mật khẩu</label>
          <input
            {...fieldProps('password')}
            type='password'
            autoComplete={
              mode === 'signin' ? 'current-password' : 'new-password'
            }
            required
          />
          {fieldError('password')}
        </div>

        <p role='alert' className={styles.formError}>
          {status === 'error' ? formError : ''}
        </p>

        <div className={styles.actions}>
          <button type='submit' disabled={status === 'loading'}>
            {status === 'loading' ? 'Đang xử lý...' : TITLES[mode]}
          </button>
          <button type='button' onClick={close}>
            Đóng
          </button>
        </div>

        <button
          type='button'
          className={styles.switch}
          onClick={() =>
            switchMode(mode === 'signin' ? 'register' : 'signin')
          }
        >
          {mode === 'signin'
            ? 'Chưa có tài khoản? Tạo tài khoản'
            : 'Đã có tài khoản? Đăng nhập'}
        </button>
      </form>
    </dialog>
  );
}

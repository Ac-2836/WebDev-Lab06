import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CredentialsSchema, RegistrationSchema } from './schemas.ts';
import { useAuthUser } from './useAuthUser.ts';

type Listener = (user: { uid: string; displayName: string } | null) => void;

// Test double for the Firebase auth subscription (created in vi.hoisted
// because vi.mock factories run before top-level code).
const fake = vi.hoisted(() => ({
  listeners: [] as Listener[],
  unsubscribe: vi.fn(),
}));

vi.mock('../lib/firebase.ts', () => ({ auth: { name: 'fake-auth' } }));
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn((_auth: unknown, listener: Listener) => {
    fake.listeners.push(listener);
    return fake.unsubscribe;
  }),
}));

function Probe() {
  const user = useAuthUser();
  const [username, setUsername] = useState('');
  return (
    <>
      <label htmlFor='username'>Username</label>
      <input
        id='username'
        value={username}
        onChange={(e) => setUsername(e.target.value)}
      />
      <p>{user ? `signed in as ${user.displayName}` : 'signed out'}</p>
    </>
  );
}

beforeEach(() => {
  fake.listeners.length = 0;
  fake.unsubscribe.mockClear();
});
afterEach(cleanup);

describe('CredentialsSchema', () => {
  it('accepts a valid email and password', () => {
    const ok = CredentialsSchema.safeParse({
      email: 'mod@s3t.dev',
      password: 'secret12',
    });
    expect(ok.success).toBe(true);
  });

  it('rejects a bad email and a short password', () => {
    expect(
      CredentialsSchema.safeParse({ email: 'nope', password: 'secret12' })
        .success
    ).toBe(false);
    expect(
      CredentialsSchema.safeParse({ email: 'mod@s3t.dev', password: '123' })
        .success
    ).toBe(false);
  });
});

describe('RegistrationSchema', () => {
  const base = { email: 'mod@s3t.dev', password: 'secret12' };

  it('accepts a 2-30 character username', () => {
    const ok = RegistrationSchema.safeParse({ ...base, username: 'Hương' });
    expect(ok.success).toBe(true);
  });

  it('rejects a too short or too long username', () => {
    expect(
      RegistrationSchema.safeParse({ ...base, username: 'a' }).success
    ).toBe(false);
    expect(
      RegistrationSchema.safeParse({ ...base, username: 'x'.repeat(31) })
        .success
    ).toBe(false);
  });
});

describe('useAuthUser', () => {
  it('subscribes once even while the user types', () => {
    render(<Probe />);
    const input = screen.getByLabelText('Username');
    for (const value of ['H', 'Hi', 'Him', 'Hima', 'Himass']) {
      fireEvent.change(input, { target: { value } });
    }
    expect(fake.listeners).toHaveLength(1);
  });

  it('reflects the auth state pushed by Firebase', () => {
    render(<Probe />);
    expect(screen.getByText('signed out')).toBeTruthy();
    act(() => fake.listeners[0]?.({ uid: 'u1', displayName: 'TanVuu' }));
    expect(screen.getByText('signed in as TanVuu')).toBeTruthy();
  });

  it('unsubscribes on unmount', () => {
    const { unmount } = render(<Probe />);
    unmount();
    expect(fake.unsubscribe).toHaveBeenCalledTimes(1);
  });
});

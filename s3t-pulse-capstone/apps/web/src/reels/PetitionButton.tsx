import { useState } from 'react';
import { signPetition } from '../api/pulse-api.ts';
import { PetitionResultSchema } from '../api/schemas.ts';
import { useAuthUser } from '../auth/useAuthUser.ts';
import { usePulseDispatch, usePulseState } from '../state/PulseProvider.tsx';
import styles from './Reels.module.css';

type Send = { status: 'idle' | 'sending' | 'already' } | { status: 'error'; error: string };

interface PetitionButtonProps {
  reelId: string;
  onCount: (petitionCount: number) => void;
}

export function PetitionButton({ reelId, onCount }: PetitionButtonProps) {
  const user = useAuthUser();
  const dispatch = usePulseDispatch();
  const signed = usePulseState().signedReels.includes(reelId);
  const [send, setSend] = useState<Send>({ status: 'idle' });

  async function handleClick() {
    if (!user) {
      dispatch({ type: 'open-sign-in' });
      return;
    }
    setSend({ status: 'sending' });
    try {
      const result = PetitionResultSchema.parse(await signPetition(reelId));
      // The server's atomic count is the truth.
      onCount(result.petitionCount);
      dispatch({ type: 'petition-signed', reelId });
      setSend({ status: result.status === 'ALREADY' ? 'already' : 'idle' });
    } catch (err) {
      setSend({ status: 'error', error: (err as Error).message });
    }
  }

  return (
    <>
      <button
        type='button'
        onClick={handleClick}
        disabled={signed || send.status === 'sending'}
        aria-busy={send.status === 'sending'}
      >
        {signed ? 'Signed' : 'Sign petition'}
      </button>
      {send.status === 'already' && (
        <p role='status' className={styles.note}>
          You have already signed this petition.
        </p>
      )}
      {send.status === 'error' && (
        <p role='alert' className={styles.error}>
          Could not sign: {send.error}
        </p>
      )}
    </>
  );
}

import { useEffect, useState } from 'react';
import { fetchReels } from '../api/pulse-api.ts';
import { parseList, PetitionDeltaSchema, ReelSchema, type Reel } from '../api/schemas.ts';
import { usePageTitle } from '../app/usePageTitle.ts';
import { subscribePulse } from '../realtime/pulse-channel.ts';
import { ReelCard } from '../reels/ReelCard.tsx';
import styles from '../reels/Reels.module.css';

type Load = { status: 'loading' | 'ready'; reels: Reel[] } | { status: 'error'; error: string; reels: Reel[] };

export function ReelsPage() {
  usePageTitle('Handcam POV reels');
  const [load, setLoad] = useState<Load>({ status: 'loading', reels: [] });

  useEffect(() => {
    const controller = new AbortController();
    fetchReels(controller.signal)
      .then((raw) => setLoad({ status: 'ready', reels: parseList(ReelSchema, raw) }))
      .catch((err: Error) => {
        if (!controller.signal.aborted) setLoad({ status: 'error', error: err.message, reels: [] });
      });
    return () => controller.abort();
  }, []);

  const setCount = (reelId: string, petitionCount: number) =>
    setLoad((prev) => ({
      ...prev,
      reels: prev.reels.map((r) => (r._id === reelId ? { ...r, petitionCount } : r)),
    }));

  // One subscription for the feed: a delta updates one count, no refetch.
  useEffect(
    () =>
      subscribePulse('petition', (raw) => {
        const delta = PetitionDeltaSchema.safeParse(raw);
        if (delta.success) setCount(delta.data.reelId, delta.data.petitionCount);
      }),
    []
  );

  return (
    <section aria-labelledby='reels-heading' aria-busy={load.status === 'loading'}>
      <h1 id='reels-heading'>Handcam POV reels</h1>
      <p className={styles.note}>
        #JusticeForHimassTanVuu: fictional training case (ban timeline of 23 Sep 2026), not real
        records.
      </p>
      {load.status === 'error' && <p role='alert'>Could not load reels: {load.error}</p>}
      <div className={load.status === 'loading' ? `${styles.feed} ${styles.loading}` : styles.feed}>
        {load.reels.map((reel) => (
          <ReelCard key={reel._id} reel={reel} onCount={setCount} />
        ))}
        {/* Holds the first row's height while loading, so nothing shifts (CLS). */}
        {load.status === 'loading' &&
          ['a', 'b', 'c'].map((slot) => (
            <div key={slot} className={styles.reel} aria-hidden='true'>
              <div className={styles.video} />
            </div>
          ))}
      </div>
    </section>
  );
}

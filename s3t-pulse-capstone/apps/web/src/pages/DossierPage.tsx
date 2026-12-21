import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { fetchReel } from '../api/pulse-api.ts';
import { ReelSchema, type Reel } from '../api/schemas.ts';
import { usePageTitle } from '../app/usePageTitle.ts';
import { RecoilTelemetryHud } from '../reels/RecoilTelemetryHud.tsx';
import styles from '../reels/Reels.module.css';

type Load = { status: 'loading' } | { status: 'ready'; reel: Reel } | { status: 'error'; error: string };

export function DossierPage() {
  usePageTitle('Evidence dossier');
  const { id = '' } = useParams();
  const [load, setLoad] = useState<Load>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    fetchReel(id, controller.signal)
      .then((raw) => setLoad({ status: 'ready', reel: ReelSchema.parse(raw) }))
      .catch((err: Error) => {
        if (!controller.signal.aborted) setLoad({ status: 'error', error: err.message });
      });
    return () => controller.abort();
  }, [id]);

  return (
    <section aria-labelledby='dossier-heading' aria-busy={load.status === 'loading'}>
      <h1 id='dossier-heading'>Evidence dossier</h1>
      {load.status === 'error' && <p role='alert'>Could not load the dossier: {load.error}</p>}
      {load.status === 'ready' && (
        <>
          <h2>{load.reel.title}</h2>
          <p className={styles.note}>
            Player {load.reel.player}, {load.reel.zone} server, {load.reel.petitionCount} signatures
            (fictional training case).
          </p>
          <RecoilTelemetryHud reel={load.reel} />
          <h3 id='evidence-heading'>Evidence</h3>
          <ul className={styles.evidence} aria-label='Evidence'>
            {load.reel.evidence.map((item) => (
              <li key={item.label}>
                <strong>{item.label}</strong>: {item.detail} <em>(source: {item.source})</em>
              </li>
            ))}
          </ul>
        </>
      )}
      <p>
        <Link to='/'>Back to the reels</Link>
      </p>
    </section>
  );
}

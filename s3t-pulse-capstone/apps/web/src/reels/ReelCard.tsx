import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import type { Reel } from '../api/schemas.ts';
import { PetitionButton } from './PetitionButton.tsx';
import { RecoilTelemetryHud } from './RecoilTelemetryHud.tsx';
import styles from './Reels.module.css';

interface ReelCardProps {
  reel: Reel;
  onCount: (reelId: string, petitionCount: number) => void;
}

export function ReelCard({ reel, onCount }: ReelCardProps) {
  const cardRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Play when 75 % visible; pause offscreen to free the decoder.
  useEffect(() => {
    const card = cardRef.current;
    if (!card) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const video = videoRef.current;
        if (!video) return;
        if (entry?.isIntersecting) video.play().catch(() => {});
        else video.pause();
      },
      { threshold: 0.75 }
    );
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  return (
    <article ref={cardRef} className={styles.reel} aria-label={reel.title}>
      <video
        ref={videoRef}
        className={styles.video}
        src={reel.videoUrl}
        muted
        loop
        playsInline
        preload='metadata'
        aria-label={`Handcam POV video: ${reel.title}`}
      />
      <h2 className={styles.title}>{reel.title}</h2>
      <RecoilTelemetryHud reel={reel} />
      <div className={styles.actions}>
        {/* A plain live region: <output> would add a second status role. */}
        <p className={styles.count} aria-live='polite'>
          {reel.petitionCount} signatures
        </p>
        <PetitionButton reelId={reel._id} onCount={(n) => onCount(reel._id, n)} />
        <Link to={`/dossier/${reel._id}`}>Open dossier</Link>
      </div>
    </article>
  );
}

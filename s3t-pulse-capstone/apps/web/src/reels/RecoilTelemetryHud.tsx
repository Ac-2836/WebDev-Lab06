import type { Reel } from '../api/schemas.ts';
import { calcZoneDelta, telemetryBadge } from './telemetry.ts';
import styles from './Reels.module.css';

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

// Derived during render from the reel: nothing here is stored state.
export function RecoilTelemetryHud({ reel }: { reel: Reel }) {
  const badge = telemetryBadge(reel.fps);
  const delta = calcZoneDelta(reel.verticalRecoilDeg, reel.zone);
  return (
    <div className={styles.hud} role='group' aria-label={`Recoil telemetry: ${reel.title}`}>
      <p className={`${styles.badge} ${styles[badge]}`}>{badge}</p>
      <dl className={styles.metrics}>
        <dt>fps</dt>
        <dd>{reel.fps.toFixed(1)}</dd>
        <dt>Vertical recoil</dt>
        <dd>{reel.verticalRecoilDeg.toFixed(1)}°</dd>
        <dt>Sync offset</dt>
        <dd>{reel.syncOffsetMs} ms</dd>
        <dt>{reel.zone} delta</dt>
        <dd>{delta === null ? 'n/a' : `${signed(delta)}°`}</dd>
      </dl>
    </div>
  );
}

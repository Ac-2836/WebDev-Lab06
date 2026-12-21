// Fictional per-zone baseline of vertical recoil for the training case.
export const ZONE_BASELINE_DEG: Record<string, number> = { SEA: 13.5, EU: 14.8, NA: 15.2 };

const NOMINAL_FPS = 59.4; // 60 fps within 1 %
const MARGINAL_FPS = 55; // below this, audio-video sync is invalid

export type TelemetryBadge = 'NOMINAL' | 'MARGINAL' | 'DESYNC';

export function telemetryBadge(fps: number): TelemetryBadge {
  if (!Number.isFinite(fps)) return 'DESYNC';
  if (fps >= NOMINAL_FPS) return 'NOMINAL';
  if (fps >= MARGINAL_FPS) return 'MARGINAL';
  return 'DESYNC';
}

export function calcZoneDelta(verticalRecoilDeg: number, zone: string): number | null {
  const baseline = ZONE_BASELINE_DEG[zone];
  if (baseline === undefined || !Number.isFinite(verticalRecoilDeg)) return null;
  return Math.round((verticalRecoilDeg - baseline) * 10) / 10;
}

import { Match, Reaction, Reel } from './models.ts';
import { SEED_SCORES, seasonFrom } from './season.ts';

// Fictional training case (ban timeline of 23 Sep 2026), not real records.
const REELS = [
  {
    title: 'Himass handcam POV, Erangel final circle',
    player: 'himass',
    zone: 'SEA',
    fps: 59.8,
    verticalRecoilDeg: 14.2,
    syncOffsetMs: 0,
  },
  {
    title: 'TanVuu handcam POV, Miramar compound',
    player: 'tanvuu',
    zone: 'SEA',
    fps: 57.1,
    verticalRecoilDeg: 12.8,
    syncOffsetMs: 18,
  },
  {
    title: 'Himass M416 spray telemetry',
    player: 'himass',
    zone: 'EU',
    fps: 60,
    verticalRecoilDeg: 15.6,
    syncOffsetMs: 4,
  },
  {
    title: 'TanVuu Beryl burst, handcam sync',
    player: 'tanvuu',
    zone: 'NA',
    fps: 53.4,
    verticalRecoilDeg: 18.9,
    syncOffsetMs: 46,
  },
] as const;

const SEED_START = Date.UTC(2026, 8, 23, 14);
const HOUR = 3600 * 1000;

const dossier = (reel: (typeof REELS)[number]) => [
  {
    label: 'Anti-cheat ban log',
    detail: `Flag raised for ${reel.player} on 23 Sep 2026 (hư cấu)`,
    source: 'Anti-cheat export (fictional)',
  },
  {
    label: 'Handcam sync',
    detail: `Offset ${reel.syncOffsetMs} ms between handcam and game audio`,
    source: 'Handcam POV recording',
  },
  {
    label: 'Recoil telemetry',
    detail: `${reel.verticalRecoilDeg}° vertical recoil at ${reel.fps} fps, ${reel.zone} server`,
    source: 'Recoil Telemetry HUD',
  },
];

// Runs on start; fills only an empty collection, so counts are never reset.
export async function seedReels() {
  if ((await Reel.estimatedDocumentCount()) > 0) return;
  await Reel.insertMany(
    REELS.map((reel, i) => ({
      ...reel,
      videoUrl: `/reels/reel-${i + 1}.webm`,
      evidence: dossier(reel),
      createdAt: new Date(SEED_START - i * HOUR),
    }))
  );
}

export async function seedMatches() {
  if ((await Match.estimatedDocumentCount()) > 0) return;
  await Match.insertMany(seasonFrom(SEED_SCORES));
}

export async function seedReactions() {
  if ((await Reaction.estimatedDocumentCount()) > 0) return;
  await Reaction.insertMany(
    [
      'Chuỗi thua dài hơn cả hàng chờ vé.',
      'Hàng thủ hôm nay như cửa hàng tiện lợi: mở 24/7.',
      'Tuần sau tôi vẫn ra sân, nhưng mang theo khăn giấy.',
    ].map((text, i) => ({
      authorUid: 'seed',
      author: `CĐV Man Dan #${10 + i * 13}`,
      text,
      clientRequestId: `00000000-0000-4000-8000-00000000000${i}`,
      createdAt: new Date(SEED_START - i * HOUR),
    }))
  );
}

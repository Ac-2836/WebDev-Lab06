import type { Post } from '../types/post.ts';
import type { Story } from '../components/StoriesStrip.tsx';

// Fictional training case: every name, time and event below is invented.
export const SEED_STORIES: Story[] = [
  {
    _id: 'story-1',
    player: 'Himass',
    time: '2026-09-23T09:05:00.000Z',
    text: 'Gửi handcam POV vòng bảng',
  },
  {
    _id: 'story-2',
    player: 'TanVuu',
    time: '2026-09-23T09:40:00.000Z',
    text: 'Log máy chủ ghi nhận desync 180 ms',
  },
  {
    _id: 'story-3',
    player: 'Moderator',
    time: '2026-09-23T10:02:00.000Z',
    text: 'Mở hồ sơ xác minh #JTV-014',
  },
  {
    _id: 'story-4',
    player: 'Himass',
    time: '2026-09-23T10:20:00.000Z',
    text: 'Bổ sung telemetry 60 fps',
  },
  {
    _id: 'story-5',
    player: 'Cộng đồng',
    time: '2026-09-23T11:00:00.000Z',
    text: '1.204 chữ ký kháng nghị',
  },
];

const seedUrl = (n: number) =>
  new URL(`/seed/evidence-${n}.svg`, window.location.origin).href;

export function seedPosts(): Post[] {
  return [
    {
      _id: 'seed-post-3',
      authorUid: 'seed-moderator',
      username: 'Moderator S3T',
      caption: 'Khung hình đối chiếu thời điểm ban với handcam (hư cấu).',
      mediaUrl: seedUrl(3),
      createdAt: '2026-09-23T10:30:00.000Z',
    },
    {
      _id: 'seed-post-2',
      authorUid: 'seed-tanvuu',
      username: 'TanVuu',
      caption: 'Ảnh chụp overlay độ giật dọc ở vòng 14 (hư cấu).',
      mediaUrl: seedUrl(2),
      createdAt: '2026-09-23T09:50:00.000Z',
    },
    {
      _id: 'seed-post-1',
      authorUid: 'seed-himass',
      username: 'Himass',
      caption: 'Handcam POV đồng bộ với log máy chủ (hư cấu).',
      mediaUrl: seedUrl(1),
      createdAt: '2026-09-23T09:10:00.000Z',
    },
  ];
}

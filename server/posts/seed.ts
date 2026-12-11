import { Post } from './model.ts';

// Fictional training case. Seed images are served by the client app
// (public/seed), so their URLs start with the client origin.
export async function seedPosts(clientOrigin: string) {
  if ((await Post.estimatedDocumentCount()) > 0) return;
  const at = (iso: string) => new Date(iso);
  await Post.insertMany([
    {
      authorUid: 'seed-himass',
      username: 'Himass',
      caption: 'Handcam POV đồng bộ với log máy chủ (hư cấu).',
      mediaUrl: `${clientOrigin}/seed/evidence-1.svg`,
      createdAt: at('2026-09-23T09:10:00.000Z'),
    },
    {
      authorUid: 'seed-tanvuu',
      username: 'TanVuu',
      caption: 'Ảnh chụp overlay độ giật dọc ở vòng 14 (hư cấu).',
      mediaUrl: `${clientOrigin}/seed/evidence-2.svg`,
      createdAt: at('2026-09-23T09:50:00.000Z'),
    },
    {
      authorUid: 'seed-moderator',
      username: 'Moderator S3T',
      caption: 'Khung hình đối chiếu thời điểm ban với handcam (hư cấu).',
      mediaUrl: `${clientOrigin}/seed/evidence-3.svg`,
      createdAt: at('2026-09-23T10:30:00.000Z'),
    },
  ]);
}

import { z } from 'zod';

// Slide 23 contract: runtime parse boundary for every post that reaches
// React state (REST response or Pusher delta).
export const PostSchema = z.object({
  _id: z.string(),
  authorUid: z.string(),
  username: z.string(),
  caption: z.string(),
  mediaUrl: z.string().url(),
  createdAt: z.string().datetime(),
});

export type Post = z.infer<typeof PostSchema>;

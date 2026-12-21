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
  // Absent on seed posts; links a saved post to its pending card (A1).
  clientRequestId: z.string().optional(),
});

export type Post = z.infer<typeof PostSchema>;

// A post the user is publishing right now: shown optimistically until the
// API answers. Built locally, never parsed from the network.
export interface PendingPost {
  clientId: string;
  username: string;
  caption: string;
  previewUrl: string;
}

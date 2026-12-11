import { Schema, model } from 'mongoose';

// Slide 25 schema. MongoDB stores only the CDN pointer, never the binary.
const PostSchema = new Schema(
  {
    authorUid: { type: String, required: true, index: true },
    username: { type: String, required: true },
    caption: { type: String, required: true, maxlength: 500 },
    mediaUrl: { type: String, required: true },
  },
  { timestamps: true }
);
// Matches the feed query .sort({ createdAt: -1 }).
PostSchema.index({ createdAt: -1 });

export const Post = model('Post', PostSchema);

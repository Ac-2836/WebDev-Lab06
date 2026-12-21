import { Schema, model } from 'mongoose';

// Slide 25 schema. MongoDB stores only the CDN pointer, never the binary.
const PostSchema = new Schema(
  {
    authorUid: { type: String, required: true, index: true },
    username: { type: String, required: true },
    caption: { type: String, required: true, maxlength: 500 },
    mediaUrl: { type: String, required: true },
    // Slide 36: made by the client per publish; repeats return this post.
    clientRequestId: { type: String },
  },
  { timestamps: true }
);
// Matches the feed query .sort({ createdAt: -1 }).
PostSchema.index({ createdAt: -1 });
// Partial: seed posts have no clientRequestId. Per author, so one user's id
// never resolves to another user's post.
PostSchema.index(
  { authorUid: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } }
);

export const Post = model('Post', PostSchema);

import { useOptimistic, useState } from 'react';
import { SEED_STORIES } from '../data/seed.ts';
import { useSocialFeed } from '../hooks/useSocialFeed.ts';
import { useIsModerator } from '../moderation/useIsModerator.ts';
import { createIdbQueue, type UploadQueue } from '../offline/upload-queue.ts';
import { useUploadQueue } from '../offline/useUploadQueue.ts';
import type { PendingPost, Post } from '../types/post.ts';
import { EvidenceUploadForm } from './EvidenceUploadForm.tsx';
import { PostStream } from './PostStream.tsx';
import { RemovePostDialog } from './RemovePostDialog.tsx';
import { StoriesStrip } from './StoriesStrip.tsx';
import styles from './Feed.module.css';

interface EvidenceFeedProps {
  initialPosts: Post[];
  signedIn: boolean;
  /** Offline queue; IndexedDB unless a test passes one in. */
  queue?: UploadQueue;
}

let sharedQueue: UploadQueue | undefined;
const browserQueue = () => (sharedQueue ??= createIdbQueue());

// Owns the live feed so the upload form can show a pending card at once
// and hand the saved post to the same merge as the Pusher delta.
export function EvidenceFeed({
  initialPosts,
  signedIn,
  queue = browserQueue(),
}: EvidenceFeedProps) {
  const { posts, addPost, dropPost } = useSocialFeed(initialPosts);
  const isModerator = useIsModerator(signedIn);
  const [removing, setRemoving] = useState<Post | null>(null);
  const { queued, enqueue, syncError } = useUploadQueue({
    queue,
    signedIn,
    onPublished: addPost,
  });
  // Lives only while the publish transition runs, then reverts by itself.
  const [pending, addPending] = useOptimistic<PendingPost[], PendingPost>(
    [],
    (current, next) => [next, ...current]
  );
  // Slide 36: a pending card whose post is already in the feed (its 201 or
  // its Pusher delta, whichever came first) is hidden, never shown twice.
  const saved = new Set(posts.map((post) => post.clientRequestId));
  const stillPending = pending.filter((item) => !saved.has(item.clientId));
  const stillQueued = queued.filter((item) => !saved.has(item.clientRequestId));

  return (
    <>
      <div className={styles.side}>
        <StoriesStrip stories={SEED_STORIES} />
        <EvidenceUploadForm
          signedIn={signedIn}
          onPending={addPending}
          onPublished={addPost}
          onQueued={enqueue}
        />
        {syncError && (
          <p role='alert'>Không gửi được bài đã lưu: {syncError}</p>
        )}
      </div>
      <PostStream
        posts={posts}
        pending={stillPending}
        queued={stillQueued}
        onRemove={isModerator ? setRemoving : undefined}
      />
      {removing && (
        <RemovePostDialog
          post={removing}
          onClose={() => setRemoving(null)}
          onRemoved={dropPost}
        />
      )}
    </>
  );
}

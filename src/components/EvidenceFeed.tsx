import { useOptimistic } from 'react';
import { SEED_STORIES } from '../data/seed.ts';
import { useSocialFeed } from '../hooks/useSocialFeed.ts';
import type { PendingPost, Post } from '../types/post.ts';
import { EvidenceUploadForm } from './EvidenceUploadForm.tsx';
import { PostStream } from './PostStream.tsx';
import { StoriesStrip } from './StoriesStrip.tsx';
import styles from './Feed.module.css';

interface EvidenceFeedProps {
  initialPosts: Post[];
  signedIn: boolean;
}

// Owns the live feed so the upload form can show a pending card at once
// and hand the saved post to the same merge as the Pusher delta.
export function EvidenceFeed({ initialPosts, signedIn }: EvidenceFeedProps) {
  const { posts, addPost } = useSocialFeed(initialPosts);
  // Lives only while the publish transition runs, then reverts by itself.
  const [pending, addPending] = useOptimistic<PendingPost[], PendingPost>(
    [],
    (current, next) => [next, ...current]
  );
  // Slide 36: a pending card whose post is already in the feed (its 201 or
  // its Pusher delta, whichever came first) is hidden, never shown twice.
  const saved = new Set(posts.map((post) => post.clientRequestId));
  const stillPending = pending.filter((item) => !saved.has(item.clientId));

  return (
    <>
      <div className={styles.side}>
        <StoriesStrip stories={SEED_STORIES} />
        <EvidenceUploadForm
          signedIn={signedIn}
          onPending={addPending}
          onPublished={addPost}
        />
      </div>
      <PostStream posts={posts} pending={stillPending} />
    </>
  );
}

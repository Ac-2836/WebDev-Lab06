import { useEffect, useState } from 'react';
import { mergePostDelta } from '../feed/merge-post-delta.ts';
import { createPusherClient } from '../lib/pusher.ts';
import type { Post } from '../types/post.ts';

const CHANNEL = 'posts';

// Slide 23 contract: one socket for the feed's lifetime (deps []), Zod-parsed
// deltas merged by _id instead of refetching the whole /posts collection.
export function useSocialFeed(initialPosts: Post[]) {
  const [posts, setPosts] = useState<Post[]>(initialPosts);

  useEffect(() => {
    const pusher = createPusherClient();
    const channel = pusher.subscribe(CHANNEL);
    channel.bind('inserted', (rawDoc: unknown) => {
      setPosts((prev) => mergePostDelta(prev, rawDoc));
    });

    return () => {
      channel.unbind_all();
      pusher.unsubscribe(CHANNEL);
      // pusher-js writes frames on a 0 ms timer; closing in the same tick
      // sends the unsubscribe frame into a closing socket (Lab 5 failure 01).
      setTimeout(() => pusher.disconnect(), 0);
    };
  }, []);

  return { posts };
}

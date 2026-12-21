import { useCallback, useEffect, useState } from 'react';
import { dropRemovedPost, mergePostDelta } from '../feed/merge-post-delta.ts';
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
    // A2: a moderator removed a post; every open feed drops it.
    channel.bind('removed', (raw: unknown) => {
      setPosts((prev) => dropRemovedPost(prev, raw));
    });

    return () => {
      channel.unbind_all();
      pusher.unsubscribe(CHANNEL);
      // pusher-js writes frames on a 0 ms timer; closing in the same tick
      // sends the unsubscribe frame into a closing socket (Lab 5 failure 01).
      setTimeout(() => pusher.disconnect(), 0);
    };
  }, []);

  // The POST /posts 201 body goes through the same merge as the Pusher
  // delta, so a post shows once whichever of the two arrives first.
  const addPost = useCallback((rawDoc: unknown) => {
    setPosts((prev) => mergePostDelta(prev, rawDoc));
  }, []);

  // The moderator's own removal, without waiting for the delta.
  const dropPost = useCallback((id: string) => {
    setPosts((prev) => dropRemovedPost(prev, { _id: id }));
  }, []);

  return { posts, addPost, dropPost };
}

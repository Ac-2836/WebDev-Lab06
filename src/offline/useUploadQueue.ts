import { useCallback, useEffect, useRef, useState } from 'react';
import { auth } from '../lib/firebase.ts';
import type { Post } from '../types/post.ts';
import { flushQueue } from './flush-queue.ts';
import { publishUpload } from './publish.ts';
import type { QueuedUpload, UploadQueue } from './upload-queue.ts';

const mergeById = (a: QueuedUpload[], b: QueuedUpload[]) =>
  [...new Map([...a, ...b].map((q) => [q.clientRequestId, q])).values()].sort(
    (x, y) => x.queuedAt - y.queuedAt
  );

interface Options {
  queue: UploadQueue;
  signedIn: boolean;
  onPublished: (post: Post) => void;
}

// Shows what waits in the queue and sends it when the page opens signed in
// and on every `online` event. One flush at a time.
export function useUploadQueue({ queue, signedIn, onPublished }: Options) {
  const [queued, setQueued] = useState<QueuedUpload[]>([]);
  const [syncError, setSyncError] = useState('');
  const flushing = useRef(false);
  // Asked to flush while flushing: run once more when the current one ends.
  const again = useRef(false);

  useEffect(() => {
    let live = true;
    void queue.list().then((stored) => {
      // Merge, never overwrite: an item queued meanwhile must stay.
      if (live) setQueued((prev) => mergeById(stored, prev));
    });
    return () => {
      live = false;
    };
  }, [queue]);

  const flush = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    if (flushing.current) {
      again.current = true;
      return;
    }
    flushing.current = true;
    try {
      do {
        again.current = false;
        try {
          const token = await user.getIdToken();
          const { published, failed } = await flushQueue(queue, (item) =>
            publishUpload(item, token)
          );
          published.forEach(onPublished);
          if (failed.length > 0) setSyncError(failed.map((f) => f.message).join(' '));
          // Drop only what this flush settled; a list() snapshot taken before
          // an item was queued meanwhile would wipe that item from the screen.
          const settled = new Set([
            ...published.map((post) => post.clientRequestId),
            ...failed.map((f) => f.clientRequestId),
          ]);
          setQueued((prev) => prev.filter((q) => !settled.has(q.clientRequestId)));
        } catch {
          // No fresh token while offline: the next `online` event tries again.
        }
      } while (again.current);
    } finally {
      flushing.current = false;
    }
  }, [queue, onPublished]);

  useEffect(() => {
    if (!signedIn) return;
    const onOnline = () => void flush();
    if (navigator.onLine) onOnline();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [signedIn, flush]);

  const enqueue = useCallback(
    (item: QueuedUpload) => {
      setQueued((prev) => [
        ...prev.filter((q) => q.clientRequestId !== item.clientRequestId),
        item,
      ]);
      void queue.put(item);
    },
    [queue]
  );

  return { queued, enqueue, syncError };
}

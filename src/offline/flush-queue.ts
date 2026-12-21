import { NetworkError } from '../api/upload.ts';
import type { Post } from '../types/post.ts';
import type { QueuedUpload, UploadQueue } from './upload-queue.ts';

export interface FlushResult {
  published: Post[];
  failed: { clientRequestId: string; message: string }[];
  /** A NetworkError stopped the flush; the rest stays queued. */
  offline: boolean;
}

// Oldest first, one at a time, each with its own clientRequestId: the
// server answers a request it already saved with that post (A1.2).
export async function flushQueue(
  queue: UploadQueue,
  publish: (item: QueuedUpload) => Promise<Post>
): Promise<FlushResult> {
  const result: FlushResult = { published: [], failed: [], offline: false };
  for (const item of await queue.list()) {
    try {
      const post = await publish(item);
      await queue.remove(item.clientRequestId);
      result.published.push(post);
    } catch (err) {
      if (err instanceof NetworkError) {
        result.offline = true;
        break;
      }
      // The server refused it: retrying cannot help, so drop it and say why.
      await queue.remove(item.clientRequestId);
      result.failed.push({
        clientRequestId: item.clientRequestId,
        message: err instanceof Error ? err.message : 'Gửi lại thất bại.',
      });
    }
  }
  return result;
}

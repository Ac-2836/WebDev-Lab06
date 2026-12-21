import { describe, expect, it, vi } from 'vitest';
import { NetworkError } from '../api/upload.ts';
import type { Post } from '../types/post.ts';
import { flushQueue } from './flush-queue.ts';
import { createMemoryQueue, type QueuedUpload } from './upload-queue.ts';

// Contract (slide 36, project-rules section 11, A1 offline queue):
//   UploadQueue: list() oldest first, put(item), remove(clientRequestId).
//   createMemoryQueue(): the same contract in memory (Vitest, and the
//   fallback when IndexedDB is missing).
//   flushQueue(queue, publish) -> { published, failed, offline }
//     publishes items oldest first with their own clientRequestId;
//     success removes the item; a NetworkError stops the flush and keeps
//     that item and the rest (offline: true); any other error removes the
//     item and reports { clientRequestId, message }, then goes on.

const item = (n: number): QueuedUpload => ({
  clientRequestId: `00000000-0000-4000-8000-00000000000${n}`,
  caption: `Bằng chứng ${n} (hư cấu)`,
  file: new File([new Uint8Array([137, 80, 78, 71])], `${n}.png`, { type: 'image/png' }),
  username: 'Uploader S3T',
  queuedAt: 1_000 + n,
});

const postFor = (q: QueuedUpload): Post => ({
  _id: `665f0000000000000000000${q.clientRequestId.slice(-1)}`,
  authorUid: 'uid-uploader',
  username: q.username,
  caption: q.caption,
  mediaUrl: `http://localhost:9000/lab6-evidence/evidence/${q.clientRequestId}.png`,
  createdAt: '2026-12-22T09:00:00.000Z',
  clientRequestId: q.clientRequestId,
});

const ids = (items: QueuedUpload[]) => items.map((q) => q.clientRequestId);

describe('createMemoryQueue', () => {
  it('lists oldest first, replaces by id and removes', async () => {
    const queue = createMemoryQueue();
    await queue.put(item(2));
    await queue.put(item(1));
    await queue.put({ ...item(2), caption: 'sửa' });
    expect(ids(await queue.list())).toEqual([item(1), item(2)].map((q) => q.clientRequestId));
    expect((await queue.list())[1]?.caption).toBe('sửa');
    await queue.remove(item(1).clientRequestId);
    expect(ids(await queue.list())).toEqual([item(2).clientRequestId]);
  });
});

describe('flushQueue', () => {
  it('publishes oldest first and empties the queue', async () => {
    const queue = createMemoryQueue();
    await queue.put(item(2));
    await queue.put(item(1));
    const publish = vi.fn(async (q: QueuedUpload) => postFor(q));

    const result = await flushQueue(queue, publish);

    expect(publish.mock.calls.map(([q]) => q.clientRequestId)).toEqual(
      ids([item(1), item(2)])
    );
    expect(result).toEqual({
      published: [postFor(item(1)), postFor(item(2))],
      failed: [],
      offline: false,
    });
    expect(await queue.list()).toEqual([]);
  });

  it('stops on a NetworkError and keeps that item and the rest', async () => {
    const queue = createMemoryQueue();
    for (const n of [1, 2, 3]) await queue.put(item(n));
    const publish = vi.fn(async (q: QueuedUpload) => {
      if (q.clientRequestId === item(2).clientRequestId) throw new NetworkError('Mất kết nối mạng.');
      return postFor(q);
    });

    const result = await flushQueue(queue, publish);

    expect(publish).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ published: [postFor(item(1))], failed: [], offline: true });
    expect(ids(await queue.list())).toEqual(ids([item(2), item(3)]));
  });

  it('drops an item the server refuses and goes on', async () => {
    const queue = createMemoryQueue();
    await queue.put(item(1));
    await queue.put(item(2));
    const publish = vi.fn(async (q: QueuedUpload) => {
      if (q.clientRequestId === item(1).clientRequestId) {
        throw new Error('Uploaded file is not a JPEG, PNG or WebP image');
      }
      return postFor(q);
    });

    const result = await flushQueue(queue, publish);

    expect(result).toEqual({
      published: [postFor(item(2))],
      failed: [
        {
          clientRequestId: item(1).clientRequestId,
          message: 'Uploaded file is not a JPEG, PNG or WebP image',
        },
      ],
      offline: false,
    });
    expect(await queue.list()).toEqual([]);
  });

  it('does nothing for an empty queue', async () => {
    const publish = vi.fn();
    expect(await flushQueue(createMemoryQueue(), publish)).toEqual({
      published: [],
      failed: [],
      offline: false,
    });
    expect(publish).not.toHaveBeenCalled();
  });
});

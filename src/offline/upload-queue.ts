// Slide 36: publishes that lost the network wait here until it is back.
export interface QueuedUpload {
  clientRequestId: string;
  caption: string;
  file: File;
  username: string;
  queuedAt: number;
}

export interface UploadQueue {
  /** Oldest first. */
  list(): Promise<QueuedUpload[]>;
  /** Adds the item, or replaces the one with the same clientRequestId. */
  put(item: QueuedUpload): Promise<void>;
  remove(clientRequestId: string): Promise<void>;
}

const byAge = (a: QueuedUpload, b: QueuedUpload) => a.queuedAt - b.queuedAt;

/** Vitest, and the fallback where IndexedDB is missing (lost on reload). */
export function createMemoryQueue(): UploadQueue {
  const items = new Map<string, QueuedUpload>();
  return {
    list: async () => [...items.values()].sort(byAge),
    put: async (item) => {
      items.set(item.clientRequestId, item);
    },
    remove: async (clientRequestId) => {
      items.delete(clientRequestId);
    },
  };
}

const DB_NAME = 'lab6-offline';
const STORE = 'uploads';

/** IndexedDB keeps the File itself (structured clone), across reloads. */
export function createIdbQueue(): UploadQueue {
  if (typeof indexedDB === 'undefined') return createMemoryQueue();
  let db: Promise<IDBDatabase> | undefined;
  const open = () =>
    (db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () =>
        req.result.createObjectStore(STORE, { keyPath: 'clientRequestId' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  // Resolves when the transaction commits, so a reload right after keeps it.
  const run = async <T>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<T>
  ): Promise<T> => {
    const tx = (await open()).transaction(STORE, mode);
    const req = action(tx.objectStore(STORE));
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  };
  return {
    list: async () =>
      ((await run('readonly', (store) => store.getAll())) as QueuedUpload[]).sort(byAge),
    put: async (item) => {
      await run('readwrite', (store) => store.put(item));
    },
    remove: async (clientRequestId) => {
      await run('readwrite', (store) => store.delete(clientRequestId));
    },
  };
}

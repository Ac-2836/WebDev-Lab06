import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NetworkError } from '../api/upload.ts';
import { createMemoryQueue, type QueuedUpload } from '../offline/upload-queue.ts';
import type { Post } from '../types/post.ts';
import { EvidenceFeed } from './EvidenceFeed.tsx';

type Handler = (data: unknown) => void;

// Doubles are created in vi.hoisted because vi.mock factories are hoisted
// above every other top-level statement (AI Failure 01).
const { api, moderation, pusher } = vi.hoisted(() => {
  const pusher = { handlers: {} as Record<string, Handler> };
  return {
    api: {
      requestSignature: vi.fn(),
      putWithProgress: vi.fn(),
      createPost: vi.fn(),
    },
    moderation: {
      fetchMyRoles: vi.fn(() => Promise.resolve(['member'])),
      removePost: vi.fn(),
    },
    pusher,
  };
});

vi.mock('pusher-js', () => ({
  default: class {
    subscribe() {
      return {
        bind: (event: string, fn: Handler) => {
          pusher.handlers[event] = fn;
        },
        unbind_all: () => undefined,
      };
    }
    unsubscribe() {}
    disconnect() {}
  },
}));

vi.mock('../api/upload.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/upload.ts')>()),
  ...api,
}));

vi.mock('../api/moderation.ts', () => moderation);

vi.mock('../lib/firebase.ts', () => ({
  auth: {
    currentUser: {
      displayName: 'Uploader S3T',
      email: 'uploader@example.test',
      getIdToken: () => Promise.resolve('test-token'),
    },
  },
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// jsdom builds FormData from its internal file list, which a test cannot
// fill; fireEvent only sets the element's `files` property. This subclass
// adds those files, so the form under test can keep using FormData.
class FormDataWithTestFiles extends FormData {
  constructor(form?: HTMLFormElement) {
    super(form);
    form?.querySelectorAll<HTMLInputElement>('input[type=file]').forEach(
      (input) => {
        const file = input.files?.[0];
        if (file) this.set(input.name, file);
      }
    );
  }
}

const CAPTION = 'Khung hình mới (hư cấu)';

const existing: Post = {
  _id: '665f00000000000000000001',
  authorUid: 'uid-mod',
  username: 'Moderator S3T',
  caption: 'Bài cũ (hư cấu)',
  mediaUrl: 'http://localhost:9000/lab6-evidence/evidence/1.webp',
  createdAt: '2026-09-23T10:00:00.000Z',
};

const published: Post = {
  _id: '665f00000000000000000002',
  authorUid: 'uid-uploader',
  username: 'Uploader S3T',
  caption: CAPTION,
  mediaUrl: 'http://localhost:9000/lab6-evidence/evidence/2.png',
  createdAt: '2026-12-21T09:00:00.000Z',
};

function submitEvidence() {
  const png = new File([new Uint8Array([137, 80, 78, 71])], 'frame.png', {
    type: 'image/png',
  });
  fireEvent.change(screen.getByLabelText(/Ảnh bằng chứng/), {
    target: { files: [png] },
  });
  fireEvent.change(screen.getByLabelText('Mô tả'), {
    target: { value: CAPTION },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Đăng bằng chứng' }));
}

const pendingCards = () => screen.queryAllByRole('article', { busy: true });
const publishedCaptions = () => screen.queryAllByText(CAPTION, { selector: 'p' });

describe('EvidenceFeed optimistic publishing', () => {
  beforeEach(() => {
    pusher.handlers = {};
    vi.stubGlobal('FormData', FormDataWithTestFiles);
    URL.createObjectURL = vi.fn(() => 'blob:preview-1');
    URL.revokeObjectURL = vi.fn();
    api.requestSignature.mockResolvedValue({
      uploadUrl: 'http://localhost:9000/signed',
      publicUrl: published.mediaUrl,
      expiresIn: 120,
    });
    api.putWithProgress.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows a pending card with no actions before the post is saved', async () => {
    const post = deferred<Post>();
    api.createPost.mockReturnValue(post.promise);
    render(<EvidenceFeed initialPosts={[existing]} signedIn />);

    submitEvidence();

    await waitFor(() => expect(pendingCards()).toHaveLength(1));
    const [pending] = pendingCards();
    expect(pending).toBeDefined();
    if (!pending) return;
    expect(within(pending).getByText(/Đang đăng/)).toBeTruthy();
    expect(within(pending).getByText(CAPTION)).toBeTruthy();
    expect(within(pending).queryAllByRole('button')).toHaveLength(0);
    expect(within(pending).getByRole('img').getAttribute('src')).toBe(
      'blob:preview-1'
    );

    await act(async () => post.resolve(published));
  });

  it('shows the post once when the 201 arrives before the pusher event', async () => {
    const post = deferred<Post>();
    api.createPost.mockReturnValue(post.promise);
    render(<EvidenceFeed initialPosts={[existing]} signedIn />);

    submitEvidence();
    await waitFor(() => expect(pendingCards()).toHaveLength(1));
    await act(async () => post.resolve(published));

    await waitFor(() => expect(pendingCards()).toHaveLength(0));
    expect(publishedCaptions()).toHaveLength(1);

    act(() => pusher.handlers.inserted?.(published));
    expect(publishedCaptions()).toHaveLength(1);
    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview-1');
  });

  it('shows the post once when the pusher event arrives before the 201', async () => {
    const post = deferred<Post>();
    api.createPost.mockReturnValue(post.promise);
    render(<EvidenceFeed initialPosts={[existing]} signedIn />);

    submitEvidence();
    await waitFor(() => expect(pendingCards()).toHaveLength(1));
    act(() => pusher.handlers.inserted?.(published));
    await act(async () => post.resolve(published));

    await waitFor(() => expect(pendingCards()).toHaveLength(0));
    expect(publishedCaptions()).toHaveLength(1);
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });

  // A1: the delta carries the pending card's clientRequestId, so the real
  // card replaces the local one at once, before the 201 arrives.
  it('hides the pending card as soon as its own delta arrives', async () => {
    const post = deferred<Post>();
    api.createPost.mockReturnValue(post.promise);
    render(<EvidenceFeed initialPosts={[existing]} signedIn />);

    submitEvidence();
    await waitFor(() => expect(api.createPost).toHaveBeenCalled());
    const { clientRequestId } = api.createPost.mock.calls[0]?.[0] as {
      clientRequestId: string;
    };
    const saved = { ...published, clientRequestId };
    act(() => pusher.handlers.inserted?.(saved));

    expect(pendingCards()).toHaveLength(0);
    expect(publishedCaptions()).toHaveLength(1);
    expect(screen.getAllByRole('article')).toHaveLength(2);

    await act(async () => post.resolve(saved));
    expect(publishedCaptions()).toHaveLength(1);
  });

  it('keeps the pending card for a delta from another request', async () => {
    const post = deferred<Post>();
    api.createPost.mockReturnValue(post.promise);
    render(<EvidenceFeed initialPosts={[existing]} signedIn />);

    submitEvidence();
    await waitFor(() => expect(api.createPost).toHaveBeenCalled());
    act(() =>
      pusher.handlers.inserted?.({
        ...published,
        _id: '665f00000000000000000009',
        clientRequestId: '11111111-2222-4333-8444-555555555555',
      })
    );
    expect(pendingCards()).toHaveLength(1);

    await act(async () => post.resolve(published));
  });

  it('removes the pending card and alerts when the post is rejected', async () => {
    const post = deferred<Post>();
    api.createPost.mockReturnValue(post.promise);
    render(<EvidenceFeed initialPosts={[existing]} signedIn />);

    submitEvidence();
    await waitFor(() => expect(pendingCards()).toHaveLength(1));
    await act(async () => post.reject(new Error('Máy chủ lỗi 500')));

    await waitFor(() => expect(pendingCards()).toHaveLength(0));
    expect(screen.getByRole('alert').textContent).toContain('Máy chủ lỗi 500');
    expect(publishedCaptions()).toHaveLength(0);
    expect(screen.getAllByRole('article')).toHaveLength(1);
  });

  it('removes the pending card and alerts when signing fails', async () => {
    api.requestSignature.mockRejectedValue(new Error('Chưa đăng nhập'));
    render(<EvidenceFeed initialPosts={[existing]} signedIn />);

    submitEvidence();

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Chưa đăng nhập')
    );
    expect(pendingCards()).toHaveLength(0);
    expect(api.createPost).not.toHaveBeenCalled();
  });
});

// A1 offline queue (slide 36): EvidenceFeed takes a `queue` (in memory
// here, IndexedDB in the browser). A publish that fails with a NetworkError
// is queued and shown with a "Chờ đồng bộ" badge, not as an error; the
// window `online` event, or opening the page signed in, flushes it with the
// same clientRequestId. A NetworkError while flushing keeps the card;
// another error drops it and shows the message in an alert.
describe('EvidenceFeed offline queue', () => {
  const queuedCards = () =>
    screen.queryAllByRole('article').filter((el) => within(el).queryByText('Chờ đồng bộ'));
  const alerts = () => screen.queryAllByRole('alert').map((el) => el.textContent ?? '');

  const queued: QueuedUpload = {
    clientRequestId: '00000000-0000-4000-8000-000000000007',
    caption: CAPTION,
    file: new File([new Uint8Array([137, 80, 78, 71])], 'frame.png', { type: 'image/png' }),
    username: 'Uploader S3T',
    queuedAt: 1_000,
  };

  beforeEach(() => {
    pusher.handlers = {};
    vi.stubGlobal('FormData', FormDataWithTestFiles);
    URL.createObjectURL = vi.fn(() => 'blob:preview-1');
    URL.revokeObjectURL = vi.fn();
    api.putWithProgress.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('queues a publish that loses the network and badges its card', async () => {
    const queue = createMemoryQueue();
    api.requestSignature.mockRejectedValue(new NetworkError('Mất kết nối mạng.'));
    render(<EvidenceFeed initialPosts={[existing]} signedIn queue={queue} />);

    submitEvidence();

    await waitFor(() => expect(queuedCards()).toHaveLength(1));
    expect(pendingCards()).toHaveLength(0);
    expect(alerts().join('')).toBe('');
    expect(screen.getByText(/sẽ tự gửi khi có mạng/)).toBeTruthy();
    const [saved] = await queue.list();
    expect(saved).toMatchObject({ caption: CAPTION, username: 'Uploader S3T' });
    expect(saved?.file.name).toBe('frame.png');
  });

  it('publishes the queue with the same id when the browser is back online', async () => {
    const queue = createMemoryQueue();
    api.requestSignature.mockRejectedValueOnce(new NetworkError('Mất kết nối mạng.'));
    render(<EvidenceFeed initialPosts={[existing]} signedIn queue={queue} />);
    submitEvidence();
    await waitFor(() => expect(queuedCards()).toHaveLength(1));
    const [saved] = await queue.list();

    api.requestSignature.mockResolvedValue({
      uploadUrl: 'http://localhost:9000/signed',
      publicUrl: published.mediaUrl,
      expiresIn: 120,
    });
    api.createPost.mockImplementation(async ({ clientRequestId }: { clientRequestId: string }) => ({
      ...published,
      clientRequestId,
    }));
    await act(async () => window.dispatchEvent(new Event('online')));

    await waitFor(() => expect(queuedCards()).toHaveLength(0));
    expect(api.createPost).toHaveBeenCalledTimes(1);
    expect(api.createPost.mock.calls[0]?.[0]).toMatchObject({
      clientRequestId: saved?.clientRequestId,
      caption: CAPTION,
    });
    expect(publishedCaptions()).toHaveLength(1);
    expect(await queue.list()).toEqual([]);
  });

  it('flushes what an earlier visit queued when the page opens signed in', async () => {
    const queue = createMemoryQueue();
    await queue.put(queued);
    api.requestSignature.mockResolvedValue({
      uploadUrl: 'http://localhost:9000/signed',
      publicUrl: published.mediaUrl,
      expiresIn: 120,
    });
    api.createPost.mockResolvedValue({ ...published, clientRequestId: queued.clientRequestId });

    render(<EvidenceFeed initialPosts={[existing]} signedIn queue={queue} />);

    await waitFor(() => expect(publishedCaptions()).toHaveLength(1));
    expect(queuedCards()).toHaveLength(0);
    expect(await queue.list()).toEqual([]);
  });

  it('shows the queued card but does not flush while signed out', async () => {
    const queue = createMemoryQueue();
    await queue.put(queued);

    render(<EvidenceFeed initialPosts={[existing]} signedIn={false} queue={queue} />);

    await waitFor(() => expect(queuedCards()).toHaveLength(1));
    expect(api.requestSignature).not.toHaveBeenCalled();
  });

  it('keeps the card when the flush is still offline', async () => {
    const queue = createMemoryQueue();
    await queue.put(queued);
    api.requestSignature.mockRejectedValue(new NetworkError('Mất kết nối mạng.'));

    render(<EvidenceFeed initialPosts={[existing]} signedIn queue={queue} />);

    await waitFor(() => expect(api.requestSignature).toHaveBeenCalled());
    await act(async () => undefined);
    expect(queuedCards()).toHaveLength(1);
    expect(await queue.list()).toHaveLength(1);
    expect(alerts().join('')).toBe('');
  });

  it('drops an item the server refuses and shows why', async () => {
    const queue = createMemoryQueue();
    await queue.put(queued);
    api.requestSignature.mockResolvedValue({
      uploadUrl: 'http://localhost:9000/signed',
      publicUrl: published.mediaUrl,
      expiresIn: 120,
    });
    api.createPost.mockRejectedValue(new Error('Uploaded file is not a JPEG, PNG or WebP image'));

    render(<EvidenceFeed initialPosts={[existing]} signedIn queue={queue} />);

    // Wait for the outcome itself: "no queued card" is also true before the
    // stored item has been read, so it cannot be the signal.
    await waitFor(() =>
      expect(alerts().join(' ')).toContain('Uploaded file is not a JPEG, PNG or WebP image')
    );
    expect(queuedCards()).toHaveLength(0);
    expect(await queue.list()).toEqual([]);
  });

  // An `online` event that lands while an earlier flush is still running
  // must not be dropped: it runs another flush after the current one.
  it('flushes again for an online event that arrives mid-flush', async () => {
    const queue = createMemoryQueue();
    await queue.put(queued);
    const firstSign = deferred<never>();
    api.requestSignature.mockReturnValueOnce(firstSign.promise);
    render(<EvidenceFeed initialPosts={[existing]} signedIn queue={queue} />);
    await waitFor(() => expect(api.requestSignature).toHaveBeenCalledTimes(1));

    api.requestSignature.mockResolvedValue({
      uploadUrl: 'http://localhost:9000/signed',
      publicUrl: published.mediaUrl,
      expiresIn: 120,
    });
    api.createPost.mockResolvedValue({ ...published, clientRequestId: queued.clientRequestId });
    await act(async () => window.dispatchEvent(new Event('online')));
    await act(async () => firstSign.reject(new NetworkError('Mất kết nối mạng.')));

    await waitFor(() => expect(publishedCaptions()).toHaveLength(1));
    expect(api.requestSignature).toHaveBeenCalledTimes(2);
    expect(queuedCards()).toHaveLength(0);
    expect(await queue.list()).toEqual([]);
  });

  it('hides a queued card once its post reaches the feed', async () => {
    const queue = createMemoryQueue();
    await queue.put(queued);
    render(<EvidenceFeed initialPosts={[existing]} signedIn={false} queue={queue} />);
    await waitFor(() => expect(queuedCards()).toHaveLength(1));

    act(() => pusher.handlers.inserted?.({ ...published, clientRequestId: queued.clientRequestId }));

    expect(queuedCards()).toHaveLength(0);
    expect(publishedCaptions()).toHaveLength(1);
  });
});

// A2: a moderator removes a post with a reason; every open feed drops it
// on the posts/removed delta. jsdom has no showModal, so the test gives
// the dialog the two methods it needs; Escape and focus return are
// checked in Chromium (e2e).
describe('EvidenceFeed moderation', () => {
  const second: Post = { ...published, _id: '665f00000000000000000003', username: 'Fan S3T' };

  beforeEach(() => {
    pusher.handlers = {};
    HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    };
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    moderation.fetchMyRoles.mockImplementation(() => Promise.resolve(['member']));
  });

  const removeButtons = () => screen.queryAllByRole('button', { name: /^Gỡ bài của/ });

  async function openAsModerator() {
    moderation.fetchMyRoles.mockResolvedValue(['member', 'moderator']);
    render(<EvidenceFeed initialPosts={[existing, second]} signedIn queue={createMemoryQueue()} />);
    await waitFor(() => expect(removeButtons()).toHaveLength(2));
  }

  it('shows no remove button to a member', async () => {
    render(<EvidenceFeed initialPosts={[existing]} signedIn queue={createMemoryQueue()} />);

    await waitFor(() => expect(moderation.fetchMyRoles).toHaveBeenCalledWith('test-token', expect.any(AbortSignal)));
    expect(removeButtons()).toHaveLength(0);
  });

  it('does not ask for roles while signed out', () => {
    render(<EvidenceFeed initialPosts={[existing]} signedIn={false} queue={createMemoryQueue()} />);

    expect(moderation.fetchMyRoles).not.toHaveBeenCalled();
    expect(removeButtons()).toHaveLength(0);
  });

  it('removes a post with a reason and drops it from the feed', async () => {
    moderation.removePost.mockResolvedValue(undefined);
    await openAsModerator();

    fireEvent.click(screen.getByRole('button', { name: 'Gỡ bài của Fan S3T' }));
    const dialog = screen.getByRole('dialog', { name: 'Gỡ bài của Fan S3T' });
    fireEvent.change(within(dialog).getByLabelText('Lý do gỡ'), {
      target: { value: 'Không liên quan trận đấu.' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gỡ bài' }));

    await waitFor(() => expect(screen.queryByText(CAPTION, { selector: 'p' })).toBeNull());
    expect(moderation.removePost).toHaveBeenCalledWith(second._id, 'Không liên quan trận đấu.', 'test-token');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText(existing.caption, { selector: 'p' })).toBeTruthy();
  });

  it('keeps the dialog and the post when the removal fails', async () => {
    moderation.removePost.mockRejectedValue(new Error('Moderator role required'));
    await openAsModerator();

    fireEvent.click(screen.getByRole('button', { name: 'Gỡ bài của Fan S3T' }));
    const dialog = screen.getByRole('dialog', { name: 'Gỡ bài của Fan S3T' });
    fireEvent.change(within(dialog).getByLabelText('Lý do gỡ'), { target: { value: 'Spam.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gỡ bài' }));

    expect(await within(dialog).findByRole('alert')).toHaveProperty(
      'textContent',
      'Không gỡ được bài: Moderator role required'
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
    // The dialog repeats the caption, so look for the post's own card.
    expect(screen.getByRole('article', { name: 'Fan S3T' })).toBeTruthy();
  });

  it('cancels without removing', async () => {
    await openAsModerator();

    fireEvent.click(screen.getByRole('button', { name: 'Gỡ bài của Fan S3T' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Huỷ' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(moderation.removePost).not.toHaveBeenCalled();
    expect(removeButtons()).toHaveLength(2);
  });

  it('drops a post when its removed delta arrives, and ignores a malformed one', async () => {
    render(<EvidenceFeed initialPosts={[existing, second]} signedIn={false} queue={createMemoryQueue()} />);

    act(() => pusher.handlers.removed?.({ nope: true }));
    expect(screen.getByText(CAPTION, { selector: 'p' })).toBeTruthy();

    act(() => pusher.handlers.removed?.({ _id: second._id }));
    expect(screen.queryByText(CAPTION, { selector: 'p' })).toBeNull();
    expect(screen.getByText(existing.caption, { selector: 'p' })).toBeTruthy();
  });
});

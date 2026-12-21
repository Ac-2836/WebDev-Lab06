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
import type { Post } from '../types/post.ts';
import { EvidenceFeed } from './EvidenceFeed.tsx';

type Handler = (data: unknown) => void;

// Doubles are created in vi.hoisted because vi.mock factories are hoisted
// above every other top-level statement (AI Failure 01).
const { api, pusher } = vi.hoisted(() => {
  const pusher = { handlers: {} as Record<string, Handler> };
  return {
    api: {
      requestSignature: vi.fn(),
      putWithProgress: vi.fn(),
      createPost: vi.fn(),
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

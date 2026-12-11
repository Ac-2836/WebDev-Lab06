import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Post } from '../types/post.ts';
import { useSocialFeed } from './useSocialFeed.ts';

type Handler = (data: unknown) => void;

// Test double for pusher-js: records every client and its channel calls.
// vi.mock is hoisted above every top-level statement, so the double must be
// created inside vi.hoisted or the factory hits the class's TDZ.
const { clients, FakePusher } = vi.hoisted(() => {
  const clients: FakePusher[] = [];

  class FakePusher {
    handlers: Record<string, Handler> = {};
    channel = {
      bind: vi.fn((event: string, fn: Handler) => {
        this.handlers[event] = fn;
      }),
      unbind_all: vi.fn(),
    };
    subscribe = vi.fn(() => this.channel);
    unsubscribe = vi.fn();
    disconnect = vi.fn();
    key: string;
    options: unknown;

    constructor(key: string, options: unknown) {
      this.key = key;
      this.options = options;
      clients.push(this);
    }
  }

  return { clients, FakePusher };
});
type FakePusher = InstanceType<typeof FakePusher>;

vi.mock('pusher-js', () => ({ default: FakePusher }));

const post = (n: number): Post => ({
  _id: `665f0000000000000000000${n}`,
  authorUid: 'uid-tanvuu',
  username: 'TanVuu',
  caption: `evidence ${n}`,
  mediaUrl: `http://localhost:9000/lab6-evidence/evidence/${n}.webp`,
  createdAt: `2026-09-23T10:0${n}:00.000Z`,
});

function Feed({ initial }: { initial: Post[] }) {
  const { posts } = useSocialFeed(initial);
  return (
    <ul>
      {posts.map((p) => (
        <li key={p._id}>{p.caption}</li>
      ))}
    </ul>
  );
}

function firstClient(): FakePusher {
  const client = clients[0];
  if (!client) throw new Error('no pusher client was created');
  return client;
}

const emit = (client: FakePusher, payload: unknown) =>
  act(() => client.handlers['inserted']?.(payload));

const captions = () =>
  screen.queryAllByRole('listitem').map((li) => li.textContent);

beforeEach(() => {
  clients.length = 0;
});
afterEach(cleanup);

describe('useSocialFeed', () => {
  it('opens one client and binds inserted on the posts channel', () => {
    render(<Feed initial={[post(1)]} />);
    // StrictMode is off here, so exactly one client per mount.
    expect(clients).toHaveLength(1);
    expect(clients[0]?.subscribe).toHaveBeenCalledWith('posts');
    expect(clients[0]?.channel.bind).toHaveBeenCalledWith(
      'inserted',
      expect.any(Function)
    );
    expect(captions()).toEqual(['evidence 1']);
  });

  it('prepends deltas and keeps the same socket across renders', () => {
    const { rerender } = render(<Feed initial={[post(1)]} />);
    emit(firstClient(), post(2));
    emit(firstClient(), post(3));
    rerender(<Feed initial={[post(1)]} />);
    expect(captions()).toEqual(['evidence 3', 'evidence 2', 'evidence 1']);
    expect(clients).toHaveLength(1);
    expect(clients[0]?.disconnect).not.toHaveBeenCalled();
  });

  it('ignores duplicate _ids and invalid payloads', () => {
    render(<Feed initial={[post(1)]} />);
    emit(firstClient(), post(2));
    emit(firstClient(), post(2));
    emit(firstClient(), { ...post(4), mediaUrl: 'nope' });
    emit(firstClient(), 'garbage');
    expect(captions()).toEqual(['evidence 2', 'evidence 1']);
  });

  it('tears the channel and socket down on unmount', async () => {
    const { unmount } = render(<Feed initial={[]} />);
    const client = firstClient();
    unmount();
    expect(client.channel.unbind_all).toHaveBeenCalled();
    expect(client.unsubscribe).toHaveBeenCalledWith('posts');
    await vi.waitFor(() => expect(client.disconnect).toHaveBeenCalled());
  });
});

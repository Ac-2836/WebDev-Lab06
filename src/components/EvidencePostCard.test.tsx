import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Post } from '../types/post.ts';
import { EvidencePostCard } from './EvidencePostCard.tsx';

const POST: Post = {
  _id: '665f00000000000000000001',
  authorUid: 'uid-himass',
  username: 'Himass',
  caption: 'Handcam POV, vòng 14',
  mediaUrl: 'http://localhost:9000/lab6-evidence/evidence/a.webp',
  createdAt: '2026-09-23T10:15:00.000Z',
};

afterEach(cleanup);

describe('EvidencePostCard', () => {
  it('renders an article with author, time and described image', () => {
    render(<EvidencePostCard post={POST} />);
    const article = screen.getByRole('article', { name: /Himass/ });
    expect(article).toBeTruthy();
    const time = article.querySelector('time');
    expect(time?.getAttribute('dateTime')).toBe(POST.createdAt);
    const img = screen.getByRole('img', { name: POST.caption });
    expect(img.getAttribute('src')).toBe(POST.mediaUrl);
    expect(img.getAttribute('loading')).toBe('lazy');
  });

  it.each([['Thích'], ['Xác minh']])(
    '%s is a type="button" toggle whose aria-pressed flips',
    (name) => {
      render(<EvidencePostCard post={POST} />);
      const button = screen.getByRole('button', { name });
      expect(button.getAttribute('type')).toBe('button');
      expect(button.getAttribute('aria-pressed')).toBe('false');
      fireEvent.click(button);
      expect(button.getAttribute('aria-pressed')).toBe('true');
      fireEvent.click(button);
      expect(button.getAttribute('aria-pressed')).toBe('false');
    }
  );

  it('shows a verified badge only while Verify is pressed', () => {
    render(<EvidencePostCard post={POST} />);
    expect(screen.queryByText('Đã xác minh')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Xác minh' }));
    expect(screen.getByText('Đã xác minh')).toBeTruthy();
  });

  it('labels the Share button with the post author', () => {
    render(<EvidencePostCard post={POST} />);
    const share = screen.getByRole('button', {
      name: 'Chia sẻ bài của Himass',
    });
    expect(share.getAttribute('type')).toBe('button');
    expect(share.hasAttribute('aria-pressed')).toBe(false);
  });
});

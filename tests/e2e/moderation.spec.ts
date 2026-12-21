import { expect, test } from '@playwright/test';
import { CORS, signIn, stubAuthEmulator, stubRoles } from './stubs.ts';

// A2 in Chromium: the native remove dialog (Escape, focus return) and a
// removal that drops the post. The API is stubbed; the server-side role
// check, transaction and audit row are covered by the Vitest API suite.
const POST = {
  _id: '665f00000000000000000021',
  authorUid: 'seed-fan',
  username: 'Fan S3T',
  caption: 'Ảnh lạc đề (hư cấu).',
  mediaUrl: 'http://localhost:5175/seed/evidence-2.svg',
  createdAt: '2026-12-22T08:00:00.000Z',
};

test('a moderator cancels with Escape, then removes a post with a reason', async ({ page }) => {
  const removals: { url: string; reason: string }[] = [];
  await stubAuthEmulator(page);
  await page.route('**/api/v2/posts', (route) => route.fulfill({ headers: CORS, json: [POST] }));
  await stubRoles(page, ['member', 'moderator']);
  await page.route('**/api/v2/posts/*', (route) => {
    removals.push({ url: route.request().url(), ...route.request().postDataJSON() });
    return route.fulfill({ headers: CORS, json: { removed: POST._id } });
  });

  await signIn(page);
  const open = page.getByRole('button', { name: 'Gỡ bài của Fan S3T' });
  await open.click();
  const dialog = page.getByRole('dialog', { name: 'Gỡ bài của Fan S3T' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();

  await open.click();
  await dialog.getByLabel('Lý do gỡ').fill('Không liên quan trận đấu.');
  await dialog.getByRole('button', { name: 'Gỡ bài' }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByRole('article', { name: 'Fan S3T' })).toHaveCount(0);
  expect(removals).toEqual([
    { url: expect.stringContaining(`/api/v2/posts/${POST._id}`), reason: 'Không liên quan trận đấu.' },
  ]);
});

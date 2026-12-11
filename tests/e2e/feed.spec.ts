import { expect, test, type Page } from '@playwright/test';

// The feed API is stubbed so the suite needs no MongoDB or API server;
// the page itself is the production build served by `vite preview`.
const POSTS = [
  {
    _id: '665f00000000000000000003',
    authorUid: 'seed-moderator',
    username: 'Moderator S3T',
    caption: 'Khung hình đối chiếu thời điểm ban với handcam (hư cấu).',
    mediaUrl: 'http://localhost:5175/seed/evidence-3.svg',
    createdAt: '2026-09-23T10:30:00.000Z',
  },
  {
    _id: '665f00000000000000000002',
    authorUid: 'seed-tanvuu',
    username: 'TanVuu',
    caption: 'Ảnh chụp overlay độ giật dọc ở vòng 14 (hư cấu).',
    mediaUrl: 'http://localhost:5175/seed/evidence-2.svg',
    createdAt: '2026-09-23T09:50:00.000Z',
  },
];

const consoleErrors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  consoleErrors.set(page, errors);
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  await page.route('**/api/v2/posts', (route) =>
    route.fulfill({
      json: POSTS,
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  );
});

test.afterEach(({ page }) => {
  expect(consoleErrors.get(page)).toEqual([]);
});

async function openFeed(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('article')).toHaveCount(POSTS.length);
}

test('exposes landmarks and a heading outline', async ({ page }) => {
  await openFeed(page);
  await expect(page.locator('body')).toMatchAriaSnapshot(`
    - banner:
      - button "Đăng nhập"
    - main:
      - heading "Bảng tin bằng chứng cộng đồng" [level=1]
      - region "Nhật ký sự cố":
        - heading "Nhật ký sự cố" [level=2]
      - region "Gửi bằng chứng":
        - heading "Gửi bằng chứng" [level=2]
      - region "Bảng tin bằng chứng":
        - heading "Bảng tin bằng chứng" [level=2]
        - list:
          - listitem:
            - article "Moderator S3T":
              - heading "Moderator S3T" [level=3]
          - listitem:
            - article "TanVuu":
              - heading "TanVuu" [level=3]
  `);
  await expect(page.getByRole('main')).toHaveCount(1);
});

test('names every button', async ({ page }) => {
  await openFeed(page);
  const buttons = await page.getByRole('button').all();
  expect(buttons.length).toBeGreaterThan(0);
  for (const button of buttons) {
    await expect(button).toHaveAccessibleName(/\S/);
  }
  await expect(
    page.getByRole('button', { name: 'Chia sẻ bài của TanVuu' })
  ).toBeVisible();
});

test('toggles Like and Verify with the keyboard', async ({ page }) => {
  await openFeed(page);
  const card = page.getByRole('article', { name: 'TanVuu' });
  for (const name of ['Thích', 'Xác minh']) {
    const toggle = card.getByRole('button', { name, exact: true });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Space');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  }
});

test('labels the upload form and locks it when signed out', async ({ page }) => {
  await openFeed(page);
  const form = page.getByRole('region', { name: 'Gửi bằng chứng' });
  await expect(form.getByLabel(/Ảnh bằng chứng/)).toBeDisabled();
  await expect(form.getByLabel('Mô tả')).toBeDisabled();
  await expect(
    form.getByRole('button', { name: 'Đăng bằng chứng' })
  ).toBeDisabled();
});

test('opens one real-time socket per page load', async ({ page }) => {
  const sockets: string[] = [];
  page.on('websocket', (ws) => sockets.push(ws.url()));
  await openFeed(page);
  await expect.poll(() => sockets.length).toBe(1);
});

test('has no horizontal scroll at 375 px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openFeed(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBe(0);
});

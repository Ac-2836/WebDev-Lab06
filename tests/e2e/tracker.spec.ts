import { expect, test, type Page } from '@playwright/test';

// Streak-edge assertions (slide 32) on the production build. The matches
// API is stubbed per test; soketi provides the one real-time socket.
const TEAM = 'Man Dan FC';

const row = (team: string, points: number, goalsFor = 5, goalsAgainst = 5) => ({
  team,
  played: 3,
  won: 0,
  drawn: 0,
  lost: 0,
  goalsFor,
  goalsAgainst,
  points,
});

const match = (matchday: number, goalsFor: number, goalsAgainst: number) => ({
  _id: `66c00000000000000000000${matchday}`,
  matchday,
  date: `2026-09-0${matchday}T19:00:00.000Z`,
  opponent: `Đối thủ ${matchday}`,
  home: true,
  goalsFor,
  goalsAgainst,
  table: [row('Alpha', 9), row('Bravo', 6), row(TEAM, 3, 4, 8), row('Charlie', 1)],
  reactions: [{ _id: `r${matchday}`, author: 'CĐV #12', text: `Cảm xúc vòng ${matchday} (hư cấu).` }],
});

const consoleErrors = new WeakMap<Page, string[]>();

test.beforeEach(({ page }) => {
  const errors: string[] = [];
  consoleErrors.set(page, errors);
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
});

test.afterEach(({ page }) => {
  expect(consoleErrors.get(page)).toEqual([]);
});

async function openTracker(page: Page, matches: unknown[]) {
  await page.route('**/api/v2/mandan/matches', (route) =>
    route.fulfill({ json: matches, headers: { 'Access-Control-Allow-Origin': '*' } })
  );
  await page.goto('/?view=tracker');
  await expect(page.getByRole('table')).toBeVisible();
}

const streakRegion = (page: Page) => page.getByRole('region', { name: 'Chuỗi thua' });

test('counts an active losing streak up to the latest match', async ({ page }) => {
  await openTracker(page, [match(3, 0, 2), match(1, 2, 0), match(2, 1, 3)]);
  await expect(streakRegion(page)).toContainText('Hiện tại: 2 trận');
  await expect(streakRegion(page)).toContainText('Dài nhất: 2 trận');
  await expect(page.getByText('Cảm xúc vòng 3 (hư cấu).')).toBeVisible();
});

test('ends the streak on a draw but keeps the longest', async ({ page }) => {
  await openTracker(page, [match(1, 0, 1), match(2, 0, 2), match(3, 0, 0)]);
  await expect(streakRegion(page)).toContainText('Hiện tại: 0 trận');
  await expect(streakRegion(page)).toContainText('Dài nhất: 2 trận');
});

test('marks second from bottom in text inside a labelled table', async ({ page }) => {
  await openTracker(page, [match(1, 1, 2)]);
  const table = page.getByRole('table');
  await expect(table.locator('caption')).toHaveText('Bảng xếp hạng sau vòng 1');
  await expect(table.getByRole('columnheader')).toHaveText([
    'Hạng',
    'Đội',
    'Trận',
    'Hiệu số',
    'Điểm',
    'Ghi chú',
  ]);
  const ours = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: TEAM }) });
  await expect(ours).toContainText('Áp chót, Xuống hạng');
  await expect(page.getByRole('region', { name: 'Vị trí' })).toContainText('3/4');
  await expect(page.getByRole('region', { name: 'Vị trí' })).toContainText(
    'Cách nhóm an toàn: 3 điểm'
  );
});

test('has its own url, one socket and no horizontal scroll at 375 px', async ({ page }) => {
  let sockets = 0;
  page.on('websocket', () => (sockets += 1));
  await page.setViewportSize({ width: 375, height: 812 });
  await openTracker(page, [match(1, 1, 2), match(2, 0, 1)]);

  await expect(page.getByRole('link', { name: 'Man Dan FC' })).toHaveAttribute(
    'aria-current',
    'page'
  );
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBe(0);
  expect(sockets).toBe(1);
});

test('falls back to the feed for an unknown view', async ({ page }) => {
  await page.route('**/api/v2/posts', (route) =>
    route.fulfill({ json: [], headers: { 'Access-Control-Allow-Origin': '*' } })
  );
  await page.goto('/?view=unknown');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Bảng tin bằng chứng cộng đồng' })
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Bảng tin' })).toHaveAttribute(
    'aria-current',
    'page'
  );
});

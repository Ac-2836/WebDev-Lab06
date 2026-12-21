import { expect, test, type Page } from '@playwright/test';
import { CORS, USER, stubAuthEmulator } from './stubs.ts';

// A1 (slide 36) in real Chromium: the IndexedDB queue survives a reload,
// the browser's own `online` event flushes it once, and a double click
// sends one request. API and storage are stubbed; nothing real is posted.
const CAPTION = 'Bằng chứng gửi lúc mất mạng (hư cấu).';
const MEDIA = 'http://localhost:5175/seed/evidence-2.svg';

interface Api {
  /** 'down': sign fails at the network level; 'up': it answers. */
  network: 'down' | 'up';
  signs: number;
  creates: { clientRequestId: string }[];
}

async function stubApi(page: Page): Promise<Api> {
  const api: Api = { network: 'down', signs: 0, creates: [] };
  await page.route('**/api/v2/media/sign', (route) => {
    api.signs += 1;
    if (api.network === 'down') return route.abort('internetdisconnected');
    return route.fulfill({
      headers: CORS,
      json: {
        uploadUrl: 'http://localhost:9000/lab6-evidence/evidence/e2e.png',
        publicUrl: MEDIA,
        expiresIn: 120,
      },
    });
  });
  await page.route('http://localhost:9000/**', (route) =>
    route.fulfill({ status: 200, headers: CORS, body: '' })
  );
  await page.route('**/api/v2/posts', (route) => {
    if (route.request().method() !== 'POST') {
      return route.fulfill({ headers: CORS, json: [] });
    }
    const body = route.request().postDataJSON() as { clientRequestId: string };
    api.creates.push(body);
    return route.fulfill({
      status: 201,
      headers: CORS,
      json: {
        _id: `665f0000000000000000000${api.creates.length}`,
        authorUid: USER.uid,
        username: USER.name,
        caption: CAPTION,
        mediaUrl: MEDIA,
        createdAt: '2026-12-22T09:00:00.000Z',
        clientRequestId: body.clientRequestId,
      },
    });
  });
  return api;
}

async function signIn(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Email').fill(USER.email);
  // Stubbed emulator: any value is accepted, nothing real is sent.
  await dialog.getByLabel('Mật khẩu').fill(`e2e-${Date.now()}`);
  await dialog.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page.getByRole('button', { name: 'Đăng xuất' })).toBeVisible();
}

async function fillEvidence(page: Page) {
  await page.getByLabel(/Ảnh bằng chứng/).setInputFiles({
    name: 'frame.png',
    mimeType: 'image/png',
    buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  });
  await page.getByLabel('Mô tả').fill(CAPTION);
}

const queuedCard = (page: Page) =>
  page.getByRole('article').filter({ hasText: 'Chờ đồng bộ' });

const storedCount = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const req = indexedDB.open('lab6-offline');
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('uploads')) return resolve(0);
          const count = db.transaction('uploads').objectStore('uploads').count();
          count.onsuccess = () => resolve(count.result);
          count.onerror = () => reject(count.error);
        };
        req.onerror = () => reject(req.error);
      })
  );

test.beforeEach(async ({ page }) => {
  await stubAuthEmulator(page);
});

test('keeps an offline publish across a reload and sends it once when online', async ({
  page,
  context,
}) => {
  const api = await stubApi(page);
  await signIn(page);
  await fillEvidence(page);
  await page.getByRole('button', { name: 'Đăng bằng chứng' }).click();

  await expect(queuedCard(page)).toHaveCount(1);
  await expect(queuedCard(page)).toContainText(CAPTION);
  await expect(page.getByText(/sẽ tự gửi khi có mạng/)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(await storedCount(page)).toBe(1);

  // Still no network after a reload: the card comes back from IndexedDB.
  await page.reload();
  await expect(queuedCard(page)).toHaveCount(1);
  expect(api.creates).toHaveLength(0);

  // The browser goes offline and back: its own `online` event flushes.
  await context.setOffline(true);
  api.network = 'up';
  await context.setOffline(false);

  await expect(queuedCard(page)).toHaveCount(0);
  await expect(page.getByRole('article').filter({ hasText: CAPTION })).toHaveCount(1);
  expect(api.creates).toHaveLength(1);
  expect(api.creates[0]?.clientRequestId).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  );
  expect(await storedCount(page)).toBe(0);
});

// Two clicks on the element in one task: the strictest double submit. A
// coordinate double click can miss, because the progress bar that appears
// after the first click pushes the button down.
test('a double submit sends one request', async ({ page }) => {
  const api = await stubApi(page);
  api.network = 'up';
  await signIn(page);
  await fillEvidence(page);

  await page.getByRole('button', { name: 'Đăng bằng chứng' }).evaluate((button) => {
    (button as HTMLButtonElement).click();
    (button as HTMLButtonElement).click();
  });

  await expect(page.getByText('Đã đăng bằng chứng.')).toBeVisible();
  await expect(page.getByRole('article').filter({ hasText: CAPTION })).toHaveCount(1);
  expect(api.signs).toBe(1);
  expect(api.creates).toHaveLength(1);
});

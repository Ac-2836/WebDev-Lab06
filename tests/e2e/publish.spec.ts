import { expect, test, type Page, type Route } from '@playwright/test';

// Publish flow against the production build. The API, object storage and
// the Firebase Auth Emulator endpoints are all stubbed, so CI needs none of
// them; soketi still provides the one real-time socket.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
};

const EXISTING = {
  _id: '665f00000000000000000003',
  authorUid: 'seed-moderator',
  username: 'Moderator S3T',
  caption: 'Khung hình đối chiếu thời điểm ban với handcam (hư cấu).',
  mediaUrl: 'http://localhost:5175/seed/evidence-3.svg',
  createdAt: '2026-09-23T10:30:00.000Z',
};

const CAPTION = 'Khung hình mới từ trận tái đấu (hư cấu).';
const USER = { uid: 'e2e-uploader', email: 'uploader@example.test', name: 'Uploader S3T' };

const PUBLISHED = {
  _id: '665f00000000000000000009',
  authorUid: USER.uid,
  username: USER.name,
  caption: CAPTION,
  mediaUrl: 'http://localhost:5175/seed/evidence-1.svg',
  createdAt: '2026-12-21T09:00:00.000Z',
};

// The emulator issues unsigned tokens; the SDK only decodes the payload.
function unsignedIdToken() {
  const now = Math.floor(Date.now() / 1000);
  const part = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${part({ alg: 'none', typ: 'JWT' })}.${part({
    iss: 'https://securetoken.google.com/demo-lab6',
    aud: 'demo-lab6',
    sub: USER.uid,
    user_id: USER.uid,
    email: USER.email,
    name: USER.name,
    iat: now,
    exp: now + 3600,
    auth_time: now,
    firebase: { sign_in_provider: 'password' },
  })}.`;
}

async function stubAuthEmulator(page: Page) {
  await page.route('http://127.0.0.1:9199/**', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.endsWith('accounts:signInWithPassword')) {
      return route.fulfill({
        headers: CORS,
        json: {
          kind: 'identitytoolkit#VerifyPasswordResponse',
          localId: USER.uid,
          email: USER.email,
          displayName: USER.name,
          idToken: unsignedIdToken(),
          refreshToken: 'e2e-refresh',
          expiresIn: '3600',
          registered: true,
        },
      });
    }
    if (pathname.endsWith('accounts:lookup')) {
      return route.fulfill({
        headers: CORS,
        json: {
          users: [
            {
              localId: USER.uid,
              email: USER.email,
              displayName: USER.name,
              emailVerified: false,
              providerUserInfo: [],
              createdAt: '1766300000000',
              lastLoginAt: '1766300000000',
            },
          ],
        },
      });
    }
    return route.fulfill({ status: 404, headers: CORS, json: {} });
  });
}

async function stubStorage(page: Page) {
  await page.route('**/api/v2/media/sign', (route) =>
    route.fulfill({
      headers: CORS,
      json: {
        uploadUrl: 'http://localhost:9000/lab6-evidence/evidence/e2e.png',
        publicUrl: PUBLISHED.mediaUrl,
        expiresIn: 120,
      },
    })
  );
  await page.route('http://localhost:9000/**', (route) =>
    route.fulfill({ status: 200, headers: CORS, body: '' })
  );
}

const consoleErrors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  consoleErrors.set(page, errors);
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  await stubAuthEmulator(page);
  await stubStorage(page);
});

// Holds POST /posts until `release` is called with the response to send.
async function holdPostCreation(page: Page) {
  let release!: (respond: (route: Route) => Promise<void>) => void;
  const decision = new Promise<(route: Route) => Promise<void>>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v2/posts', async (route) => {
    if (route.request().method() === 'POST') {
      const respond = await decision;
      return respond(route);
    }
    return route.fulfill({ headers: CORS, json: [EXISTING] });
  });
  return release;
}

async function signInAndSubmit(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('article')).toHaveCount(1);

  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Email').fill(USER.email);
  // Stubbed emulator: any value is accepted, nothing real is sent.
  await dialog.getByLabel('Mật khẩu').fill(`e2e-${Date.now()}`);
  await dialog.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page.getByRole('button', { name: 'Đăng xuất' })).toBeVisible();

  await page.getByLabel(/Ảnh bằng chứng/).setInputFiles({
    name: 'frame.png',
    mimeType: 'image/png',
    buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  });
  await page.getByLabel('Mô tả').fill(CAPTION);
  await page.getByRole('button', { name: 'Đăng bằng chứng' }).click();
}

const pendingCard = (page: Page) =>
  page.locator('article[aria-busy="true"]');

test('shows a pending card, then the published post once', async ({ page }) => {
  const release = await holdPostCreation(page);
  await signInAndSubmit(page);

  await expect(pendingCard(page)).toHaveCount(1);
  await expect(pendingCard(page)).toContainText('Đang đăng...');
  await expect(pendingCard(page).getByRole('button')).toHaveCount(0);

  release((route) =>
    route.fulfill({ status: 201, headers: CORS, json: PUBLISHED })
  );

  await expect(pendingCard(page)).toHaveCount(0);
  await expect(page.getByRole('article')).toHaveCount(2);
  await expect(page.getByRole('article').first()).toContainText(CAPTION);
  await expect(page.getByText('Đã đăng bằng chứng.')).toBeVisible();
  expect(consoleErrors.get(page)).toEqual([]);
});

test('drops the pending card and alerts when saving fails', async ({ page }) => {
  const release = await holdPostCreation(page);
  await signInAndSubmit(page);
  await expect(pendingCard(page)).toHaveCount(1);

  release((route) =>
    route.fulfill({
      status: 500,
      headers: CORS,
      json: { error: 'Không lưu được bài (thử nghiệm)' },
    })
  );

  await expect(pendingCard(page)).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText(
    'Không lưu được bài (thử nghiệm)'
  );
  await expect(page.getByRole('article')).toHaveCount(1);
  // The failed POST itself is the only expected console error.
  expect(
    consoleErrors.get(page)?.filter((e) => !e.includes('500'))
  ).toEqual([]);
});

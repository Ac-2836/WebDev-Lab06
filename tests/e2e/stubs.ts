import { expect, type Page } from '@playwright/test';

// Shared by the e2e specs: the Firebase Auth Emulator endpoints are stubbed
// so CI needs no emulator; nothing real is signed in.
export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
};

export const USER = { uid: 'e2e-uploader', email: 'uploader@example.test', name: 'Uploader S3T' };

// The emulator issues unsigned tokens; the SDK only decodes the payload.
export function unsignedIdToken() {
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

export async function stubAuthEmulator(page: Page) {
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

export async function signIn(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Email').fill(USER.email);
  // Stubbed emulator: any value is accepted, nothing real is sent.
  await dialog.getByLabel('Mật khẩu').fill(`e2e-${Date.now()}`);
  await dialog.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page.getByRole('button', { name: 'Đăng xuất' })).toBeVisible();
}

// A signed-in feed asks GET /api/v2/me for its roles (A2).
export async function stubRoles(page: Page, roles: string[] = ['member']) {
  await page.route('**/api/v2/me', (route) =>
    route.fulfill({ headers: CORS, json: { uid: USER.uid, roles } })
  );
}

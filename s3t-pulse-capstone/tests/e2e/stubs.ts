import { expect, type Page, type Route } from '@playwright/test';
import Pusher from 'pusher';

// Shared by the specs: the API and the Firebase Auth Emulator are stubbed
// in the browser, so the suite needs no backend. Realtime deltas go through
// the soketi container (local) or service (CI) the build connects to.
export const API = 'http://localhost:3012';
export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
};
export const USER = { uid: 'e2e-fan', email: 'fan@example.test', name: 'Fan S3T' };

export const REELS = [1, 2].map((n) => ({
  _id: `66500000000000000000000${n}`,
  title: n === 1 ? 'Himass handcam POV (e2e)' : 'TanVuu handcam POV (e2e)',
  player: n === 1 ? 'himass' : 'tanvuu',
  zone: 'SEA',
  videoUrl: `/reels/reel-${n}.webm`,
  fps: n === 1 ? 59.8 : 53.4,
  verticalRecoilDeg: 14.2,
  syncOffsetMs: n === 1 ? 0 : 46,
  petitionCount: 3,
  evidence: [{ label: 'Anti-cheat ban log', detail: 'Flag (hư cấu)', source: 'Anti-cheat export' }],
  createdAt: `2026-09-23T1${4 - n}:00:00.000Z`,
}));

const row = (team: string, points: number) => ({
  team, played: 3, won: 0, drawn: 0, lost: 0, goalsFor: points, goalsAgainst: 3, points,
});
export const MATCHES = [3, 2, 1].map((matchday) => ({
  _id: `66c00000000000000000000${matchday}`,
  matchday,
  date: `2026-09-0${matchday}T19:00:00.000Z`,
  opponent: `Đối thủ ${matchday}`,
  home: matchday % 2 === 1,
  goalsFor: 0,
  goalsAgainst: 2,
  table: [row('Sao Bắc FC', 9), row('Cảng Đông', 6), row('Man Dan FC', 1), row('Thép Xanh', 0)],
}));

export const REACTIONS = [
  {
    _id: '666000000000000000000001',
    author: 'CĐV #23',
    text: 'Chuỗi thua dài hơn cả hàng chờ vé (hư cấu).',
    clientRequestId: '00000000-0000-4000-8000-000000000001',
    createdAt: '2026-11-01T12:00:00.000Z',
  },
];

export interface ApiLog {
  petitions: string[];
  reactions: unknown[];
  signs: unknown[];
  puts: string[];
}

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, headers: CORS, json: body });

/** In-memory API: GETs serve the fixtures, writes are logged. */
export async function stubApi(page: Page): Promise<ApiLog> {
  const log: ApiLog = { petitions: [], reactions: [], signs: [], puts: [] };
  const counts = new Map(REELS.map((r) => [r._id, r.petitionCount]));
  await page.route(`${API}/api/**`, async (route) => {
    const req = route.request();
    const { pathname } = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (pathname === '/api/reels') return json(route, REELS.map((r) => ({ ...r, petitionCount: counts.get(r._id) })));
    const reel = REELS.find((r) => pathname === `/api/reels/${r._id}`);
    if (reel) return json(route, { ...reel, petitionCount: counts.get(reel._id) });
    const petition = /^\/api\/reels\/([0-9a-f]{24})\/petition$/.exec(pathname);
    if (petition?.[1] && req.method() === 'POST') {
      log.petitions.push(petition[1]);
      const next = (counts.get(petition[1]) ?? 0) + 1;
      counts.set(petition[1], next);
      return json(route, { status: 'SIGNED', petitionCount: next }, 201);
    }
    if (pathname === '/api/matches') return json(route, MATCHES);
    if (pathname === '/api/reactions' && req.method() === 'GET') return json(route, REACTIONS);
    if (pathname === '/api/reactions' && req.method() === 'POST') {
      const body = req.postDataJSON() as { text: string; clientRequestId: string; mediaUrl?: string };
      log.reactions.push(body);
      return json(
        route,
        {
          _id: '666000000000000000000099',
          author: USER.name,
          text: body.text,
          clientRequestId: body.clientRequestId,
          ...(body.mediaUrl ? { mediaUrl: body.mediaUrl } : {}),
          createdAt: new Date().toISOString(),
        },
        201
      );
    }
    if (pathname === '/api/media/sign') {
      log.signs.push(req.postDataJSON());
      return json(route, {
        uploadUrl: 'http://localhost:9000/lab6-evidence/reactions/e2e-fan/a.png?X-Amz-Signature=e2e',
        publicUrl: 'http://localhost:9000/lab6-evidence/reactions/e2e-fan/a.png',
        expiresIn: 120,
      });
    }
    return json(route, { error: 'Not found' }, 404);
  });
  await page.route('http://localhost:9000/**', async (route) => {
    if (route.request().method() === 'PUT') {
      log.puts.push(route.request().url());
      return route.fulfill({ status: 200, headers: CORS });
    }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    // The uploaded photo: a 1x1 PNG.
    return route.fulfill({
      headers: { ...CORS, 'content-type': 'image/png' },
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'base64'
      ),
    });
  });
  return log;
}

// The emulator issues unsigned tokens; the SDK only decodes the payload.
function unsignedIdToken() {
  const now = Math.floor(Date.now() / 1000);
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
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
      return json(route, {
        kind: 'identitytoolkit#VerifyPasswordResponse',
        localId: USER.uid,
        email: USER.email,
        displayName: USER.name,
        idToken: unsignedIdToken(),
        refreshToken: 'e2e-refresh',
        expiresIn: '3600',
        registered: true,
      });
    }
    if (pathname.endsWith('accounts:lookup')) {
      return json(route, {
        users: [{ localId: USER.uid, email: USER.email, displayName: USER.name, providerUserInfo: [] }],
      });
    }
    return json(route, {}, 404);
  });
}

/** Signs in through the dialog with the keyboard only. */
export async function signIn(page: Page) {
  await page.getByRole('button', { name: 'Sign in' }).focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Đăng nhập' });
  await expect(dialog).toBeVisible();
  await page.keyboard.type(USER.email);
  await page.keyboard.press('Tab');
  // Stubbed emulator: any value is accepted, nothing real is sent.
  await page.keyboard.type(`e2e-${Date.now()}`);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /^Sign out/ })).toBeVisible();
}

// Server-side trigger on the same soketi app the build listens to.
const pusher = new Pusher({
  appId: 'lab6',
  key: 'lab6-key',
  secret: 'lab6-secret',
  host: 'localhost',
  port: '6002',
  useTLS: false,
  cluster: 'mt1',
});

export const triggerPulse = (event: string, data: unknown) => pusher.trigger('pulse', event, data);

/** Fails the test on any console error or uncaught page error. */
export function watchConsole(page: Page) {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

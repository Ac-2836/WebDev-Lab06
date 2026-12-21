import { expect, test, type Page } from '@playwright/test';
import { REELS, signIn, stubApi, stubAuthEmulator, triggerPulse, watchConsole } from './stubs.ts';

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = watchConsole(page);
});
test.afterEach(() => {
  expect(errors).toEqual([]);
});

const reelCard = (page: Page, n: 0 | 1) => page.getByRole('article', { name: REELS[n]?.title });

test('keyboard: the skip link moves focus to main, the dialog closes with Escape', async ({ page }) => {
  await stubApi(page);
  await stubAuthEmulator(page);
  await page.goto('/');

  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();

  const signInButton = page.getByRole('button', { name: 'Sign in' });
  await signInButton.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Đăng nhập' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(signInButton).toBeFocused();
});

test('petition: signs once and follows live counts from Pusher', async ({ page }) => {
  const log = await stubApi(page);
  await stubAuthEmulator(page);
  await page.goto('/');
  await signIn(page);

  await reelCard(page, 0).getByRole('button', { name: 'Sign petition' }).click();
  await expect(reelCard(page, 0).getByText('4 signatures')).toBeVisible();
  await expect(reelCard(page, 0).getByRole('button', { name: 'Signed' })).toBeDisabled();
  expect(log.petitions).toEqual([REELS[0]?._id]);

  // Another user's signature arrives as a delta for the second reel.
  await expect(async () => {
    await triggerPulse('petition', { reelId: REELS[1]?._id, petitionCount: 42 });
    await expect(reelCard(page, 1).getByText('42 signatures')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
});

test('dossier: opens from a reel and lists its evidence', async ({ page }) => {
  await stubApi(page);
  await stubAuthEmulator(page);
  await page.goto('/');

  await reelCard(page, 0).getByRole('link', { name: 'Open dossier' }).click();

  await expect(page).toHaveURL(`/dossier/${REELS[0]?._id}`);
  await expect(page).toHaveTitle('Evidence dossier · S3T Pulse');
  await expect(page.getByRole('list', { name: 'Evidence' })).toContainText('Anti-cheat ban log');
});

test('reaction: photo goes straight to storage, the post shows once despite its delta', async ({ page }) => {
  const log = await stubApi(page);
  await stubAuthEmulator(page);
  await page.goto('/tracker');
  await signIn(page);
  await expect(page.getByText('3 consecutive losses')).toBeVisible();

  await page.getByRole('textbox', { name: 'Your reaction' }).fill('Ảnh khán đài (e2e)');
  await page.getByLabel('Photo (optional)').setInputFiles({
    name: 'stand.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    ),
  });
  await page.getByRole('button', { name: 'Post reaction' }).click();

  const feed = page.getByRole('list', { name: 'Fan reactions' });
  await expect(feed.getByText('Ảnh khán đài (e2e)')).toBeVisible();
  await expect(feed.getByRole('img', { name: 'Photo by Fan S3T' })).toBeVisible();
  expect(log.signs).toEqual([{ contentType: 'image/png', size: 70 }]);
  expect(log.puts).toHaveLength(1);
  expect(log.reactions).toEqual([
    expect.objectContaining({ text: 'Ảnh khán đài (e2e)', mediaUrl: 'http://localhost:9000/lab6-evidence/reactions/e2e-fan/a.png' }),
  ]);

  // The Change Stream delta of the same reaction must not add a second card.
  const saved = { _id: '666000000000000000000099', author: 'Fan S3T', text: 'Ảnh khán đài (e2e)', clientRequestId: '00000000-0000-4000-8000-000000000099', createdAt: new Date().toISOString() };
  await triggerPulse('reaction', saved);
  await expect(async () => {
    await triggerPulse('reaction', { ...saved, _id: '666000000000000000000098', text: 'Delta mới (e2e)' });
    await expect(feed.getByText('Delta mới (e2e)')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await expect(feed.getByText('Ảnh khán đài (e2e)')).toHaveCount(1);
});

// A stand-in for a browser agent: it collects the registered tools and
// calls them the way a WebMCP agent would.
async function installAgent(page: Page) {
  await page.addInitScript(() => {
    const tools = new Map<string, { execute: (input: unknown, client: unknown) => Promise<unknown> }>();
    const client = { requestUserInteraction: (callback: () => Promise<unknown>) => callback() };
    Object.defineProperty(navigator, 'modelContext', {
      value: {
        registerTool: (tool: { name: string; execute: (i: unknown, c: unknown) => Promise<unknown> }) =>
          tools.set(tool.name, tool),
        unregisterTool: (name: string) => tools.delete(name),
      },
    });
    (window as unknown as { agentCall: unknown }).agentCall = (name: string, input: unknown) => {
      const tool = tools.get(name);
      if (!tool) return Promise.reject(new Error(`no tool ${name}`));
      return tool.execute(input, client).then(
        (value) => ({ ok: true, value }),
        (err: Error) => ({ ok: false, error: err.message })
      );
    };
  });
}

type AgentResult = { ok: boolean; value?: unknown; error?: string };
const agentCall = (page: Page, name: string, input: unknown) =>
  page.evaluate(
    ([n, i]) => (window as unknown as { agentCall: (n: string, i: unknown) => Promise<AgentResult> }).agentCall(n as string, i),
    [name, input] as const
  );

test('webmcp: reads freely, writes only after the user allows it', async ({ page }) => {
  await installAgent(page);
  const log = await stubApi(page);
  await stubAuthEmulator(page);
  await page.goto('/');
  await signIn(page);

  const reels = await agentCall(page, 'list_reels', { player: 'himass' });
  expect(reels).toMatchObject({ ok: true, value: [{ id: REELS[0]?._id, badge: 'NOMINAL' }] });

  const denied = agentCall(page, 'sign_petition', { reelId: REELS[0]?._id });
  const dialog = page.getByRole('dialog', { name: 'Allow the AI agent to act?' });
  await expect(dialog).toContainText(`Sign the petition for "${REELS[0]?.title}"`);
  await dialog.getByRole('button', { name: 'Deny' }).click();
  expect(await denied).toMatchObject({ ok: false, error: expect.stringMatching(/declined/) });
  expect(log.petitions).toEqual([]);

  const allowed = agentCall(page, 'sign_petition', { reelId: REELS[0]?._id });
  await dialog.getByRole('button', { name: 'Allow' }).click();
  expect(await allowed).toMatchObject({ ok: true, value: { status: 'SIGNED', petitionCount: 4 } });
  expect(log.petitions).toEqual([REELS[0]?._id]);

  const escaped = agentCall(page, 'post_fan_reaction', { text: 'Cố lên (e2e)' });
  await expect(dialog).toContainText('Post this fan reaction: "Cố lên (e2e)"');
  await page.keyboard.press('Escape');
  expect(await escaped).toMatchObject({ ok: false });
  expect(log.reactions).toEqual([]);
});

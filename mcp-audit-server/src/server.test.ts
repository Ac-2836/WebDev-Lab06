// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuditServer } from './server.ts';

// Contract (slides 20 and 31, project-rules section 9):
//   createAuditServer({ root }) -> McpServer exposing exactly three tools:
//   - scan_env_secrets({ dir })     readOnlyHint true. structuredContent
//       { dir, scannedFiles, findings[] }; findings -> isError true; the
//       secret value is never echoed.
//   - audit_wcag_route({ url })     readOnlyHint true. Headless Chromium,
//       locator('body').ariaSnapshot(), findAriaViolations. Result
//       { url, violationCount, violations[] }; violations -> isError true.
//       Only http(s) on localhost / 127.0.0.1 (plus AUDIT_ALLOWED_HOSTS);
//       anything else -> isError true without opening a browser.
//   - propose_a11y_patch({ file })  readOnlyHint false, destructiveHint
//       false. Writes the patched .tsx/.jsx file inside root and returns
//       { file, diff, fixed[], manual[] }. A file outside root, a missing
//       file or another extension -> isError true, nothing written.
//   - measure_web_vitals({ url })   readOnlyHint true (A3, slide 38). Same
//       host rule as audit_wcag_route. Headless Chromium: LCP and CLS from
//       PerformanceObserver, and the longest Event Timing entry for one
//       click on the first button in main (an INP sample, 0 under the 16 ms
//       threshold, null without a button). Over the "good" limits (LCP
//       2500 ms, CLS 0.1, interaction 200 ms) -> isError true.
//   Every result also carries a text copy; errors never crash the server.
const AWS_KEY = 'AKIA' + 'IOSFODNN7EXAMPLE';

const FIXTURES: Record<string, string> = {
  'clean/.gitignore': 'node_modules\n.env\n',
  'clean/.env': 'PORT=3002\n',
  'clean/src/Like.tsx':
    '<button type="button" aria-pressed={liked} onClick={toggle}>Thích</button>\n',
  'leaky/.gitignore': 'node_modules\n',
  'leaky/src/config.ts': `export const key = '${AWS_KEY}';\n`,
  'patch/src/Toolbar.tsx':
    '<button onClick={save}>Lưu</button>\n<button onClick={share}><Share2 aria-hidden="true" /></button>\n',
  'patch/src/notes.md': '# notes\n',
};

const PAGES: Record<string, string> = {
  '/clean': '<main><h1>Bảng tin</h1><button type="button">Thích</button></main>',
  '/vitals-fast':
    '<main><h1>Bảng tin</h1><p>Nội dung</p><button type="button" onclick="this.textContent=\'Đã thích\'">Thích</button></main>',
  '/vitals-slow':
    '<main><h1>Bảng tin</h1><button type="button" onclick="const t=performance.now();while(performance.now()-t<300){}">Chậm</button></main>',
  '/vitals-disabled':
    '<main><h1>Bảng tin</h1><form><button type="submit" disabled>Đăng</button></form><button type="button">Thích</button></main>',
  '/vitals-none': '<main><h1>Chỉ có chữ</h1><p>Không có nút.</p></main>',
  '/defects':
    '<main><h2>Không có h1</h2><button type="button"><svg aria-hidden="true"></svg></button><input type="text"></main>',
};

let root: string;
let client: Client;
let site: Server;
let base: string;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'mcp-dev-agent-'));
  for (const [path, content] of Object.entries(FIXTURES)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
  site = createServer((req, res) => {
    const body = PAGES[req.url ?? ''];
    res.writeHead(body ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><html lang="vi"><title>t</title>${body ?? ''}</html>`);
  });
  await new Promise<void>((done) => site.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;

  const server = createAuditServer({ root });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: 'dev-agent-test', version: '1.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
});

afterAll(async () => {
  await client.close();
  await new Promise((done) => site.close(done));
  await rm(root, { recursive: true, force: true });
});

const call = (name: string, args: Record<string, string>) =>
  client.callTool({ name, arguments: args });

const textOf = (result: Awaited<ReturnType<typeof call>>) =>
  result.content.map((b) => (b.type === 'text' ? b.text : '')).join('\n');

const out = <T,>(result: Awaited<ReturnType<typeof call>>) =>
  result.structuredContent as unknown as T;

describe('dev agent mcp server', () => {
  it('lists exactly the four tools with their annotations', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      'audit_wcag_route',
      'measure_web_vitals',
      'propose_a11y_patch',
      'scan_env_secrets',
    ]);
    const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
    expect(byName.scan_env_secrets?.annotations?.readOnlyHint).toBe(true);
    expect(byName.audit_wcag_route?.annotations?.readOnlyHint).toBe(true);
    expect(byName.measure_web_vitals?.annotations?.readOnlyHint).toBe(true);
    expect(byName.propose_a11y_patch?.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: false,
    });
    for (const tool of tools) {
      expect(tool.description).toMatch(/\S/);
      expect(tool.outputSchema?.properties).toBeDefined();
    }
  });

  describe('scan_env_secrets', () => {
    it('passes the clean fixture', async () => {
      const result = await call('scan_env_secrets', { dir: 'clean' });
      expect(result.isError).toBeFalsy();
      expect(out<{ findings: unknown[] }>(result).findings).toEqual([]);
    });

    it('reports a planted key without echoing it', async () => {
      const result = await call('scan_env_secrets', { dir: 'leaky' });
      expect(result.isError).toBe(true);
      expect(out<{ findings: { rule: string }[] }>(result).findings).toEqual([
        expect.objectContaining({ file: 'src/config.ts', rule: 'aws-access-key' }),
      ]);
      expect(JSON.stringify(result)).not.toContain(AWS_KEY);
    });
  });

  describe('audit_wcag_route', () => {
    it('passes a clean page', async () => {
      const result = await call('audit_wcag_route', { url: `${base}/clean` });
      expect(result.isError).toBeFalsy();
      expect(out<{ violationCount: number }>(result).violationCount).toBe(0);
      expect(textOf(result)).toMatch(/\S/);
    }, 30_000);

    it('finds the planted defects through the accessibility tree', async () => {
      const result = await call('audit_wcag_route', { url: `${base}/defects` });
      expect(result.isError).toBe(true);
      const output = out<{ url: string; violationCount: number; violations: { rule: string }[] }>(result);
      expect(output.url).toBe(`${base}/defects`);
      expect(output.violations.map((v) => v.rule).sort()).toEqual([
        'missing-h1',
        'unlabelled-field',
        'unnamed-control',
      ]);
      expect(output.violationCount).toBe(3);
    }, 30_000);

    it.each([
      ['a host outside the allowlist', 'https://example.com/'],
      ['a non-http scheme', 'file:///etc/passwd'],
      ['text that is not a url', 'localhost'],
    ])('refuses %s', async (_label, url) => {
      const result = await call('audit_wcag_route', { url });
      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/\S/);
    });
  });

  describe('propose_a11y_patch', () => {
    it('writes the fix and returns the diff and the manual issues', async () => {
      const result = await call('propose_a11y_patch', { file: 'patch/src/Toolbar.tsx' });
      expect(result.isError).toBeFalsy();
      const output = out<{
        file: string;
        diff: string;
        fixed: { rule: string }[];
        manual: { rule: string }[];
      }>(result);
      expect(output.file).toBe('patch/src/Toolbar.tsx');
      expect(output.diff).toContain('+<button type="button" onClick={save}>Lưu</button>');
      expect(output.fixed).toHaveLength(2);
      expect(output.manual.map((f) => f.rule)).toEqual(['icon-button-no-label']);
      expect(await readFile(join(root, 'patch/src/Toolbar.tsx'), 'utf8')).toBe(
        '<button type="button" onClick={save}>Lưu</button>\n<button type="button" onClick={share}><Share2 aria-hidden="true" /></button>\n'
      );
    });

    it.each([
      ['a path outside the root', '../escape.tsx'],
      ['a missing file', 'patch/src/Nope.tsx'],
      ['a non-jsx file', 'patch/src/notes.md'],
    ])('answers isError for %s and writes nothing', async (_label, file) => {
      const result = await call('propose_a11y_patch', { file });
      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/\S/);
    });

    it('keeps serving after an error', async () => {
      await call('propose_a11y_patch', { file: '../escape.tsx' });
      const next = await call('scan_env_secrets', { dir: 'clean' });
      expect(next.isError).toBeFalsy();
    });
  });

  describe('measure_web_vitals', () => {
    interface Vitals {
      url: string;
      lcpMs: number | null;
      cls: number;
      interaction: { target: string; durationMs: number } | null;
    }

    it('reports LCP, CLS and a click sample for a fast page', async () => {
      const result = await call('measure_web_vitals', { url: `${base}/vitals-fast` });

      expect(result.isError).toBeFalsy();
      const vitals = out<Vitals>(result);
      expect(vitals.lcpMs).toBeGreaterThan(0);
      expect(vitals.cls).toBeGreaterThanOrEqual(0);
      expect(vitals.cls).toBeLessThanOrEqual(0.1);
      expect(vitals.interaction).toMatchObject({ target: 'Thích' });
      expect(vitals.interaction?.durationMs).toBeLessThan(200);
      expect(textOf(result)).toMatch(/LCP \d+ ms/);
    });

    it('flags a click handler that blocks the main thread', async () => {
      const result = await call('measure_web_vitals', { url: `${base}/vitals-slow` });

      expect(result.isError).toBe(true);
      expect(out<Vitals>(result).interaction?.durationMs).toBeGreaterThanOrEqual(250);
      expect(textOf(result)).toMatch(/interaction .* over 200 ms/);
    });

    // Found by the live reviewer run on PR 7: the feed's first button is the
    // disabled publish button, and clicking it waited 30 s for a timeout.
    it('clicks the first enabled button, skipping a disabled one', async () => {
      const result = await call('measure_web_vitals', { url: `${base}/vitals-disabled` });

      expect(result.isError).toBeFalsy();
      expect(out<Vitals>(result).interaction).toMatchObject({ target: 'Thích' });
    });

    it('has no click sample on a page without a button', async () => {
      const result = await call('measure_web_vitals', { url: `${base}/vitals-none` });

      expect(out<Vitals>(result).interaction).toBeNull();
    });

    it('refuses a host outside the allowlist', async () => {
      const result = await call('measure_web_vitals', { url: 'https://example.com/' });

      expect(result.isError).toBe(true);
      expect(textOf(result)).toMatch(/not allowed/);
    });
  });
});

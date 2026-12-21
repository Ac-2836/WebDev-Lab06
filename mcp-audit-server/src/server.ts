import { readFile, writeFile } from 'node:fs/promises';
import { McpServer, type CallToolResult } from '@modelcontextprotocol/server';
import { chromium } from '@playwright/test';
import { z } from 'zod';
import { proposeA11yPatch } from './a11y-patch.ts';
import { findAriaViolations } from './aria-violations.ts';
import { findEnvLeaks } from './scanners.ts';
import { readProjectFiles, resolveInsideRoot, resolveScanDir } from './walk.ts';

const FindingSchema = z.object({
  file: z.string(),
  line: z.number().int(),
  rule: z.string(),
  message: z.string(),
});

const ViolationSchema = z.object({
  rule: z.string(),
  role: z.string(),
  name: z.string(),
  line: z.number().int(),
  message: z.string(),
});

const failure = (text: string) => ({
  isError: true,
  content: [{ type: 'text' as const, text }],
});

const DEFAULT_HOSTS = ['localhost', '127.0.0.1'];

interface AuditServerOptions {
  root: string;
  /** Extra hosts audit_wcag_route may open; defaults to AUDIT_ALLOWED_HOSTS. */
  allowedHosts?: string[];
}

export function createAuditServer({
  root,
  allowedHosts = process.env.AUDIT_ALLOWED_HOSTS?.split(',').map((h) => h.trim()) ?? [],
}: AuditServerOptions) {
  const server = new McpServer({ name: 'mcp-audit-server', version: '3.0.0' });
  const hosts = new Set([...DEFAULT_HOSTS, ...allowedHosts.filter(Boolean)]);

  // Tool errors become an isError frame the agent can read; never a crash.
  const guarded =
    <A,>(name: string, run: (args: A) => Promise<CallToolResult>) =>
    async (args: A): Promise<CallToolResult> => {
      try {
        return await run(args);
      } catch (err) {
        console.error(`${name} failed:`, err);
        return failure(`${name} failed: ${(err as Error).message}`);
      }
    };

  server.registerTool(
    'scan_env_secrets',
    {
      description:
        'Flags hardcoded AWS-style keys, private key blocks, *.herokuapp.com URLs and .env files not covered by .gitignore. Never echoes secret values.',
      inputSchema: z.object({
        dir: z.string().min(1).describe('Directory to scan, relative to the project root (e.g. "src")'),
      }),
      outputSchema: z.object({
        dir: z.string(),
        scannedFiles: z.number().int(),
        findings: z.array(FindingSchema),
      }),
      annotations: { readOnlyHint: true },
    },
    guarded('scan_env_secrets', async ({ dir }: { dir: string }) => {
      const target = await resolveScanDir(root, dir);
      if ('error' in target) return failure(target.error);
      const files = await readProjectFiles(target.abs);
      const findings = findEnvLeaks(files);
      const text =
        findings.length === 0
          ? `scan_env_secrets: ${files.length} files in "${dir}", no findings`
          : `scan_env_secrets: ${findings.length} finding(s) in "${dir}"\n` +
            findings.map((f) => `${f.file}:${f.line} [${f.rule}] ${f.message}`).join('\n');
      return {
        isError: findings.length > 0,
        content: [{ type: 'text' as const, text }],
        structuredContent: { dir, scannedFiles: files.length, findings },
      };
    })
  );

  server.registerTool(
    'audit_wcag_route',
    {
      description:
        'Opens a local page in headless Chromium and checks its accessibility tree: unnamed buttons and links, unlabelled form fields, missing or repeated h1, skipped heading levels. Only localhost URLs unless AUDIT_ALLOWED_HOSTS lists more.',
      inputSchema: z.object({
        url: z.string().min(1).describe('Page URL, e.g. http://localhost:5175/'),
      }),
      outputSchema: z.object({
        url: z.string(),
        violationCount: z.number().int(),
        violations: z.array(ViolationSchema),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    guarded('audit_wcag_route', async ({ url }: { url: string }) => {
      const parsed = URL.canParse(url) ? new URL(url) : null;
      if (!parsed || !/^https?:$/.test(parsed.protocol)) {
        return failure(`"${url}" is not an http(s) URL`);
      }
      if (!hosts.has(parsed.hostname)) {
        return failure(`host "${parsed.hostname}" is not allowed; allowed: ${[...hosts].join(', ')}`);
      }

      const browser = await chromium.launch();
      try {
        const page = await browser.newPage();
        const response = await page.goto(url, { waitUntil: 'networkidle' });
        if (response && !response.ok()) {
          return failure(`${url} answered HTTP ${response.status()}`);
        }
        const violations = findAriaViolations(await page.locator('body').ariaSnapshot());
        const text =
          violations.length === 0
            ? `audit_wcag_route: ${url} has no violations`
            : `audit_wcag_route: ${violations.length} violation(s) on ${url}\n` +
              violations.map((v) => `[${v.rule}] ${v.message}`).join('\n');
        return {
          isError: violations.length > 0,
          content: [{ type: 'text' as const, text }],
          structuredContent: { url, violationCount: violations.length, violations },
        };
      } finally {
        await browser.close();
      }
    })
  );

  server.registerTool(
    'propose_a11y_patch',
    {
      description:
        'Writes a fix into one .tsx/.jsx file: adds type="button" to buttons without a type. Returns the unified diff and lists issues a human must fix (icon buttons without a label, clickable div/span). Changes files; run it only with approval.',
      inputSchema: z.object({
        file: z.string().min(1).describe('File path relative to the project root'),
      }),
      outputSchema: z.object({
        file: z.string(),
        diff: z.string(),
        fixed: z.array(FindingSchema),
        manual: z.array(FindingSchema),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    guarded('propose_a11y_patch', async ({ file }: { file: string }) => {
      const abs = resolveInsideRoot(root, file);
      if (!abs) return failure(`"${file}" is outside the project root`);
      if (!/\.(tsx|jsx)$/.test(file)) return failure(`"${file}" is not a .tsx or .jsx file`);

      const source = await readFile(abs, 'utf8');
      const { patched, diff, fixed, manual } = proposeA11yPatch(source, file);
      if (patched !== source) await writeFile(abs, patched);
      const text = [
        diff || `propose_a11y_patch: nothing to change in ${file}`,
        ...manual.map((f) => `needs a human: ${f.file}:${f.line} [${f.rule}] ${f.message}`),
      ].join('\n');
      return {
        content: [{ type: 'text' as const, text }],
        structuredContent: { file, diff, fixed, manual },
      };
    })
  );

  return server;
}

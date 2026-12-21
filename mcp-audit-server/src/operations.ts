// The three dev-agent operations, shared by the MCP server and the AI SDK
// agent so both expose the same behaviour and the same guards.
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { proposeA11yPatch } from './a11y-patch.ts';
import { findAriaViolations, type AriaViolation } from './aria-violations.ts';
import { findEnvLeaks, type Finding } from './scanners.ts';
import { readProjectFiles, resolveInsideRoot, resolveScanDir } from './walk.ts';

export type Refused = { error: string };

export const DEFAULT_AUDIT_HOSTS = ['localhost', '127.0.0.1'];

/** Hosts audit_wcag_route may open: localhost plus AUDIT_ALLOWED_HOSTS. */
export const auditHosts = (extra = process.env.AUDIT_ALLOWED_HOSTS ?? '') =>
  new Set([
    ...DEFAULT_AUDIT_HOSTS,
    ...extra.split(',').map((h) => h.trim()).filter(Boolean),
  ]);

export async function scanEnvSecrets(
  root: string,
  dir: string
): Promise<Refused | { dir: string; scannedFiles: number; findings: Finding[] }> {
  const target = await resolveScanDir(root, dir);
  if ('error' in target) return target;
  const files = await readProjectFiles(target.abs);
  return { dir, scannedFiles: files.length, findings: findEnvLeaks(files) };
}

export async function auditWcagRoute(
  url: string,
  hosts: Set<string>
): Promise<Refused | { url: string; violationCount: number; violations: AriaViolation[] }> {
  const parsed = URL.canParse(url) ? new URL(url) : null;
  if (!parsed || !/^https?:$/.test(parsed.protocol)) {
    return { error: `"${url}" is not an http(s) URL` };
  }
  if (!hosts.has(parsed.hostname)) {
    return {
      error: `host "${parsed.hostname}" is not allowed; allowed: ${[...hosts].join(', ')}`,
    };
  }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const response = await page.goto(url, { waitUntil: 'networkidle' });
    if (response && !response.ok()) {
      return { error: `${url} answered HTTP ${response.status()}` };
    }
    const violations = findAriaViolations(await page.locator('body').ariaSnapshot());
    return { url, violationCount: violations.length, violations };
  } finally {
    await browser.close();
  }
}

export async function patchA11yFile(
  root: string,
  file: string
): Promise<Refused | { file: string; diff: string; fixed: Finding[]; manual: Finding[] }> {
  const abs = resolveInsideRoot(root, file);
  if (!abs) return { error: `"${file}" is outside the project root` };
  if (!/\.(tsx|jsx)$/.test(file)) return { error: `"${file}" is not a .tsx or .jsx file` };
  const source = await readFile(abs, 'utf8').catch(() => null);
  if (source === null) return { error: `File "${file}" not found` };
  const { patched, diff, fixed, manual } = proposeA11yPatch(source, file);
  if (patched !== source) await writeFile(abs, patched);
  return { file, diff, fixed, manual };
}

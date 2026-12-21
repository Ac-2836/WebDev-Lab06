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

/** The browser tools open only http(s) pages on an allowed host. */
function refuseUrl(url: string, hosts: Set<string>): Refused | null {
  const parsed = URL.canParse(url) ? new URL(url) : null;
  if (!parsed || !/^https?:$/.test(parsed.protocol)) {
    return { error: `"${url}" is not an http(s) URL` };
  }
  if (!hosts.has(parsed.hostname)) {
    return {
      error: `host "${parsed.hostname}" is not allowed; allowed: ${[...hosts].join(', ')}`,
    };
  }
  return null;
}

export async function auditWcagRoute(
  url: string,
  hosts: Set<string>
): Promise<Refused | { url: string; violationCount: number; violations: AriaViolation[] }> {
  const refused = refuseUrl(url, hosts);
  if (refused) return refused;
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

/** Core Web Vitals "good" limits; a value over one is a problem. */
export const VITALS_LIMITS = { lcpMs: 2500, cls: 0.1, interactionMs: 200 };

export interface WebVitals {
  url: string;
  lcpMs: number | null;
  cls: number;
  /** One click on the first enabled button in main: an INP sample, not field INP. */
  interaction: { target: string; durationMs: number } | null;
}

interface VitalsProbe {
  lcp: number | null;
  cls: number;
  events: number[];
}

export async function measureWebVitals(
  url: string,
  hosts: Set<string>
): Promise<Refused | WebVitals> {
  const refused = refuseUrl(url, hosts);
  if (refused) return refused;
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    // Observers start before any page script; buffered keeps early entries.
    await page.addInitScript(() => {
      const probe: VitalsProbe = { lcp: null, cls: 0, events: [] };
      Object.assign(window, { __vitals: probe });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) probe.lcp = entry.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean };
          if (!shift.hadRecentInput) probe.cls += shift.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as PerformanceEventTiming[]) {
          if (entry.interactionId) probe.events.push(entry.duration);
        }
        // durationThreshold is in Chromium but not yet in TypeScript's DOM lib.
      }).observe({ type: 'event', buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
    });
    const response = await page.goto(url, { waitUntil: 'networkidle' });
    if (response && !response.ok()) {
      return { error: `${url} answered HTTP ${response.status()}` };
    }
    // A disabled button never becomes clickable; Playwright would wait 30 s.
    const button = page.locator('main button:enabled').first();
    let target: string | null = null;
    if ((await button.count()) > 0) {
      target = (await button.innerText()).trim();
      await button.click();
      // Event Timing entries are delivered after the next paint.
      await page.waitForTimeout(500);
    }
    const probe = await page.evaluate(
      () => (window as unknown as { __vitals: VitalsProbe }).__vitals
    );
    return {
      url,
      lcpMs: probe.lcp === null ? null : Math.round(probe.lcp),
      cls: Math.round(probe.cls * 1000) / 1000,
      // Under the 16 ms threshold the browser records no entry: report 0.
      interaction:
        target === null
          ? null
          : { target, durationMs: Math.round(Math.max(0, ...probe.events)) },
    };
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

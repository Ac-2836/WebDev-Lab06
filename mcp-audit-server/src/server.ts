import { stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import {
  findEnvLeaks,
  findWcagButtonIssues,
  type Finding,
  type SourceFile,
} from './scanners.ts';
import { readProjectFiles } from './walk.ts';

const InputSchema = z.object({
  dir: z
    .string()
    .min(1)
    .describe('Directory to scan, relative to the project root (e.g. "src")'),
});

const OutputSchema = z.object({
  dir: z.string(),
  scannedFiles: z.number().int(),
  findings: z.array(
    z.object({
      file: z.string(),
      line: z.number().int(),
      rule: z.string(),
      message: z.string(),
    })
  ),
});

const failure = (text: string) => ({
  isError: true,
  content: [{ type: 'text' as const, text }],
});

/** Resolves dir inside root, or returns why it cannot be scanned. */
async function resolveScanDir(
  root: string,
  dir: string
): Promise<{ abs: string } | { error: string }> {
  const abs = resolve(root, dir);
  const rel = relative(root, abs);
  if (rel.startsWith('..') || isAbsolute(rel)) {
    return { error: `"${dir}" is outside the project root` };
  }
  const info = await stat(abs).catch(() => null);
  if (!info?.isDirectory()) return { error: `Directory "${dir}" not found` };
  return { abs };
}

interface AuditServerOptions {
  root: string;
}

export function createAuditServer({ root }: AuditServerOptions) {
  const server = new McpServer({ name: 'mcp-audit-server', version: '2.0.0' });

  const registerScan = (
    name: string,
    description: string,
    select: (files: SourceFile[]) => SourceFile[],
    scan: (files: SourceFile[]) => Finding[]
  ) =>
    server.registerTool(
      name,
      { description, inputSchema: InputSchema, outputSchema: OutputSchema },
      async ({ dir }) => {
        try {
          const target = await resolveScanDir(root, dir);
          if ('error' in target) return failure(target.error);
          const files = select(await readProjectFiles(target.abs));
          const findings = scan(files);
          const output = { dir, scannedFiles: files.length, findings };
          const summary =
            findings.length === 0
              ? `${name}: ${files.length} files in "${dir}", no findings`
              : `${name}: ${findings.length} finding(s) in "${dir}"\n` +
                findings
                  .map((f) => `${f.file}:${f.line} [${f.rule}] ${f.message}`)
                  .join('\n');
          return {
            // Found defects are an error frame the calling agent must act on.
            isError: findings.length > 0,
            content: [{ type: 'text' as const, text: summary }],
            structuredContent: output,
          };
        } catch (err) {
          console.error(`${name} failed:`, err);
          return failure(`${name} failed: ${(err as Error).message}`);
        }
      }
    );

  registerScan(
    'check_env_leaks',
    'Flags hardcoded AWS-style keys, private key blocks, *.herokuapp.com URLs and .env files not covered by .gitignore. Never echoes secret values.',
    (files) => files,
    findEnvLeaks
  );
  registerScan(
    'audit_wcag_buttons',
    'Flags clickable <div>/<span>, <button> without type and icon-only buttons without aria-label in .tsx/.jsx files.',
    (files) => files.filter((f) => /\.(tsx|jsx)$/.test(f.path)),
    (files) => files.flatMap((f) => findWcagButtonIssues(f.content, f.path))
  );

  return server;
}

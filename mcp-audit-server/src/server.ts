import { McpServer, type CallToolResult } from '@modelcontextprotocol/server';
import { z } from 'zod';
import {
  auditHosts,
  auditWcagRoute,
  patchA11yFile,
  scanEnvSecrets,
  type Refused,
} from './operations.ts';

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

const failure = (text: string): CallToolResult => ({
  isError: true,
  content: [{ type: 'text', text }],
});

interface AuditServerOptions {
  root: string;
  /** Comma-separated extra hosts for audit_wcag_route; defaults to AUDIT_ALLOWED_HOSTS. */
  allowedHosts?: string;
}

export function createAuditServer({ root, allowedHosts }: AuditServerOptions) {
  const server = new McpServer({ name: 'mcp-audit-server', version: '3.0.0' });
  const hosts = auditHosts(allowedHosts);

  // Refusals and crashes both become an isError frame the agent can read.
  // `problems` > 0 also marks the result as an error the caller must act on.
  const respond =
    <A, R extends object>(
      name: string,
      run: (args: A) => Promise<Refused | R>,
      summarize: (output: R) => { text: string; problems: number }
    ) =>
    async (args: A): Promise<CallToolResult> => {
      try {
        const output = await run(args);
        if ('error' in output) return failure(output.error);
        const { text, problems } = summarize(output);
        return {
          isError: problems > 0,
          content: [{ type: 'text', text }],
          structuredContent: { ...output },
        };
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
    respond(
      'scan_env_secrets',
      ({ dir }: { dir: string }) => scanEnvSecrets(root, dir),
      ({ dir, scannedFiles, findings }) => ({
        problems: findings.length,
        text:
          findings.length === 0
            ? `scan_env_secrets: ${scannedFiles} files in "${dir}", no findings`
            : `scan_env_secrets: ${findings.length} finding(s) in "${dir}"\n` +
              findings.map((f) => `${f.file}:${f.line} [${f.rule}] ${f.message}`).join('\n'),
      })
    )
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
    respond(
      'audit_wcag_route',
      ({ url }: { url: string }) => auditWcagRoute(url, hosts),
      ({ url, violations }) => ({
        problems: violations.length,
        text:
          violations.length === 0
            ? `audit_wcag_route: ${url} has no violations`
            : `audit_wcag_route: ${violations.length} violation(s) on ${url}\n` +
              violations.map((v) => `[${v.rule}] ${v.message}`).join('\n'),
      })
    )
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
    respond(
      'propose_a11y_patch',
      ({ file }: { file: string }) => patchA11yFile(root, file),
      // A successful patch is not an error, even when manual issues remain.
      ({ file, diff, manual }) => ({
        problems: 0,
        text: [
          diff || `propose_a11y_patch: nothing to change in ${file}`,
          ...manual.map((f) => `needs a human: ${f.file}:${f.line} [${f.rule}] ${f.message}`),
        ].join('\n'),
      })
    )
  );

  return server;
}

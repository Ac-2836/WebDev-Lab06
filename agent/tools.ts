import { tool } from 'ai';
import { z } from 'zod';
import {
  auditHosts,
  auditWcagRoute,
  patchA11yFile,
  scanEnvSecrets,
} from '../mcp-audit-server/src/operations.ts';

/**
 * The QA agent's tools: the MCP server's three operations under the same
 * names. Every path is confined to root.
 */
export function createQaTools(root: string) {
  const hosts = auditHosts();

  return {
    scan_env_secrets: tool({
      description:
        'Read-only. Finds hardcoded keys, private keys, herokuapp URLs and un-ignored .env files.',
      inputSchema: z.object({
        dir: z.string().min(1).describe('Directory relative to the project root'),
      }),
      execute: ({ dir }) => scanEnvSecrets(root, dir),
    }),
    audit_wcag_route: tool({
      description:
        'Read-only. Opens a localhost page in headless Chromium and reports accessibility-tree violations.',
      inputSchema: z.object({
        url: z.string().min(1).describe('Page URL on localhost'),
      }),
      execute: ({ url }) => auditWcagRoute(url, hosts),
    }),
    propose_a11y_patch: tool({
      description:
        'Writes a mechanical a11y fix into one .tsx/.jsx file and returns the diff. Requires user approval.',
      inputSchema: z.object({
        file: z.string().min(1).describe('File path relative to the project root'),
      }),
      execute: async ({ file }) => {
        const result = await patchA11yFile(root, file);
        // A refused write fails the call, so the agent cannot read it as done.
        if ('error' in result) throw new Error(result.error);
        return result;
      },
    }),
  };
}

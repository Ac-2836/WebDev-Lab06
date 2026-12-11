// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuditServer } from './server.ts';

// Contract (slide 26, project-rules section 6):
//   createAuditServer({ root }) -> McpServer 'mcp-audit-server' 2.0.0 with
//   check_env_leaks({ dir }) and audit_wcag_buttons({ dir }); dir is
//   relative to root. Result: structuredContent { dir, scannedFiles,
//   findings[] } plus a text copy. Findings -> isError: true. Missing
//   directory or a path outside root -> isError: true, no crash.
// Fixtures are written to a temp dir at run time, so the repo holds no
// planted secret.
const AWS_KEY = 'AKIA' + 'IOSFODNN7EXAMPLE';

const FIXTURES: Record<string, string> = {
  'clean/.gitignore': 'node_modules\n.env\n',
  'clean/.env': 'PORT=3002\n',
  'clean/src/LikeButton.tsx':
    '<button type="button" aria-pressed={liked} onClick={toggle}>Thích</button>\n',
  'leaky/.gitignore': 'node_modules\n',
  'leaky/src/config.ts': `export const key = '${AWS_KEY}';\n`,
  'a11y/src/Share.tsx':
    '<button type="button" onClick={share}>\n  <Share2 aria-hidden="true" />\n</button>\n',
};

let root: string;
let client: Client;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'mcp-audit-'));
  for (const [path, content] of Object.entries(FIXTURES)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
  const server = createAuditServer({ root });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: 'audit-test', version: '1.0.0' });
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);
});

afterAll(async () => {
  await client.close();
  await rm(root, { recursive: true, force: true });
});

interface AuditOutput {
  dir: string;
  scannedFiles: number;
  findings: { file: string; line: number; rule: string; message: string }[];
}

const call = (name: string, dir: string) =>
  client.callTool({ name, arguments: { dir } });

const textOf = (result: Awaited<ReturnType<typeof call>>) =>
  result.content
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('\n');

describe('mcp audit server', () => {
  it('lists both tools with input and output schemas', async () => {
    const { tools } = await client.listTools();
    const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
    for (const name of ['check_env_leaks', 'audit_wcag_buttons']) {
      expect(byName[name]?.description).toEqual(expect.any(String));
      expect(byName[name]?.inputSchema.properties).toHaveProperty('dir');
      expect(byName[name]?.outputSchema?.properties).toHaveProperty('findings');
    }
  });

  it.each(['check_env_leaks', 'audit_wcag_buttons'])(
    '%s passes the clean fixture',
    async (tool) => {
      const result = await call(tool, 'clean');
      expect(result.isError).toBeFalsy();
      const output = result.structuredContent as unknown as AuditOutput;
      expect(output.findings).toEqual([]);
      expect(output.scannedFiles).toBeGreaterThan(0);
      expect(textOf(result)).not.toBe('');
    }
  );

  it('reports a planted secret as an error without echoing it', async () => {
    const result = await call('check_env_leaks', 'leaky');
    expect(result.isError).toBe(true);
    const output = result.structuredContent as unknown as AuditOutput;
    expect(output.findings).toEqual([
      expect.objectContaining({
        file: 'src/config.ts',
        line: 1,
        rule: 'aws-access-key',
      }),
    ]);
    expect(JSON.stringify(result)).not.toContain(AWS_KEY);
  });

  it('reports an unlabelled icon button as an error', async () => {
    const result = await call('audit_wcag_buttons', 'a11y');
    expect(result.isError).toBe(true);
    const output = result.structuredContent as unknown as AuditOutput;
    expect(output.findings).toEqual([
      expect.objectContaining({
        file: 'src/Share.tsx',
        line: 1,
        rule: 'icon-button-no-label',
      }),
    ]);
  });

  it.each([
    ['a missing directory', 'does-not-exist'],
    ['a path outside the root', '../'],
  ])('answers isError for %s and keeps serving', async (_label, dir) => {
    const result = await call('check_env_leaks', dir);
    expect(result.isError).toBe(true);
    expect(textOf(result)).not.toBe('');
    const next = await call('audit_wcag_buttons', 'clean');
    expect(next.isError).toBeFalsy();
  });
});

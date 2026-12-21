// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startAuditHttpServer, type AuditHttpServer } from './http.ts';

// Contract (slide 38, project-rules section 11, A3):
//   startAuditHttpServer({ root, port }) listens on 127.0.0.1 only and
//   serves the audit tools statelessly at POST /mcp (Streamable HTTP).
//   Before the MCP SDK sees a request:
//     403 no Origin, or an Origin outside the allowlist (the listener's own
//         http://127.0.0.1:<port> and http://localhost:<port>, plus
//         MCP_ALLOWED_ORIGINS)
//     403 a Host header that is not the loopback listener (DNS rebinding)
//     400 an MCP-Protocol-Version the SDK does not support
//     404 another path, 405 GET / DELETE on /mcp
//   An allowed client lists and calls the same tools as stdio, with the
//   same isError frames.
const AWS_KEY = 'AKIA' + 'IOSFODNN7EXAMPLE';

let root: string;
let mcp: AuditHttpServer;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'mcp-http-'));
  await mkdir(join(root, 'leaky/src'), { recursive: true });
  await writeFile(join(root, 'leaky/.gitignore'), 'node_modules\n');
  await writeFile(join(root, 'leaky/src/config.ts'), `export const key = '${AWS_KEY}';\n`);
  mcp = await startAuditHttpServer({ root, port: 0 });
});

afterAll(async () => {
  await mcp.close();
  await rm(root, { recursive: true, force: true });
});

const INITIALIZE = JSON.stringify({
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'http-test', version: '1.0.0' },
  },
});

// node:http, so the test can set any Origin and Host header.
function send(options: {
  method?: string;
  path?: string;
  headers?: Record<string, string>;
}): Promise<number> {
  const { port } = mcp.server.address() as AddressInfo;
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: '127.0.0.1',
        port,
        method: options.method ?? 'POST',
        path: options.path ?? '/mcp',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          ...options.headers,
        },
      },
      (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      }
    );
    req.on('error', reject);
    req.end(options.method === 'GET' || options.method === 'DELETE' ? undefined : INITIALIZE);
  });
}

describe('streamable http endpoint', () => {
  it('listens on the loopback interface only', () => {
    expect((mcp.server.address() as AddressInfo).address).toBe('127.0.0.1');
    expect(mcp.url.href).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
  });

  it('refuses a request without an Origin', async () => {
    expect(await send({})).toBe(403);
  });

  it('refuses a foreign Origin', async () => {
    expect(await send({ headers: { Origin: 'http://evil.test' } })).toBe(403);
    expect(await send({ headers: { Origin: 'http://127.0.0.1.evil.test' } })).toBe(403);
  });

  it('refuses a foreign Host even with an allowed Origin', async () => {
    expect(await send({ headers: { Origin: mcp.url.origin, Host: 'evil.test' } })).toBe(403);
  });

  it('refuses an unsupported protocol version', async () => {
    expect(
      await send({ headers: { Origin: mcp.url.origin, 'MCP-Protocol-Version': '1999-01-01' } })
    ).toBe(400);
  });

  it('answers 404 elsewhere and 405 for GET and DELETE', async () => {
    expect(await send({ path: '/other', headers: { Origin: mcp.url.origin } })).toBe(404);
    expect(await send({ method: 'GET', headers: { Origin: mcp.url.origin } })).toBe(405);
    expect(await send({ method: 'DELETE', headers: { Origin: mcp.url.origin } })).toBe(405);
  });

  it('serves the tools to an allowed client', async () => {
    const client = new Client({ name: 'http-test', version: '1.0.0' });
    await client.connect(
      new StreamableHTTPClientTransport(mcp.url, {
        requestInit: { headers: { Origin: mcp.url.origin } },
      })
    );
    try {
      const { tools } = await client.listTools();
      expect(tools.map((tool) => tool.name)).toEqual(
        expect.arrayContaining(['scan_env_secrets', 'audit_wcag_route', 'propose_a11y_patch'])
      );

      const result = await client.callTool({ name: 'scan_env_secrets', arguments: { dir: 'leaky' } });
      expect(result.isError).toBe(true);
      expect(result.structuredContent).toMatchObject({ findings: [{ file: 'src/config.ts', rule: 'aws-access-key' }] });
      expect(JSON.stringify(result)).not.toContain(AWS_KEY);
    } finally {
      await client.close();
    }
  });
});

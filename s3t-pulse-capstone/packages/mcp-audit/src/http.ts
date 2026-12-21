import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createMcpHandler, SUPPORTED_PROTOCOL_VERSIONS } from '@modelcontextprotocol/server';
import { createAuditServer } from './server.ts';

export interface AuditHttpServer {
  server: Server;
  /** http://127.0.0.1:<port>/mcp */
  url: URL;
  close: () => Promise<void>;
}

interface AuditHttpOptions {
  root: string;
  port?: number;
  /** Comma-separated extra Origins; defaults to MCP_ALLOWED_ORIGINS. */
  extraOrigins?: string;
  /** Extra hosts for audit_wcag_route; defaults to AUDIT_ALLOWED_HOSTS. */
  allowedHosts?: string;
}

const MAX_BODY_BYTES = 1_000_000;
// Hop-by-hop headers belong to this socket, not to the forwarded Request.
const SKIP_HEADERS = new Set(['host', 'connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'content-length']);

async function readBody(req: IncomingMessage): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

/**
 * Stateless Streamable HTTP (slide 38): a fresh MCP server per request,
 * listening on 127.0.0.1 only. Origin and Host are checked before the SDK
 * sees anything, so a page on another site (or a DNS-rebound name) gets 403.
 */
export async function startAuditHttpServer({
  root,
  port = 0,
  extraOrigins = process.env.MCP_ALLOWED_ORIGINS,
  allowedHosts,
}: AuditHttpOptions): Promise<AuditHttpServer> {
  const handler = createMcpHandler(() => createAuditServer({ root, allowedHosts }));
  let origins = new Set<string>();
  let hosts = new Set<string>();

  const server = createServer(async (req, res) => {
    const reject = (status: number, error: string) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error }));
    };
    try {
      if (!origins.has(req.headers.origin ?? '')) return reject(403, 'Forbidden origin');
      if (!hosts.has(req.headers.host ?? '')) return reject(403, 'Forbidden host');
      if (new URL(req.url ?? '/', 'http://localhost').pathname !== '/mcp') {
        return reject(404, 'Not found');
      }
      if (req.method !== 'POST') return reject(405, 'Method not allowed');
      const version = req.headers['mcp-protocol-version'];
      if (typeof version === 'string' && !SUPPORTED_PROTOCOL_VERSIONS.includes(version)) {
        return reject(400, `Unsupported MCP-Protocol-Version ${version}`);
      }
      const body = await readBody(req);
      if (!body) return reject(413, 'Request body too large');

      const headers = new Headers();
      for (const [name, value] of Object.entries(req.headers)) {
        if (value === undefined || SKIP_HEADERS.has(name)) continue;
        headers.set(name, Array.isArray(value) ? value.join(', ') : value);
      }
      const response = await handler.fetch(
        new Request(`http://${req.headers.host}${req.url}`, { method: 'POST', headers, body: new Uint8Array(body) })
      );
      res.writeHead(response.status, Object.fromEntries(response.headers));
      if (response.body) {
        for await (const chunk of response.body) res.write(chunk);
      }
      res.end();
    } catch (err) {
      console.error('mcp http request failed:', err);
      if (!res.headersSent) reject(500, 'Internal error');
      else res.end();
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  const actual = (server.address() as AddressInfo).port;
  hosts = new Set([`127.0.0.1:${actual}`, `localhost:${actual}`]);
  origins = new Set([
    `http://127.0.0.1:${actual}`,
    `http://localhost:${actual}`,
    ...(extraOrigins ?? '').split(',').map((o) => o.trim()).filter(Boolean),
  ]);

  return {
    server,
    url: new URL(`http://127.0.0.1:${actual}/mcp`),
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

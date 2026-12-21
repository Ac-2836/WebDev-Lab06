// Streamable HTTP entry: npm run mcp:http -- <root>. Loopback only; logs
// go to stderr like the stdio entry.
import { resolve } from 'node:path';
import { startAuditHttpServer } from './http.ts';

const root = resolve(process.argv[2] ?? process.env.AUDIT_ROOT ?? process.cwd());
const port = Number(process.env.MCP_HTTP_PORT ?? 3920);
const { url, close } = await startAuditHttpServer({ root, port });
console.error(`mcp-audit-server on ${url.href}, root ${root}`);
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => void close().then(() => process.exit(0)));
}

// stdio entry: stdout carries JSON-RPC only, so every log goes to stderr.
import { resolve } from 'node:path';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { createAuditServer } from './server.ts';

const root = resolve(process.argv[2] ?? process.env.AUDIT_ROOT ?? process.cwd());
const server = createAuditServer({ root });
await server.connect(new StdioServerTransport());
console.error(`mcp-audit-server 2.0.0 on stdio, root ${root}`);

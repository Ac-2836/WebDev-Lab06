// CI entry: node agent/pr-reviewer/main.ts <diff file> <comment file>
// Connects to the audit server over Streamable HTTP (v2 MCP client), lets
// Gemini drive the read-only tools through the Interactions API, and
// writes the review comment for the workflow to post. Without a key (a
// fork PR gets no secrets) it writes nothing and exits 0.
import { readFile, writeFile } from 'node:fs/promises';
import { GoogleGenAI } from '@google/genai';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { renderReviewComment, runReview, type CreateInteraction } from './review.ts';

const [diffFile, commentFile] = process.argv.slice(2);
if (!diffFile || !commentFile) {
  console.error('Usage: node agent/pr-reviewer/main.ts <diff file> <comment file>');
  process.exit(2);
}
const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error('GEMINI_API_KEY is not set (fork PR or missing secret): review skipped.');
  process.exit(0);
}

const model = process.env.GEMINI_MODEL || 'gemini-flash-latest';
const mcpUrl = new URL(process.env.MCP_URL ?? 'http://127.0.0.1:3920/mcp');
const routes = (process.env.REVIEW_URLS ?? 'http://localhost:5175/,http://localhost:5175/?view=tracker')
  .split(',')
  .map((url) => url.trim())
  .filter(Boolean);
const MAX_DIFF_CHARS = 60_000;

const diff = await readFile(diffFile, 'utf8');
const prompt = [
  'Review this pull request of a React 19 + Express 5 app.',
  'Run scan_env_secrets with dir ".", and audit_wcag_route and measure_web_vitals for each of these preview URLs:',
  ...routes.map((url) => `- ${url}`),
  '',
  `PR diff${diff.length > MAX_DIFF_CHARS ? ` (first ${MAX_DIFF_CHARS} characters)` : ''}:`,
  '```diff',
  diff.slice(0, MAX_DIFF_CHARS),
  '```',
].join('\n');

const systemInstruction = [
  'You are a read-only pull request reviewer. You cannot change code, approve or merge.',
  'Call the tools you are given; base every claim on their results or on the diff, and never claim a check you did not run.',
  'Then answer in English Markdown, at most 15 lines: regressions first (secrets, accessibility violations, Web Vitals over their limits), then risks you see in the diff, then what a human should check.',
].join(' ');

// The Interactions API answers on v1beta; the SDK's default version
// reports every model as not found there.
const ai = new GoogleGenAI({
  apiKey,
  apiVersion: process.env.GEMINI_API_VERSION || 'v1beta',
});
const createInteraction: CreateInteraction = async (params) => {
  const interaction = await ai.interactions.create({ ...params, stream: false });
  return { id: interaction.id, steps: interaction.steps };
};

// Origin must be one the server allows (its own loopback origin).
const client = new Client({ name: 's3t-pr-reviewer', version: '1.0.0' });
await client.connect(
  new StreamableHTTPClientTransport(mcpUrl, { requestInit: { headers: { Origin: mcpUrl.origin } } })
);
try {
  const result = await runReview({ mcp: client, createInteraction, model, prompt, systemInstruction });
  await writeFile(commentFile, renderReviewComment(result));
  console.error(
    `review written: ${result.calls.length} tool call(s), ${result.stoppedAtLimit ? 'stopped at the turn limit' : 'finished'}`
  );
} finally {
  await client.close();
}

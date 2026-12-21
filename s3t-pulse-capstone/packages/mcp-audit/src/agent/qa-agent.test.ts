// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type {
  LanguageModelV4Content,
  LanguageModelV4GenerateResult,
} from '@ai-sdk/provider';
import { MockLanguageModelV4 } from 'ai/test';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createQaAgent, QA_AGENT_MAX_STEPS } from './qa-agent.ts';
import { createQaTools } from './tools.ts';

// Contract (slides 20 and 31, project-rules section 9):
//   createQaAgent({ model, root }) -> ToolLoopAgent with
//   stopWhen: isStepCount(15) and createQaTools(root), the same three
//   operations and names as the MCP server:
//     scan_env_secrets({ dir }), audit_wcag_route({ url })
//                                   read-only, run without approval
//     propose_a11y_patch({ file })  writes one .tsx/.jsx file inside root,
//                                   only after user approval.
// The model is a mock, so no API key or network is involved.
const ORIGINAL = '<button onClick={share}><Share2 aria-hidden="true" /></button>\n';

let root: string;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'qa-agent-'));
  await mkdir(join(root, 'src'));
  await writeFile(join(root, 'src/Share.tsx'), ORIGINAL);
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 5, text: 5, reasoning: 0 },
};

let callId = 0;
const toolCall = (toolName: string, input: unknown): LanguageModelV4Content => ({
  type: 'tool-call',
  toolCallId: `call-${++callId}`,
  toolName,
  input: JSON.stringify(input),
});

const reply = (
  content: LanguageModelV4Content[]
): LanguageModelV4GenerateResult => ({
  content,
  finishReason: {
    unified: content.some((c) => c.type === 'tool-call') ? 'tool-calls' : 'stop',
    raw: undefined,
  },
  usage,
  warnings: [],
});

/** A model that plays the given replies in order, then repeats the last. */
const scriptedModel = (replies: LanguageModelV4GenerateResult[]) => {
  let i = 0;
  return new MockLanguageModelV4({
    doGenerate: async () => {
      const next = replies[Math.min(i, replies.length - 1)];
      i++;
      if (!next) throw new Error('empty script');
      return next;
    },
  });
};

const partsOf = (steps: { content: { type: string }[] }[]) =>
  steps.flatMap((step) => step.content);

describe('bounded qa agent', () => {
  it('offers exactly the three dev-agent tools', () => {
    expect(Object.keys(createQaTools(root)).sort()).toEqual([
      'audit_wcag_route',
      'propose_a11y_patch',
      'scan_env_secrets',
    ]);
  });

  it('caps the tool loop at 15 steps', async () => {
    expect(QA_AGENT_MAX_STEPS).toBe(15);
    const model = new MockLanguageModelV4({
      // A runaway model: it asks for another scan on every turn.
      doGenerate: async () => reply([toolCall('scan_env_secrets', { dir: 'src' })]),
    });
    const agent = createQaAgent({ model, root });
    const result = await agent.generate({ prompt: 'Audit the repo forever' });
    expect(result.steps).toHaveLength(15);
    expect(model.doGenerateCalls).toHaveLength(15);
  });

  it('runs read-only tools without approval', async () => {
    const model = scriptedModel([
      reply([
        toolCall('scan_env_secrets', { dir: 'src' }),
        // Refused before any browser starts, so the test needs no page.
        toolCall('audit_wcag_route', { url: 'https://example.com/' }),
      ]),
      reply([{ type: 'text', text: 'No secrets; that host is not allowed.' }]),
    ]);
    const result = await createQaAgent({ model, root }).generate({
      prompt: 'Audit the repo',
    });
    const parts = partsOf(result.steps);
    expect(parts.some((p) => p.type === 'tool-approval-request')).toBe(false);
    const results = parts.filter((p) => p.type === 'tool-result') as unknown as {
      toolName: string;
      output: { findings?: unknown[]; error?: string };
    }[];
    expect(results.map((r) => r.toolName).sort()).toEqual([
      'audit_wcag_route',
      'scan_env_secrets',
    ]);
    const byName = Object.fromEntries(results.map((r) => [r.toolName, r.output]));
    expect(byName.scan_env_secrets?.findings).toEqual([]);
    expect(byName.audit_wcag_route?.error).toMatch(/not allowed/);
    expect(result.text).toBe('No secrets; that host is not allowed.');
  });

  it('never writes through propose_a11y_patch without approval', async () => {
    const model = scriptedModel([
      reply([toolCall('propose_a11y_patch', { file: 'src/Share.tsx' })]),
      reply([{ type: 'text', text: 'Patched.' }]),
    ]);
    const result = await createQaAgent({ model, root }).generate({
      prompt: 'Fix the button',
    });
    expect(await readFile(join(root, 'src/Share.tsx'), 'utf8')).toBe(ORIGINAL);
    const approval = partsOf(result.steps).find(
      (p) => p.type === 'tool-approval-request'
    ) as { toolCall: { toolName: string } } | undefined;
    expect(approval?.toolCall.toolName).toBe('propose_a11y_patch');
    expect(partsOf(result.steps).some((p) => p.type === 'tool-result')).toBe(
      false
    );
  });

  it('keeps propose_a11y_patch inside the project root', async () => {
    const { propose_a11y_patch } = createQaTools(root);
    await expect(
      propose_a11y_patch.execute?.(
        { file: '../escape.tsx' },
        { toolCallId: 't1', messages: [], context: {} }
      )
    ).rejects.toThrow(/outside/);
  });

  it('patches the file once the call is approved and executed', async () => {
    const { propose_a11y_patch } = createQaTools(root);
    const output = await propose_a11y_patch.execute?.(
      { file: 'src/Share.tsx' },
      { toolCallId: 't2', messages: [], context: {} }
    );
    expect(output).toMatchObject({
      file: 'src/Share.tsx',
      manual: [expect.objectContaining({ rule: 'icon-button-no-label' })],
    });
    expect(await readFile(join(root, 'src/Share.tsx'), 'utf8')).toBe(
      ORIGINAL.replace('<button', '<button type="button"')
    );
  });
});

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

// Contract (slide 27, project-rules section 6):
//   createQaAgent({ model, root }) -> ToolLoopAgent with
//   stopWhen: isStepCount(15) and tools from createQaTools(root):
//     scanSecrets({ dir }), auditWcag({ dir })  read-only, no approval
//     applyPatch({ path, content })            writes a file inside root,
//                                               only after user approval.
// The model is a mock, so no API key or network is involved.
const ORIGINAL = '<button onClick={share}><Share2 aria-hidden="true" /></button>\n';
const PATCHED =
  '<button type="button" aria-label="Chia sẻ" onClick={share}><Share2 aria-hidden="true" /></button>\n';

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
  it('caps the tool loop at 15 steps', async () => {
    expect(QA_AGENT_MAX_STEPS).toBe(15);
    const model = new MockLanguageModelV4({
      // A runaway model: it asks for another scan on every turn.
      doGenerate: async () => reply([toolCall('scanSecrets', { dir: 'src' })]),
    });
    const agent = createQaAgent({ model, root });
    const result = await agent.generate({ prompt: 'Audit the repo forever' });
    expect(result.steps).toHaveLength(15);
    expect(model.doGenerateCalls).toHaveLength(15);
  });

  it('runs read-only tools without approval', async () => {
    const model = scriptedModel([
      reply([toolCall('auditWcag', { dir: 'src' })]),
      reply([{ type: 'text', text: 'One unlabelled icon button.' }]),
    ]);
    const result = await createQaAgent({ model, root }).generate({
      prompt: 'Audit buttons',
    });
    const parts = partsOf(result.steps);
    expect(parts.some((p) => p.type === 'tool-approval-request')).toBe(false);
    const toolResult = parts.find((p) => p.type === 'tool-result') as
      | { toolName: string; output: { findings: { rule: string }[] } }
      | undefined;
    expect(toolResult?.toolName).toBe('auditWcag');
    expect(toolResult?.output.findings.map((f) => f.rule)).toContain(
      'icon-button-no-label'
    );
    expect(result.text).toBe('One unlabelled icon button.');
  });

  it('never writes through applyPatch without approval', async () => {
    const model = scriptedModel([
      reply([toolCall('applyPatch', { path: 'src/Share.tsx', content: PATCHED })]),
      reply([{ type: 'text', text: 'Patched.' }]),
    ]);
    const result = await createQaAgent({ model, root }).generate({
      prompt: 'Fix the button',
    });
    expect(await readFile(join(root, 'src/Share.tsx'), 'utf8')).toBe(ORIGINAL);
    const approval = partsOf(result.steps).find(
      (p) => p.type === 'tool-approval-request'
    ) as { toolCall: { toolName: string } } | undefined;
    expect(approval?.toolCall.toolName).toBe('applyPatch');
    expect(partsOf(result.steps).some((p) => p.type === 'tool-result')).toBe(
      false
    );
  });

  it('keeps applyPatch inside the project root', async () => {
    const { applyPatch } = createQaTools(root);
    await expect(
      applyPatch.execute?.(
        { path: '../escape.txt', content: 'x' },
        { toolCallId: 't1', messages: [], context: {} }
      )
    ).rejects.toThrow(/outside/);
  });
});

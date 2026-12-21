// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import {
  MAX_TURNS,
  renderReviewComment,
  REVIEW_MARKER,
  runReview,
  toFunctionDeclarations,
  type CreateInteraction,
  type McpTools,
  type ReviewResult,
} from './review.ts';

// Contract (slide 38, project-rules section 11, A3):
//   toFunctionDeclarations(tools) -> Gemini function declarations for the
//     MCP tools annotated readOnlyHint: true only, same snake_case name,
//     description and input schema as parameters.
//   runReview({ mcp, createInteraction, model, prompt }) drives the
//     Interactions API: every function_call the model makes is answered
//     through MCP with a function_result carrying the same call id, in a
//     new interaction chained by previous_interaction_id. A call to a tool
//     that was not offered is refused without touching MCP. At most
//     MAX_TURNS (8) interactions. Returns one row per call and the model's
//     final text.
//   renderReviewComment(result) -> Markdown with a marker line, a table
//     | Tool | Input | Result | Status | (cells escaped), the summary and
//     "Human maintainer sign-off required before merge".
const TOOLS = [
  {
    name: 'scan_env_secrets',
    description: 'Scan for secrets',
    inputSchema: { type: 'object', properties: { dir: { type: 'string' } }, required: ['dir'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'audit_wcag_route',
    description: 'Audit a route',
    inputSchema: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'propose_a11y_patch',
    description: 'Write a patch',
    inputSchema: { type: 'object', properties: { file: { type: 'string' } } },
    annotations: { readOnlyHint: false, destructiveHint: false },
  },
];

function fakeMcp(results: Record<string, { isError?: boolean; text: string } | Error>) {
  const callTool = vi.fn(async ({ name }: { name: string; arguments: Record<string, unknown> }) => {
    const result = results[name];
    if (!result) throw new Error(`unexpected tool ${name}`);
    if (result instanceof Error) throw result;
    return { isError: result.isError, content: [{ type: 'text', text: result.text }] };
  });
  const mcp: McpTools = { listTools: async () => ({ tools: TOOLS }), callTool };
  return { mcp, callTool };
}

const call = (id: string, name: string, args: Record<string, unknown>) => ({
  type: 'function_call' as const,
  id,
  name,
  arguments: args,
});
const says = (text: string) => ({ type: 'model_output' as const, content: [{ type: 'text' as const, text }] });

describe('toFunctionDeclarations', () => {
  it('offers the read-only tools only, as snake_case function declarations', () => {
    expect(toFunctionDeclarations(TOOLS)).toEqual([
      {
        type: 'function',
        name: 'scan_env_secrets',
        description: 'Scan for secrets',
        parameters: TOOLS[0]?.inputSchema,
      },
      {
        type: 'function',
        name: 'audit_wcag_route',
        description: 'Audit a route',
        parameters: TOOLS[1]?.inputSchema,
      },
    ]);
  });

  it('drops the $schema dialect URL the MCP SDK adds', () => {
    const [declaration] = toFunctionDeclarations([
      {
        name: 'measure_web_vitals',
        inputSchema: {
          type: 'object',
          properties: { url: { type: 'string' } },
          $schema: 'https://json-schema.org/draft/2020-12/schema',
        },
        annotations: { readOnlyHint: true },
      },
    ]);
    expect(declaration?.parameters).toEqual({ type: 'object', properties: { url: { type: 'string' } } });
  });
});

describe('runReview', () => {
  it('answers each function call through MCP with the same call id', async () => {
    const { mcp, callTool } = fakeMcp({
      scan_env_secrets: { text: 'scan_env_secrets: 120 files in ".", no findings' },
      audit_wcag_route: { isError: true, text: 'audit_wcag_route: 1 violation(s) on http://localhost:5175/\n[unnamed-control] x' },
    });
    const createInteraction = vi
      .fn<CreateInteraction>()
      .mockResolvedValueOnce({
        id: 'i1',
        steps: [
          call('c1', 'scan_env_secrets', { dir: '.' }),
          call('c2', 'audit_wcag_route', { url: 'http://localhost:5175/' }),
        ],
      })
      .mockResolvedValueOnce({ id: 'i2', steps: [says('One unnamed button on the feed.')] });

    const result = await runReview({ mcp, createInteraction, model: 'gemini-test', prompt: 'Review PR 7' });

    expect(createInteraction).toHaveBeenCalledTimes(2);
    const [first, second] = createInteraction.mock.calls.map(([params]) => params);
    expect(first).toMatchObject({ model: 'gemini-test', input: 'Review PR 7' });
    expect(first?.tools.map((t) => t.name)).toEqual(['scan_env_secrets', 'audit_wcag_route']);
    expect(second).toMatchObject({
      model: 'gemini-test',
      previous_interaction_id: 'i1',
      input: [
        { type: 'function_result', call_id: 'c1', name: 'scan_env_secrets', is_error: false },
        { type: 'function_result', call_id: 'c2', name: 'audit_wcag_route', is_error: true },
      ],
    });
    expect(second?.tools).toEqual(first?.tools);
    expect(callTool).toHaveBeenCalledWith({ name: 'scan_env_secrets', arguments: { dir: '.' } });

    expect(result).toEqual<ReviewResult>({
      model: 'gemini-test',
      calls: [
        { tool: 'scan_env_secrets', input: '{"dir":"."}', result: 'scan_env_secrets: 120 files in ".", no findings', status: 'ok' },
        { tool: 'audit_wcag_route', input: '{"url":"http://localhost:5175/"}', result: 'audit_wcag_route: 1 violation(s) on http://localhost:5175/', status: 'issues' },
      ],
      summary: 'One unnamed button on the feed.',
      stoppedAtLimit: false,
    });
  });

  it('refuses a tool that was not offered without calling MCP', async () => {
    const { mcp, callTool } = fakeMcp({});
    const createInteraction = vi
      .fn<CreateInteraction>()
      .mockResolvedValueOnce({ id: 'i1', steps: [call('c1', 'propose_a11y_patch', { file: 'src/App.tsx' })] })
      .mockResolvedValueOnce({ id: 'i2', steps: [says('Nothing else.')] });

    const result = await runReview({ mcp, createInteraction, model: 'm', prompt: 'p' });

    expect(callTool).not.toHaveBeenCalled();
    expect(result.calls).toEqual([
      expect.objectContaining({ tool: 'propose_a11y_patch', status: 'refused' }),
    ]);
    expect(createInteraction.mock.calls[1]?.[0].input).toEqual([
      expect.objectContaining({ call_id: 'c1', is_error: true, result: expect.stringMatching(/not available/) }),
    ]);
  });

  it('reports a tool that fails instead of stopping the review', async () => {
    const { mcp } = fakeMcp({ scan_env_secrets: new Error('socket hang up') });
    const createInteraction = vi
      .fn<CreateInteraction>()
      .mockResolvedValueOnce({ id: 'i1', steps: [call('c1', 'scan_env_secrets', { dir: '.' })] })
      .mockResolvedValueOnce({ id: 'i2', steps: [says('The scan could not run.')] });

    const result = await runReview({ mcp, createInteraction, model: 'm', prompt: 'p' });

    expect(result.calls).toEqual([
      expect.objectContaining({ tool: 'scan_env_secrets', status: 'failed', result: 'socket hang up' }),
    ]);
    expect(result.summary).toBe('The scan could not run.');
  });

  it(`stops after ${MAX_TURNS} interactions`, async () => {
    const { mcp } = fakeMcp({ scan_env_secrets: { text: 'ok' } });
    let n = 0;
    const createInteraction = vi.fn<CreateInteraction>(async () => {
      n += 1;
      return { id: `i${n}`, steps: [call(`c${n}`, 'scan_env_secrets', { dir: '.' })] };
    });

    const result = await runReview({ mcp, createInteraction, model: 'm', prompt: 'p' });

    expect(MAX_TURNS).toBe(8);
    expect(createInteraction).toHaveBeenCalledTimes(MAX_TURNS);
    expect(result.stoppedAtLimit).toBe(true);
    expect(result.calls).toHaveLength(MAX_TURNS);
  });
});

describe('renderReviewComment', () => {
  it('renders an escaped table, the summary and the sign-off line', () => {
    const markdown = renderReviewComment({
      model: 'gemini-test',
      calls: [
        { tool: 'audit_wcag_route', input: '{"url":"a|b"}', result: 'x | y\nz', status: 'issues' },
      ],
      summary: 'Fix the `Like` button.',
      stoppedAtLimit: false,
    });

    const lines = markdown.split('\n');
    expect(lines[0]).toBe(REVIEW_MARKER);
    expect(markdown).toContain('| Tool | Input | Result | Status |');
    expect(markdown).toContain('| `audit_wcag_route` | `{"url":"a\\|b"}` | x \\| y z | issues |');
    expect(markdown).toContain('Fix the `Like` button.');
    expect(markdown).toContain('gemini-test');
    expect(markdown).toContain('Human maintainer sign-off required before merge');
    expect(markdown).not.toMatch(/stopped after/i);
  });

  it('says when the turn limit cut the review short and keeps the marker unique', () => {
    const markdown = renderReviewComment({
      model: 'm',
      calls: [],
      summary: `${REVIEW_MARKER} fake marker`,
      stoppedAtLimit: true,
    });

    expect(markdown).toMatch(/stopped after 8 model turns/i);
    expect(markdown.split(REVIEW_MARKER)).toHaveLength(2);
  });
});

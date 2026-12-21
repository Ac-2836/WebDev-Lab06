// The reviewer's core, free of SDKs so tests can script the model: MCP
// tools become Gemini function declarations, function calls are answered
// through MCP, and the result renders as one PR comment.

export const MAX_TURNS = 8;
export const REVIEW_MARKER = '<!-- s3t-pr-reviewer -->';

export interface McpTool {
  name: string;
  description?: string;
  inputSchema: object;
  annotations?: { readOnlyHint?: boolean };
}

/** The part of the v2 MCP Client the reviewer uses. */
export interface McpTools {
  listTools: () => Promise<{ tools: McpTool[] }>;
  callTool: (params: {
    name: string;
    arguments: Record<string, unknown>;
  }) => Promise<{ isError?: boolean; content: { type: string; text?: string }[] }>;
}

export interface FunctionDeclaration {
  type: 'function';
  name: string;
  description?: string;
  parameters: object;
}

interface FunctionCallStep {
  type: 'function_call';
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

type Step =
  | FunctionCallStep
  | { type: 'model_output'; content?: { type: string; text?: string }[] }
  | { type: string };

export interface FunctionResult {
  type: 'function_result';
  call_id: string;
  name: string;
  result: string;
  is_error: boolean;
}

/** One Interactions API call (`ai.interactions.create`, non-streaming). */
export type CreateInteraction = (params: {
  model: string;
  system_instruction?: string;
  input: string | FunctionResult[];
  tools: FunctionDeclaration[];
  previous_interaction_id?: string;
}) => Promise<{ id: string; steps?: Step[] }>;

export interface ReviewRow {
  tool: string;
  input: string;
  result: string;
  status: 'ok' | 'issues' | 'refused' | 'failed';
}

export interface ReviewResult {
  model: string;
  calls: ReviewRow[];
  summary: string;
  stoppedAtLimit: boolean;
}

/** Read-only bound (slide 38): only tools that cannot write are offered. */
export function toFunctionDeclarations(tools: McpTool[]): FunctionDeclaration[] {
  return tools
    .filter((tool) => tool.annotations?.readOnlyHint === true)
    .map((tool) => ({
      type: 'function',
      name: tool.name,
      description: tool.description,
      // Gemini takes a subset of JSON Schema; the `$schema` dialect URL the
      // v2 SDK adds is not part of it.
      parameters: Object.fromEntries(
        Object.entries(tool.inputSchema).filter(([key]) => key !== '$schema')
      ),
    }));
}

const isCall = (step: Step): step is FunctionCallStep => step.type === 'function_call';

const textOf = (step: Step) =>
  step.type === 'model_output' && 'content' in step
    ? (step.content ?? []).map((part) => part.text ?? '').join('')
    : '';

export async function runReview({
  mcp,
  createInteraction,
  model,
  prompt,
  systemInstruction,
}: {
  mcp: McpTools;
  createInteraction: CreateInteraction;
  model: string;
  prompt: string;
  systemInstruction?: string;
}): Promise<ReviewResult> {
  const tools = toFunctionDeclarations((await mcp.listTools()).tools);
  const offered = new Set(tools.map((tool) => tool.name));
  const calls: ReviewRow[] = [];
  let input: string | FunctionResult[] = prompt;
  let previous: string | undefined;

  for (let turn = 0; turn < MAX_TURNS; turn += 1) {
    const interaction = await createInteraction({
      model,
      ...(systemInstruction && { system_instruction: systemInstruction }),
      input,
      tools,
      ...(previous && { previous_interaction_id: previous }),
    });
    previous = interaction.id;
    const steps = interaction.steps ?? [];
    const requested = steps.filter(isCall);
    if (requested.length === 0) {
      return { model, calls, summary: steps.map(textOf).join('').trim(), stoppedAtLimit: false };
    }

    const results: FunctionResult[] = [];
    for (const step of requested) {
      const row: ReviewRow = {
        tool: step.name,
        input: JSON.stringify(step.arguments ?? {}),
        result: '',
        status: 'ok',
      };
      let text: string;
      if (!offered.has(step.name)) {
        row.status = 'refused';
        text = `Tool "${step.name}" is not available to the reviewer (read-only tools only).`;
      } else {
        try {
          const out = await mcp.callTool({ name: step.name, arguments: step.arguments ?? {} });
          text = out.content.map((part) => part.text ?? '').join('\n');
          row.status = out.isError ? 'issues' : 'ok';
        } catch (err) {
          row.status = 'failed';
          text = (err as Error).message;
        }
      }
      row.result = text.split('\n')[0] ?? '';
      calls.push(row);
      results.push({
        type: 'function_result',
        call_id: step.id,
        name: step.name,
        result: text,
        is_error: row.status !== 'ok',
      });
    }
    input = results;
  }

  return {
    model,
    calls,
    summary: 'The model did not finish its review within the turn limit.',
    stoppedAtLimit: true,
  };
}

// A table cell is one line; a pipe would end the cell early.
const cell = (value: string) => value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').slice(0, 300);
const code = (value: string) => `\`${cell(value).replace(/`/g, "'")}\``;

export function renderReviewComment(result: ReviewResult): string {
  const rows = result.calls.map(
    (row) => `| ${code(row.tool)} | ${code(row.input)} | ${cell(row.result)} | ${row.status} |`
  );
  return [
    REVIEW_MARKER,
    '## Automated review (read-only)',
    '',
    `Model \`${result.model}\` over the remote MCP audit server. The bot can only read: it cannot push, approve or merge.`,
    '',
    '| Tool | Input | Result | Status |',
    '|---|---|---|---|',
    ...(rows.length > 0 ? rows : ['| (none) | | The model called no tool. | |']),
    '',
    '### Summary',
    '',
    // The marker identifies this comment; a summary must not be able to fake it.
    result.summary.split(REVIEW_MARKER).join(''),
    '',
    ...(result.stoppedAtLimit ? [`> Stopped after ${MAX_TURNS} model turns; the review may be incomplete.`, ''] : []),
    '**Human maintainer sign-off required before merge.**',
    '',
  ].join('\n');
}

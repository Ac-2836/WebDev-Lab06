import { isStepCount, ToolLoopAgent, type LanguageModel } from 'ai';
import { createQaTools } from './tools.ts';

export const QA_AGENT_MAX_STEPS = 15;

interface QaAgentOptions {
  /** Injected for tests; defaults to the gateway id in QA_AGENT_MODEL. */
  model?: LanguageModel;
  root: string;
}

export function createQaAgent({ model, root }: QaAgentOptions) {
  const resolved = model ?? process.env.QA_AGENT_MODEL;
  if (!resolved) throw new Error('QA_AGENT_MODEL missing');

  return new ToolLoopAgent({
    model: resolved,
    instructions:
      'You are a QA agent for this repository. Run scan_env_secrets and ' +
      'audit_wcag_route first, report every finding with file and line, then ' +
      'call propose_a11y_patch for a file to fix; a human approves each write.',
    tools: createQaTools(root),
    // Hard bound on the tool loop, even for a model that never stops.
    stopWhen: isStepCount(QA_AGENT_MAX_STEPS),
    // Writes pause the loop for a human decision; reads run freely.
    toolApproval: { propose_a11y_patch: 'user-approval' },
  });
}

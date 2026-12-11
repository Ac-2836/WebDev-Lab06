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
      'You are a QA agent for this repository. Run scanSecrets and auditWcag ' +
      'first, report every finding with file and line, and propose fixes. ' +
      'Use applyPatch only for a concrete fix; a human approves each write.',
    tools: createQaTools(root),
    // Hard bound on the tool loop, even for a model that never stops.
    stopWhen: isStepCount(QA_AGENT_MAX_STEPS),
    // Writes pause the loop for a human decision; reads run freely.
    toolApproval: { applyPatch: 'user-approval' },
  });
}

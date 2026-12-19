import type { HostContext } from './types';

export type RouteOutcome =
  | { decision: 'local_kb'; answer: string; citations?: string[] }
  | { decision: 'escalate_main_agent'; reason: string; suggestedPanel?: string };

/**
 * Per-question Decision Router contract.
 *
 * Future phase: backed by a local Decision model + local GIS knowledge base,
 * classifying each user question into `local_kb` (in-KB fast answer) vs
 * `escalate_main_agent` (invoke the full LLM Agent).
 *
 * Current phase: defaults to `PassthroughDecisionRouter`, forwarding every
 * question directly to the connected LLM Agent without changing the UI.
 */
export interface DecisionRouter {
  readonly id: string;
  route(input: string, context: HostContext, signal?: AbortSignal): Promise<RouteOutcome>;
}

export class PassthroughDecisionRouter implements DecisionRouter {
  readonly id = 'passthrough-main-agent';

  async route(): Promise<RouteOutcome> {
    return {
      decision: 'escalate_main_agent',
      reason: 'local_decision_not_configured',
    };
  }
}

let activeRouter: DecisionRouter = new PassthroughDecisionRouter();

export function getDecisionRouter(): DecisionRouter {
  return activeRouter;
}

export function setDecisionRouter(router: DecisionRouter): void {
  activeRouter = router;
}

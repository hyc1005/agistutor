/**
 * Unified Agent Core & Pluggable Host Adapter protocol.
 *
 * Designed to be host-agnostic so the same Agent Core can drive:
 * - `#/studio` via `RustGisStudioAdapter`
 * - Future curriculum/lab pages via `CoursePageAdapter`
 * - Future server-side Decision API via `DecisionTransport`
 */

export type ToolRiskLevel = 'safe' | 'undoable' | 'confirm';

export interface ToolJsonSchema {
  type: 'object';
  properties: Record<string, Record<string, unknown>>;
  required?: string[];
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: ToolJsonSchema;
  risk?: ToolRiskLevel;
}

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ToolResult {
  failedCommand?: string;
  waiting?: boolean;
  recovered?: number;
  commands?: string[];
  callId: string;
  name: string;
  ok: boolean;
  content: string;
  data?: unknown;
  error?: string;
}

export interface HostContext {
  /** Stable identifier for the host surface, e.g. 'rustgis-studio' | 'curriculum-page'. */
  hostId: string;
  /** Compact human/LLM-readable summary of current state. */
  summary: string;
  /** Structured state payload for programmatic inspection or future Decision API. */
  state: Record<string, unknown>;
  /** Fingerprint used for incremental context deduplication across turns. */
  fingerprint: string;
}

export interface HostAdapter {
  readonly budget?: import('./adapters/command-budget').CommandBudget;
  readonly id: string;
  readonly systemPrompt: string;
  /** Dynamic per-turn guidance (e.g. mode/preferences) placed at the message tail so systemPrompt stays cache-stable. */
  readonly turnGuidance?: string;
  getContext(): Promise<HostContext>;
  listTools(): ToolDefinition[];
  callTool(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<Omit<ToolResult, 'callId' | 'name'>>;
  onContextChange?(listener: () => void): () => void;
}

export type AgentRole = 'system' | 'user' | 'assistant' | 'tool';

export interface AgentAttachment {
  id: string;
  name: string;
  kind: 'text' | 'image';
  mimeType: string;
  size: number;
  fingerprint: string;
  /** UTF-8 text content for text/doc attachments. */
  textContent?: string;
  /** Data URL (`data:image/...;base64,...`) for image attachments. */
  dataUrl?: string;
}

export interface AgentMessage {
  id: string;
  role: AgentRole;
  content: string;
  reasoning?: string;
  attachments?: AgentAttachment[];
  toolCalls?: ToolCall[];
  toolCallId?: string;
  toolName?: string;
  isError?: boolean;
  timestamp: number;
}

export interface AgentStreamDelta {
  textDelta?: string;
  reasoningDelta?: string;
}

export interface AgentTurnRequest {
  messages: AgentMessage[];
  tools: ToolDefinition[];
  /** Explicit tool choice override ('none' keeps tools schema intact for KV prefix cache on closing steps). */
  toolChoice?: 'auto' | 'none';
  hostContext: HostContext;
  /** Reserved extension slots for post-14-course Decision API & local KB. */
  knowledgeContext?: Record<string, unknown>;
  curriculumRef?: { courseId?: string; chapterId?: string };
  sessionId?: string;
  signal?: AbortSignal;
  /** Incremental streaming callback invoked as tokens arrive over SSE. */
  onDelta?: (delta: AgentStreamDelta) => void;
}

export interface AgentUsageStats {
  promptTokens?: number;
  completionTokens?: number;
  cachedTokens?: number;
  latencyMs?: number;
}

export interface AgentTurnResponse {
  content: string;
  reasoning?: string;
  toolCalls: ToolCall[];
  finishReason?: 'stop' | 'tool_calls' | 'length' | 'error';
  usage?: AgentUsageStats;
}

export interface DecisionTransport {
  readonly id: string;
  completeTurn(request: AgentTurnRequest): Promise<AgentTurnResponse>;
}

export type AgentEvent =
  | { type: 'turn_start'; step: number }
  | { type: 'assistant_delta'; step: number; textDelta?: string; reasoningDelta?: string }
  | { type: 'assistant_message'; message: AgentMessage; usage?: AgentUsageStats }
  | { type: 'tool_start'; call: ToolCall; risk: ToolRiskLevel }
  | { type: 'tool_end'; result: ToolResult }
  | { type: 'paused'; report?: import('./studio-policy').PauseReport; reason: 'budget' | 'max_steps' | 'repeated_failure' | 'aborted' | 'declined' }
  | { type: 'done'; finalText: string; unverified?:boolean };

export interface ConfirmToolHandler {
  (call: ToolCall, tool: ToolDefinition): Promise<boolean>;
}

export interface AgentCoreOptions {
  adapter: HostAdapter;
  transport: DecisionTransport;
  /** Optional host allowance across turns. Cannot increase the per-turn limit. */
  remainingRequests?: () => number;
  /** Byte threshold before archiving oldest completed turns in modelHistory. */
  archiveThresholdBytes?: number;
  maxSteps?: number;
  sameFailureLimit?: number;
  confirmTool?: ConfirmToolHandler;
  sessionId?: string;
  onEvent?: (event: AgentEvent) => void;
}

import type {
  AgentMessage,
  AgentStreamDelta,
  AgentTurnRequest,
  AgentTurnResponse,
  DecisionTransport,
  ToolCall,
  ToolDefinition,
} from '../types';
import {
  buildProviderHeaders,
  fetchWithCorsFallback,
  formatCorsFailure,
  formatHttpFailure,
  isBrowserFetchNetworkError,
  normalizeBaseUrl,
  resolveCorsProxyUrl,
} from '../providers/client.ts';
import { getActiveSelection, type ProviderProfile } from '../providers/registry.ts';

function safeParseArgs(raw: unknown): Record<string, unknown> {
  if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      throw new Error('工具参数 JSON 无效，未执行命令');
    }
  }
  if (raw === undefined) return {};
  throw new Error('工具参数必须是 JSON 对象，未执行命令');
}

function toOpenAiTools(tools: ToolDefinition[]) {
  return tools.map((t) => ({
    type: 'function' as const,
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));
}

function toOpenAiMessages(messages: AgentMessage[]) {
  return messages.map((m) => {
    if (m.role === 'assistant' && m.toolCalls && m.toolCalls.length > 0) {
      return {
        role: 'assistant',
        content: m.content || null,
        tool_calls: m.toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function',
          function: {
            name: tc.name,
            arguments: JSON.stringify(tc.args),
          },
        })),
      };
    }
    if (m.role === 'tool') {
      return {
        role: 'tool',
        tool_call_id: m.toolCallId ?? '',
        content: m.content,
      };
    }
    if (m.role === 'user' && m.attachments && m.attachments.length > 0) {
      const parts: Array<Record<string, unknown>> = [];
      if (m.content) parts.push({ type: 'text', text: m.content });
      for (const att of m.attachments) {
        if (att.kind === 'image' && att.dataUrl) {
          parts.push({ type: 'image_url', image_url: { url: att.dataUrl } });
        }
      }
      return { role: 'user', content: parts };
    }
    return {
      role: m.role,
      content: m.content,
    };
  });
}

function toAnthropicPayload(
  messages: AgentMessage[],
  tools: ToolDefinition[],
  model: string,
  stream: boolean,
  toolChoice?: 'auto' | 'none',
) {
  const systemParts: string[] = [];
  const chatMessages: Array<{ role: 'user' | 'assistant'; content: unknown }> = [];

  for (const m of messages) {
    if (m.role === 'system') {
      systemParts.push(m.content);
      continue;
    }
    if (m.role === 'assistant') {
      const blocks: Array<Record<string, unknown>> = [];
      if (m.content) blocks.push({ type: 'text', text: m.content });
      for (const tc of m.toolCalls ?? []) {
        blocks.push({ type: 'tool_use', id: tc.id, name: tc.name, input: tc.args });
      }
      chatMessages.push({
        role: 'assistant',
        content: blocks.length > 0 ? blocks : [{ type: 'text', text: '' }],
      });
      continue;
    }
    if (m.role === 'tool') {
      const block = {
        type: 'tool_result',
        tool_use_id: m.toolCallId ?? '',
        content: m.content,
        is_error: m.isError === true,
      };
      const prev = chatMessages[chatMessages.length - 1];
      if (prev && prev.role === 'user' && Array.isArray(prev.content)) {
        (prev.content as unknown[]).push(block);
      } else {
        chatMessages.push({ role: 'user', content: [block] });
      }
      continue;
    }
    if (m.role === 'user' && m.attachments && m.attachments.length > 0) {
      const blocks: Array<Record<string, unknown>> = [];
      for (const att of m.attachments) {
        if (att.kind === 'image' && att.dataUrl) {
          const match = /^data:([^;]+);base64,(.+)$/.exec(att.dataUrl);
          if (match) {
            blocks.push({
              type: 'image',
              source: { type: 'base64', media_type: match[1], data: match[2] },
            });
          }
        }
      }
      if (m.content) blocks.push({ type: 'text', text: m.content });
      chatMessages.push({ role: 'user', content: blocks });
      continue;
    }
    chatMessages.push({ role: 'user', content: m.content });
  }

  return {
    model,
    max_tokens: 4096,
    stream,
    system: systemParts.join('\n\n'),
    messages: chatMessages,
    ...(tools.length > 0
      ? {
          tools: tools.map((t) => ({
            name: t.name,
            description: t.description,
            input_schema: t.parameters,
          })),
        }
      : {}),
    ...(tools.length > 0 && toolChoice === 'none' ? { tool_choice: { type: 'none' } } : {}),
  };
}

/**
 * Iterate SSE `data:` payloads from a ReadableStream<Uint8Array>.
 * Handles arbitrary chunk boundaries and CRLF/LF line endings.
 */
async function* iterateSseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() ?? '';
      for (const rawEvent of events) {
        const dataLines: string[] = [];
        for (const line of rawEvent.split(/\r?\n/)) {
          if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trimStart());
          }
        }
        if (dataLines.length > 0) {
          yield dataLines.join('\n');
        }
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      const dataLines: string[] = [];
      for (const line of buffer.split(/\r?\n/)) {
        if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trimStart());
        }
      }
      if (dataLines.length > 0) {
        yield dataLines.join('\n');
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export async function parseOpenAiSseStream(
  body: ReadableStream<Uint8Array>,
  onDelta?: (delta: AgentStreamDelta) => void,
): Promise<AgentTurnResponse> {
  let content = '';
  let reasoning = '';
  let finishReason: AgentTurnResponse['finishReason'] = 'stop';
  let usage: AgentTurnResponse['usage'];

  const partialCalls = new Map<number, { id: string; name: string; rawArgs: string }>();

  for await (const raw of iterateSseData(body)) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '[DONE]') continue;

    let chunk: {
      choices?: Array<{
        delta?: {
          content?: string | null;
          reasoning_content?: string | null;
          reasoning?: string | null;
          tool_calls?: Array<{
            index?: number;
            id?: string;
            function?: { name?: string; arguments?: string };
          }>;
        };
        finish_reason?: string | null;
      }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        prompt_cache_hit_tokens?: number;
        prompt_tokens_details?: { cached_tokens?: number };
      };
    };
    try {
      chunk = JSON.parse(trimmed);
    } catch {
      continue;
    }

    if (chunk.usage) {
      usage = {
        promptTokens: chunk.usage.prompt_tokens,
        completionTokens: chunk.usage.completion_tokens,
        cachedTokens:
          chunk.usage.prompt_tokens_details?.cached_tokens ??
          chunk.usage.prompt_cache_hit_tokens,
      };
    }

    const choice = chunk.choices?.[0];
    if (!choice) continue;

    if (choice.finish_reason === 'tool_calls') finishReason = 'tool_calls';
    else if (choice.finish_reason === 'length') finishReason = 'length';

    const delta = choice.delta;
    if (!delta) continue;

    const reasoningPiece = delta.reasoning_content ?? delta.reasoning ?? '';
    const textPiece = delta.content ?? '';

    if (reasoningPiece) {
      reasoning += reasoningPiece;
    }
    if (textPiece) {
      content += textPiece;
    }
    if (textPiece || reasoningPiece) {
      onDelta?.({
        textDelta: textPiece || undefined,
        reasoningDelta: reasoningPiece || undefined,
      });
    }

    for (const tc of delta.tool_calls ?? []) {
      const idx = tc.index ?? partialCalls.size;
      const entry = partialCalls.get(idx) ?? {
        id: tc.id || `call_${idx + 1}`,
        name: '',
        rawArgs: '',
      };
      if (tc.id) entry.id = tc.id;
      if (tc.function?.name) entry.name += tc.function.name;
      if (tc.function?.arguments) entry.rawArgs += tc.function.arguments;
      partialCalls.set(idx, entry);
    }
  }

  const toolCalls: ToolCall[] = Array.from(partialCalls.entries())
    .sort(([a], [b]) => a - b)
    .map(([, entry]) => entry)
    .filter((entry) => Boolean(entry.name))
    .map((entry) => ({
      id: entry.id,
      name: entry.name,
      args: safeParseArgs(entry.rawArgs),
    }));

  return {
    content,
    reasoning: reasoning || undefined,
    toolCalls,
    finishReason: toolCalls.length > 0 ? 'tool_calls' : finishReason,
    usage,
  };
}

export async function parseAnthropicSseStream(
  body: ReadableStream<Uint8Array>,
  onDelta?: (delta: AgentStreamDelta) => void,
): Promise<AgentTurnResponse> {
  let content = '';
  let reasoning = '';
  let usage: AgentTurnResponse['usage'];

  const toolBlocks = new Map<number, { id: string; name: string; rawJson: string; initialInput?: unknown }>();

  for await (const raw of iterateSseData(body)) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '[DONE]') continue;

    let evt: {
      type?: string;
      index?: number;
      message?: {
        usage?: {
          input_tokens?: number;
          output_tokens?: number;
          cache_read_input_tokens?: number;
        };
      };
      usage?: { output_tokens?: number };
      content_block?: { type?: string; id?: string; name?: string; input?: unknown; text?: string; thinking?: string };
      delta?: { type?: string; text?: string; thinking?: string; partial_json?: string };
    };
    try {
      evt = JSON.parse(trimmed);
    } catch {
      continue;
    }

    if (evt.type === 'message_start' && evt.message?.usage) {
      usage = {
        promptTokens: evt.message.usage.input_tokens,
        completionTokens: evt.message.usage.output_tokens,
        cachedTokens: evt.message.usage.cache_read_input_tokens,
      };
    } else if (evt.type === 'message_delta' && evt.usage) {
      usage = {
        promptTokens: usage?.promptTokens,
        completionTokens: evt.usage.output_tokens,
        cachedTokens: usage?.cachedTokens,
      };
    } else if (evt.type === 'content_block_start' && evt.content_block) {
      const idx = evt.index ?? toolBlocks.size;
      if (evt.content_block.type === 'tool_use' && evt.content_block.name) {
        toolBlocks.set(idx, {
          id: evt.content_block.id || `call_${idx + 1}`,
          name: evt.content_block.name,
          rawJson: '',
          initialInput: evt.content_block.input,
        });
      } else if (evt.content_block.type === 'text' && evt.content_block.text) {
        content += evt.content_block.text;
        onDelta?.({ textDelta: evt.content_block.text });
      } else if (evt.content_block.type === 'thinking' && evt.content_block.thinking) {
        reasoning += evt.content_block.thinking;
        onDelta?.({ reasoningDelta: evt.content_block.thinking });
      }
    } else if (evt.type === 'content_block_delta' && evt.delta) {
      if (evt.delta.type === 'text_delta' && evt.delta.text) {
        content += evt.delta.text;
        onDelta?.({ textDelta: evt.delta.text });
      } else if (evt.delta.type === 'thinking_delta' && evt.delta.thinking) {
        reasoning += evt.delta.thinking;
        onDelta?.({ reasoningDelta: evt.delta.thinking });
      } else if (evt.delta.type === 'input_json_delta' && evt.delta.partial_json) {
        const idx = evt.index ?? 0;
        const block = toolBlocks.get(idx);
        if (block) {
          block.rawJson += evt.delta.partial_json;
        }
      }
    }
  }

  const toolCalls: ToolCall[] = Array.from(toolBlocks.entries())
    .sort(([a], [b]) => a - b)
    .map(([, block]) => ({
      id: block.id,
      name: block.name,
      args: block.rawJson.trim() ? safeParseArgs(block.rawJson) : safeParseArgs(block.initialInput),
    }));

  return {
    content,
    reasoning: reasoning || undefined,
    toolCalls,
    finishReason: toolCalls.length > 0 ? 'tool_calls' : 'stop',
    usage,
  };
}

const unsupportedToolsModels = new Set<string>();

export function resetUnsupportedToolsCache(): void {
  unsupportedToolsModels.clear();
}

export function isToolsUnsupportedError(status: number, errorText: string): boolean {
  if (status !== 400 && status !== 422) return false;
  return (
    /\b(tool|tools|function.?call(?:ing)?|tool_choice|tool_use)\b[\s\S]{0,60}\b(not\s+support(?:ed)?|unsupported|not\s+allowed|invalid|unknown|unrecognized|cannot|doesn'?t\s+support|does\s+not\s+support|unavailable|forbidden)\b/i.test(
      errorText,
    ) ||
    /\b(not\s+support(?:ed)?|unsupported|doesn'?t\s+support|does\s+not\s+support)\b[\s\S]{0,40}\b(tool|tools|function.?call(?:ing)?|tool_choice|tool_use)\b/i.test(
      errorText,
    ) ||
    /不支持.{0,12}(工具|函数调用|tools|function)|(工具|函数调用).{0,12}(不支持|不可用)/i.test(errorText)
  );
}

/**
 * Multi-provider LLM transport backed by `ProviderRegistry`.
 * Supports SSE streaming for both OpenAI-compatible and Anthropic protocols,
 * with seamless fallback when an upstream returns non-streaming JSON.
 */
export class DirectLlmTransport implements DecisionTransport {
  readonly id = 'provider-registry-llm';
  private resolveActive: () => { provider: ProviderProfile | null; modelId: string };
  private fetchImpl: typeof fetch;

  constructor(
    resolveActive: () => { provider: ProviderProfile | null; modelId: string } = getActiveSelection,
    fetchImpl: typeof fetch = (...args) => fetch(...args),
  ) {
    this.resolveActive = resolveActive;
    this.fetchImpl = fetchImpl;
  }

  async completeTurn(request: AgentTurnRequest): Promise<AgentTurnResponse> {
    const { provider, modelId } = this.resolveActive();
    if (!provider) {
      throw new Error('尚未配置模型 Provider，请先在「模型管理」中添加或选择模型。');
    }
    if (!provider.baseUrl.trim()) {
      throw new Error(`Provider「${provider.name}」缺少 Base URL。`);
    }
    if (provider.requiresApiKey && !provider.apiKey.trim()) {
      throw new Error(`Provider「${provider.name}」需要填写 API Key（仅保存在当前会话中）。`);
    }
    if (!modelId.trim()) {
      throw new Error(`请先在「模型管理」中为「${provider.name}」刷新并选择一个模型。`);
    }

    const modelEntry = provider.models?.find((m) => m.id === modelId);
    const modelKey = `${provider.id}::${modelId}`;
    const preGatedNoTools = modelEntry?.tools === false || unsupportedToolsModels.has(modelKey);
    const initialTools = preGatedNoTools ? [] : request.tools;
    const canRetryWithoutTools = initialTools.length > 0 && modelEntry?.tools === undefined;

    const cleanBase = normalizeBaseUrl(provider.baseUrl);
    const corsProxyUrl = resolveCorsProxyUrl(provider);
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      ...buildProviderHeaders(provider),
    };
    if (
      provider.preset === 'opencode-go' ||
      provider.preset === 'opencode-models' ||
      /opencode\.ai/i.test(cleanBase)
    ) {
      headers['x-opencode-session'] =
        request.sessionId || `ses_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    }

    const postJson = async (endpoint: string, bodyObj: Record<string, unknown>): Promise<Response> => {
      try {
        const { response } = await fetchWithCorsFallback(
          endpoint,
          {
            method: 'POST',
            headers,
            body: JSON.stringify(bodyObj),
            signal: request.signal,
            corsProxyUrl,
          },
          this.fetchImpl,
        );
        return response;
      } catch (err) {
        if (isBrowserFetchNetworkError(err)) {
          throw new Error(formatCorsFailure(endpoint));
        }
        throw err;
      }
    };

    if (provider.protocol === 'anthropic') {
      const endpoint = cleanBase.endsWith('/messages')
        ? cleanBase
        : cleanBase.endsWith('/v1')
          ? `${cleanBase}/messages`
          : `${cleanBase}/v1/messages`;
      let res = await postJson(
        endpoint,
        toAnthropicPayload(request.messages, initialTools, modelId, true, request.toolChoice),
      );
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        if (canRetryWithoutTools && isToolsUnsupportedError(res.status, text)) {
          unsupportedToolsModels.add(modelKey);
          res = await postJson(
            endpoint,
            toAnthropicPayload(request.messages, [], modelId, true, undefined),
          );
          if (!res.ok) {
            const retryText = await res.text().catch(() => '');
            throw new Error(formatHttpFailure(res.status, retryText, endpoint));
          }
        } else {
          throw new Error(formatHttpFailure(res.status, text, endpoint));
        }
      }
      const contentType = res.headers.get('content-type') ?? '';
      if (contentType.includes('text/event-stream') && res.body) {
        return parseAnthropicSseStream(res.body, request.onDelta);
      }

      const data = (await res.json()) as {
        content?: Array<{ type: string; text?: string; thinking?: string; id?: string; name?: string; input?: unknown }>;
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const textParts: string[] = [];
      const reasoningParts: string[] = [];
      const toolCalls: ToolCall[] = [];
      for (const block of data.content ?? []) {
        if (block.type === 'text' && block.text) textParts.push(block.text);
        if (block.type === 'thinking' && block.thinking) reasoningParts.push(block.thinking);
        if (block.type === 'tool_use' && block.name) {
          toolCalls.push({
            id: block.id || `call_${toolCalls.length + 1}`,
            name: block.name,
            args: safeParseArgs(block.input),
          });
        }
      }
      const content = textParts.join('\n');
      const reasoning = reasoningParts.join('\n') || undefined;
      if (content || reasoning) {
        request.onDelta?.({ textDelta: content || undefined, reasoningDelta: reasoning });
      }
      return {
        content,
        reasoning,
        toolCalls,
        finishReason: toolCalls.length > 0 ? 'tool_calls' : 'stop',
        usage: {
          promptTokens: data.usage?.input_tokens,
          completionTokens: data.usage?.output_tokens,
        },
      };
    }

    const endpoint = cleanBase.endsWith('/chat/completions') ? cleanBase : `${cleanBase}/chat/completions`;
    const buildOpenAiBody = (tools: ToolDefinition[], toolChoice?: 'auto' | 'none') => ({
      model: modelId,
      stream: true,
      stream_options: { include_usage: true },
      messages: toOpenAiMessages(request.messages),
      tools: tools.length > 0 ? toOpenAiTools(tools) : undefined,
      tool_choice: tools.length > 0 ? (toolChoice ?? 'auto') : undefined,
    });
    let res = await postJson(endpoint, buildOpenAiBody(initialTools, request.toolChoice));
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      if (canRetryWithoutTools && isToolsUnsupportedError(res.status, text)) {
        unsupportedToolsModels.add(modelKey);
        res = await postJson(endpoint, buildOpenAiBody([], undefined));
        if (!res.ok) {
          const retryText = await res.text().catch(() => '');
          throw new Error(formatHttpFailure(res.status, retryText, endpoint));
        }
      } else {
        throw new Error(formatHttpFailure(res.status, text, endpoint));
      }
    }

    const contentType = res.headers.get('content-type') ?? '';
    if (contentType.includes('text/event-stream') && res.body) {
      return parseOpenAiSseStream(res.body, request.onDelta);
    }

    const data = (await res.json()) as {
      choices?: Array<{
        message?: {
          content?: string | null;
          reasoning_content?: string | null;
          tool_calls?: Array<{ id?: string; function?: { name?: string; arguments?: string } }>;
        };
      }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const msg = data.choices?.[0]?.message;
    const content = msg?.content ?? '';
    const reasoning = msg?.reasoning_content ?? undefined;
    if (content || reasoning) {
      request.onDelta?.({ textDelta: content || undefined, reasoningDelta: reasoning });
    }
    const toolCalls: ToolCall[] = (msg?.tool_calls ?? [])
      .filter((tc) => Boolean(tc.function?.name))
      .map((tc, index) => ({
        id: tc.id || `call_${index + 1}`,
        name: tc.function!.name!,
        args: safeParseArgs(tc.function?.arguments),
      }));
    return {
      content,
      reasoning,
      toolCalls,
      finishReason: toolCalls.length > 0 ? 'tool_calls' : 'stop',
      usage: {
        promptTokens: data.usage?.prompt_tokens,
        completionTokens: data.usage?.completion_tokens,
      },
    };
  }
}

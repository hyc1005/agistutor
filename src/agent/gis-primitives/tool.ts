import { teachingProps } from '../teaching-intent.ts';
import type { ToolDefinition, ToolResult } from '../types.ts';
import type { LocalKbSnapshot } from '../gis-blocks/local-kb.ts';
import { getGisPrimitiveGuide } from './guides.ts';
import { formatKbToolHints, groundVisualTerms } from './kb-grounding.ts';
import {
  diffExplicitPrimitiveAdjustments,
  GIS_PRIMITIVE_IDS,
  GIS_PRIMITIVE_REGISTRY,
} from './registry.ts';
import { isGisPrimitiveId, type GisPrimitiveInstance } from './types.ts';

export const RENDER_GIS_PRIMITIVE_TOOL_NAME = 'render_gis_primitive';
export const GET_GIS_PRIMITIVE_GUIDE_TOOL_NAME = 'get_gis_primitive_guide';

export const GET_GIS_PRIMITIVE_GUIDE_TOOL_DEF: ToolDefinition = {
  name: GET_GIS_PRIMITIVE_GUIDE_TOOL_NAME,
  description:
    '查询单个 L1.5 GIS 原语字段与 JSON 示例（首次调用该原语前按需调用，勿提及此步）。',
  parameters: {
    type: 'object',
    properties: {
      primitiveId: {
        type: 'string',
        enum: [...GIS_PRIMITIVE_IDS],
        description: '原语 ID。',
      },
    },
    required: ['primitiveId'],
  },
  risk: 'safe',
};

export const RENDER_GIS_PRIMITIVE_TOOL_DEF: ToolDefinition = {
  name: RENDER_GIS_PRIMITIVE_TOOL_NAME,
  description:
    'GIS 数值与空间实验，每轮一图，按返回真值解释。可先查 get_gis_primitive_guide。',
  parameters: {
    type: 'object',
    properties: {
      primitiveId: {
        type: 'string',
        enum: [...GIS_PRIMITIVE_IDS],
        description: '原语 ID（8 选 1）。',
      },
      title: { type: 'string', description: '可选短标题（≤30字）。' },
      props: { type: 'object', description: 'goal:compare|calculate|explore|trace。光谱 view:curve|compare|index。GNSS focus:circles|bands|cluster|ellipse|dop。' },
      caption: { type: 'string', description: '可选图注（≤60字）。' },
      groundedTerms: {
        type: 'array',
        items: { type: 'string' },
        description: '可选核心术语（≤6项）。',
      },
    },
    required: ['primitiveId'],
  },
  risk: 'safe',
};

function assertPrimitiveContract(instance: GisPrimitiveInstance): string | null {
  if (!instance.summary || !instance.summary.trim()) return 'empty_summary';
  if (/\b(?:NaN|Infinity|-Infinity)\b/.test(instance.summary)) return 'non_finite_summary';
  if (instance.caption && Array.from(instance.caption).length > 80) return 'caption_too_long';
  for (const v of Object.values(instance.props)) {
    if (typeof v === 'number' && !Number.isFinite(v)) return 'non_finite_prop';
  }
  return null;
}

export function executeGetGisPrimitiveGuide(
  args: Record<string, unknown>,
): Omit<ToolResult, 'callId' | 'name'> {
  const id = args.primitiveId;
  if (!isGisPrimitiveId(id)) {
    return {
      ok: false,
      content: `未知的 GIS 原语 ID：${String(id)}。可用 ID：${GIS_PRIMITIVE_IDS.join('、')}。`,
      error: 'unknown_primitive',
    };
  }
  return {
    ok: true,
    content: getGisPrimitiveGuide(id),
  };
}

export function executeRenderGisPrimitive(
  args: Record<string, unknown>,
  callId = '',
  kbOverride?: LocalKbSnapshot | null,
): Omit<ToolResult, 'callId' | 'name'> {
  const primitiveId = args.primitiveId;
  if (!isGisPrimitiveId(primitiveId)) {
    return {
      ok: false,
      content: `未知的 GIS 视觉原语：${String(primitiveId)}。可用原语：${GIS_PRIMITIVE_IDS.join('、')}。请修正或改用纯文本讲解。`,
      error: 'unknown_primitive',
    };
  }

  const rawProps = args.props;
  if (
    rawProps !== undefined &&
    (typeof rawProps !== 'object' || rawProps === null || Array.isArray(rawProps))
  ) {
    return {
      ok: false,
      content: '参数 props 必须是对象或省略。请修正或改用纯文本讲解。',
      error: 'invalid_props',
    };
  }

  const rawRecord = rawProps as Record<string, unknown> | undefined;
  const spec = GIS_PRIMITIVE_REGISTRY[primitiveId];
  const normalizedProps = spec.validateAndNormalize(teachingProps(primitiveId,rawRecord));
  const adjustments = diffExplicitPrimitiveAdjustments(
    primitiveId,
    rawRecord,
    normalizedProps as never,
  );
  const summary = spec.computeGroundTruthSummary(normalizedProps as never);
  const evidenceTier = spec.getEvidenceTier(normalizedProps as never);

  const title =
    typeof args.title === 'string' && args.title.trim()
      ? Array.from(args.title.trim()).slice(0, 36).join('')
      : spec.title;
  const caption =
    typeof args.caption === 'string' && args.caption.trim()
      ? Array.from(args.caption.trim()).slice(0, 80).join('')
      : undefined;
  const groundedTerms = Array.isArray(args.groundedTerms)
    ? args.groundedTerms
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => Array.from(t.trim()).slice(0, 24).join(''))
        .slice(0, 6)
    : undefined;

  const instance: GisPrimitiveInstance = {
    callId,
    primitiveId,
    title,
    props: normalizedProps,
    caption,
    summary,
    evidenceTier,
    ...(groundedTerms && groundedTerms.length > 0 ? { groundedTerms } : {}),
  };

  const contractErr = assertPrimitiveContract(instance);
  if (contractErr) {
    return {
      ok: false,
      content: `原语契约预检未通过（${contractErr}），请改为纯文本讲解。`,
      error: 'invalid_contract',
    };
  }

  const adjustmentNote =
    adjustments.length > 0
      ? `\n[参数已规范化] ${adjustments
          .map((a) => `${a.field}: ${String(a.from)}→${String(a.to)}（合法 ${a.hint}）`)
          .join('；')}`
      : '';

  const kbGrounding = groundVisualTerms(
    {
      title,
      summary,
      explicitTerms: groundedTerms,
      extraText: spec.extractGroundingText(normalizedProps as never),
    },
    kbOverride,
  );
  const kbHint = formatKbToolHints(kbGrounding);

  const prefix =
    evidenceTier === 'local-authoritative' ? '[本地权威计算真值]' : '[结构化图解已挂载]';

  return {
    ok: true,
    content: `${prefix} ${summary}${adjustmentNote}${kbHint}\n原语已挂载，请在下一步紧扣以上内容完成严谨讲解，不要编造冲突数值，也不要重复调用图示工具。`,
    data: instance,
  };
}

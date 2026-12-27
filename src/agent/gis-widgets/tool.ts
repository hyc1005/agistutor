import { teachingProps } from '../teaching-intent.ts';
import { getActiveSelection } from '../providers/registry.ts';
import { getEffectiveReplyPreferences } from '../ui/reply-prefs.ts';
import type { ToolDefinition, ToolResult } from '../types.ts';
import {
  diffExplicitAdjustments,
  GIS_WIDGET_IDS,
  GIS_WIDGET_REGISTRY,
} from './registry.ts';
import { isGisWidgetId, type GisWidgetInstance } from './types.ts';

export const RENDER_GIS_WIDGET_TOOL_NAME = 'render_gis_widget';

export const RENDER_GIS_WIDGET_TOOL_DEF: ToolDefinition = {
  name: RENDER_GIS_WIDGET_TOOL_NAME,
  description:
    '投影、面积对比、IDW 或半变异教学，每轮限一图，按本地真值解释。',
  parameters: {
    type: 'object',
    properties: {
      widgetId: {
        type: 'string',
        enum: [...GIS_WIDGET_IDS],
        description:
          '投影(mercator|equal_earth|orthographic,lat:10-75,lon:-180-180); 面积(side_by_side|overlay,showMercatorScale); IDW(power:1-4,probeX,probeY,showWeights); 半变异(range,nugget,sill,distance,showParams,width:8|16,pair:[S1,S4]). study={scene:smooth|hotspot|trend|noisy|random|symmetric,seed,count,scale,noise,auto}',
      },
      props: {
        type: 'object',
        description: 'goal:explore|calculate; focus: IDW distance|power|hand|bullseye|density 或半变异 pair|group|point|fit|range; inherit:true沿用',
      },
      caption: {
        type: 'string',
        description: '可选图注（≤60字）。',
      },
    },
    required: ['widgetId'],
  },
  risk: 'safe',
};

function assertWidgetInstanceContract(instance: GisWidgetInstance): string | null {
  if (!instance.summary || !instance.summary.trim()) {
    return 'empty_summary';
  }
  if (/\b(?:NaN|Infinity|-Infinity)\b/.test(instance.summary)) {
    return 'non_finite_summary';
  }
  if (!Number.isFinite(instance.initialHeight) || instance.initialHeight <= 0) {
    return 'invalid_height';
  }
  if (instance.caption && Array.from(instance.caption).length > 80) {
    return 'caption_too_long';
  }
  for (const val of Object.values(instance.props)) {
    if (typeof val === 'number' && !Number.isFinite(val)) {
      return 'non_finite_prop';
    }
  }
  return null;
}

export function canExposeGisWidgetTool(): boolean {
  try {
    if (getEffectiveReplyPreferences().gisBlocks === false) return false;
  } catch {
    // Default enabled in non-browser/test environments if preferences unavailable.
  }
  try {
    const { provider, modelId } = getActiveSelection();
    const entry = provider?.models?.find((m) => m.id === modelId);
    if (entry?.tools === false) return false;
  } catch {
    // Ignore if provider store unavailable.
  }
  return true;
}

export function executeRenderGisWidget(
  args: Record<string, unknown>,
  callId = '',
): Omit<ToolResult, 'callId' | 'name'> {
  const widgetId = args.widgetId;
  if (!isGisWidgetId(widgetId)) {
    return {
      ok: false,
      content: `未知的交互图示类型：${String(widgetId)}。可用类型：${GIS_WIDGET_IDS.join('、')}。请改为纯文本讲解。`,
      error: 'unknown_widget',
    };
  }

  const rawProps = args.props;
  if (
    rawProps !== undefined &&
    (typeof rawProps !== 'object' || rawProps === null || Array.isArray(rawProps))
  ) {
    return {
      ok: false,
      content: '参数 props 必须是对象或省略。请改为纯文本讲解或修正参数。',
      error: 'invalid_props',
    };
  }

  const rawRecord = rawProps as Record<string, unknown> | undefined;
  const spec = GIS_WIDGET_REGISTRY[widgetId];
  const normalizedProps = spec.validateAndNormalize(teachingProps(widgetId,rawRecord));
  const adjustments = diffExplicitAdjustments(widgetId, rawRecord, normalizedProps as never);
  const summary = spec.computeGroundTruthSummary(normalizedProps as never);
  const caption =
    typeof args.caption === 'string' && args.caption.trim()
      ? Array.from(args.caption.trim()).slice(0, 80).join('')
      : undefined;

  const instance: GisWidgetInstance = {
    callId,
    widgetId,
    title: spec.title,
    props: normalizedProps,
    caption,
    summary,
    initialHeight: spec.initialHeight,
    evidenceTier: 'local-authoritative',
  };

  const contractErr = assertWidgetInstanceContract(instance);
  if (contractErr) {
    return {
      ok: false,
      content: `图示契约预检未通过（${contractErr}），请改为纯文本讲解。`,
      error: 'invalid_contract',
    };
  }

  const adjustmentNote =
    adjustments.length > 0
      ? `\n[参数已规范化] ${adjustments
          .map((a) => `${a.field}: ${String(a.from)}→${String(a.to)}（合法 ${a.hint}）`)
          .join('；')}；生效参数：${JSON.stringify(normalizedProps)}`
      : '';

  return {
    ok: true,
    content: `[本地权威计算真值] ${summary}${adjustmentNote}\n图示已挂载，请在下一步直接基于以上真值数值进行严谨讲解，不要编造冲突数值，也不要重复调用 render_gis_widget。`,
    data: instance,
  };
}

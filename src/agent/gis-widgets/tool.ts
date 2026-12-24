import { getActiveSelection } from '../providers/registry.ts';
import { getEffectiveReplyPreferences } from '../ui/reply-prefs.ts';
import type { ToolDefinition, ToolResult } from '../types.ts';
import { GIS_WIDGET_IDS, GIS_WIDGET_REGISTRY } from './registry.ts';
import { isGisWidgetId, type GisWidgetInstance } from './types.ts';

export const RENDER_GIS_WIDGET_TOOL_NAME = 'render_gis_widget';

export const RENDER_GIS_WIDGET_TOOL_DEF: ToolDefinition = {
  name: RENDER_GIS_WIDGET_TOOL_NAME,
  description:
    '在回复中嵌入受控的交互式 GIS 教学图示并返回本地权威计算真值（每轮最多调用 1 次）。仅在问题直接涉及投影变形（projection_earth）、格陵兰与非洲面积对比（projection_area_study）、IDW 空间插值（idw_surface）或球状半变异函数（variogram_curve）时先调用此工具，再在下一步严格引用返回的真值数据讲解；普通概念问答、软件操作步骤、RustGIS 画布编辑或用户仅追问已展示图示的调参结果时不要调用。',
  parameters: {
    type: 'object',
    properties: {
      widgetId: {
        type: 'string',
        enum: GIS_WIDGET_IDS,
        description:
          'projection_earth(projection:mercator|equal_earth|orthographic,lat:10-75,lon:-180-180); projection_area_study(mode:side_by_side|overlay,showMercatorScale); idw_surface(power:1-4,probeX:0-100,probeY:0-100,showWeights); variogram_curve(range:10-100,nugget:0-0.4,sill,distance:0-120,showParams)',
      },
      props: {
        type: 'object',
        description: '对应组件的初始参数对象（可选，缺省值将自动补全并裁剪至合法区间）。',
      },
      caption: {
        type: 'string',
        description: '可选的简短图注（≤60字）。',
      },
    },
    required: ['widgetId'],
  },
  risk: 'safe',
};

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

  const spec = GIS_WIDGET_REGISTRY[widgetId];
  const normalizedProps = spec.validateAndNormalize(
    rawProps as Record<string, unknown> | undefined,
  );
  const summary = spec.computeGroundTruthSummary(normalizedProps as never);
  const caption =
    typeof args.caption === 'string' && args.caption.trim()
      ? args.caption.trim().slice(0, 80)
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

  return {
    ok: true,
    content: `[本地权威计算真值] ${summary}\n图示已挂载，请在下一步直接基于以上真值数值进行严谨讲解，不要编造冲突数值，也不要重复调用 render_gis_widget。`,
    data: instance,
  };
}

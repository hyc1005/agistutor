import { scienceDiagram, subjects } from './science.ts';
import type { ToolDefinition, ToolResult } from '../types.ts';
import { getGisDiagramGuidelines } from './guidelines.ts';
import { sanitizeDiagramHtml } from './sanitize.ts';
import {
  GIS_DIAGRAM_MODULES,
  isGisDiagramModule,
  type GisDiagramInstance,
  type GisDiagramModule,
} from './types.ts';

export const RENDER_GIS_DIAGRAM_TOOL_NAME = 'render_gis_diagram';
export const GET_GIS_DIAGRAM_GUIDE_TOOL_NAME = 'get_gis_diagram_guide';

export const GET_GIS_DIAGRAM_GUIDE_TOOL_DEF: ToolDefinition = {
  name: GET_GIS_DIAGRAM_GUIDE_TOOL_NAME,
  description:
    '获取 L2 动态 GIS 示意规范（配色变量、矿物 SVG 色阶、布局与 askTutor 点击下钻）。首次调用 render_gis_diagram 前按需调用一次，勿向用户提及此步骤。',
  parameters: {
    type: 'object',
    properties: {
      modules: {
        type: 'array',
        items: { type: 'string', enum: [...GIS_DIAGRAM_MODULES] },
        description: '按需模块：topology|algorithm|workflow|concept',
      },
    },
  },
  risk: 'safe',
};

export const RENDER_GIS_DIAGRAM_TOOL_DEF: ToolDefinition = {
  name: RENDER_GIS_DIAGRAM_TOOL_NAME,
  description:
    '教学示意优先选 subject，其他传 html。计算请用专用工具。',
  parameters: {
    type: 'object',
    properties: {
      title: { type: 'string', description: '简短标题（≤30字）' },
      summary: { type: 'string', description: '一句话教学摘要（≤80字，降级与无障碍展示）' },
      module: {
        type: 'string',
        enum: [...GIS_DIAGRAM_MODULES],
        description: '可选分类：topology|algorithm|workflow|concept',
      },
      subject: {type:'string',enum:[...subjects]},
      intensity:{type:'number'},
      html: {
        type: 'string',
        description: '纯 HTML/SVG 片段（≤20KB，无 DOCTYPE/外链，支持宿主 CSS 变量、.c-teal 等矿物色阶与 window.askTutor）。',
      },
    },
    required: ['title', 'summary'],
  },
  risk: 'safe',
};

export function executeGetGisDiagramGuide(
  args: Record<string, unknown>,
): Omit<ToolResult, 'callId' | 'name'> {
  const rawModules = Array.isArray(args.modules) ? args.modules : [];
  const validModules: GisDiagramModule[] = rawModules.filter(isGisDiagramModule);
  const guidelines = getGisDiagramGuidelines(validModules);
  return {
    ok: true,
    content: guidelines+'\n可选 subject：fold 褶皱倒置（intensity 25–44），peat 成煤，rain 雨影，aquifer 地下水，earth 地球圈层，cycle 水循环。其余用 html。',
  };
}

export function executeRenderGisDiagram(
  args: Record<string, unknown>,
  callId = '',
): Omit<ToolResult, 'callId' | 'name'> {
  const title = typeof args.title === 'string' ? Array.from(args.title.trim()).slice(0, 40).join('') : '';
  const summary = typeof args.summary === 'string' ? Array.from(args.summary.trim()).slice(0, 120).join('') : '';
  if (!title || !summary) {
    return {
      ok: false,
      content: '参数 title 与 summary 均为必填非空字符串，请修正后重试或改用纯文本讲解。',
      error: 'invalid_metadata',
    };
  }

  const rawHtml = scienceDiagram(args.subject,args.intensity) || (typeof args.html === 'string' ? args.html : '');
  const sanitized = sanitizeDiagramHtml(rawHtml);
  if (!sanitized.ok) {
    return {
      ok: false,
      content: `动态示意预检未通过（${sanitized.error}）：${sanitized.message} 请修正后重试或改为纯文本讲解。`,
      error: sanitized.error,
    };
  }

  const moduleVal = isGisDiagramModule(args.module) ? args.module : undefined;
  const groundedTerms = Array.isArray(args.groundedTerms)
    ? args.groundedTerms.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 6)
    : undefined;

  const instance: GisDiagramInstance = {
    callId,
    title,
    summary,
    html: sanitized.html,
    module: moduleVal,
    ...(groundedTerms && groundedTerms.length > 0 ? { groundedTerms } : {}),
    evidenceTier: 'illustrative-diagram',
  };

  const warnText = sanitized.warnings.length > 0 ? `\n[预检提示] ${sanitized.warnings.join('；')}` : '';
  return {
    ok: true,
    content: `[教学示意已挂载] ${title}：${summary}${warnText}\n请在下一步紧扣该图示完成简明讲解，勿重复调用图示工具。`,
    data: instance,
  };
}

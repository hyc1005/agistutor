import {waterTruth} from './rain-budget.ts';
import {readScene, waterPlate, waterText, focuses, recipe, links} from './water.ts';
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
    '三选一：preset + subject，scene + scene（水循环先查指南），free + html（仅定性）。',
  parameters: {
    type: 'object',
    properties: {
      title: { type: 'string', description: '简短标题（≤30字）' },
      summary: { type: 'string', description: '一句话教学摘要（≤80字，降级与无障碍展示）' },
      module: {
        type: 'string',
        enum: [...GIS_DIAGRAM_MODULES],
      },
      mode: {type:'string',enum:['preset','scene','free']},
      scene:{type:'object'},
      subject: {type:'string',enum:[...subjects]},
      intensity:{type:'number'},
      html: {
        type: 'string',
        description: 'HTML/SVG 片段（≤20KB，无外链）。',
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
  const guidelines = getGisDiagramGuidelines(validModules)+'\n水循环用 mode=scene，scene 选下面一种。river 可加 head=higher/equal/lower（两岸相对河水），可加 rain-soil、soil-aquifer 及对应对象。urban 可加 hard=0至100的整数。自由示意用 mode=free，只作定性解释。\n'+focuses.map(f=>waterText[f][0]+JSON.stringify(recipe(f))).join('\n');
  return {
    ok: true,
    content: guidelines+'\npaths 可从以下关系任选相连子集，objects 为端点去重集合：'+links.join('、')+'。aquifer-river 仅用于地下水补给河流。\n可选 subject：fold 褶皱倒置（intensity 25–44），peat 成煤，rain 雨影，aquifer 地下水，earth 地球圈层，cycle 水循环。其余用 html。',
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

  const {mode, subject, intensity, html, scene} = args;
  const invalid = () => ({ok:false, error:'invalid_diagram_mode', content:'请选择单一图解来源，无法表达时改用文字说明。'});
  if ((scene !== undefined && mode !== 'scene') || (mode !== undefined && mode !== 'preset' && mode !== 'free' && mode !== 'scene')) return invalid();
  const water = mode==='scene'?readScene(scene):undefined;
  if(mode==='scene'&&(!water||subject!==undefined||intensity!==undefined||html!==undefined))
    return {ok:false,error:'invalid_scene',content:'图解关系或来源无效。改用文字解释，不要改用自由图。'};
  if (mode === 'free' && (subject !== undefined || intensity !== undefined || typeof html !== 'string')) return invalid();
  const preset = mode === 'free' ? '' : scienceDiagram(subject, intensity);
  if (mode === 'preset' && (!preset || html !== undefined)) return invalid();
  const rawHtml = water ? waterPlate(water) : preset || (typeof html === 'string' ? html : '');
  if(water&&!rawHtml)return invalid();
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
    title: water?waterText[water.focus][0]:title,
    summary: water?waterText[water.focus][1]:summary,
    html: sanitized.html,
    ...(water?{water}:{}),
    module: moduleVal,
    ...(groundedTerms && groundedTerms.length > 0 ? { groundedTerms } : {}),
    evidenceTier: 'illustrative-diagram',
  };

  const warnText = sanitized.warnings.length > 0 ? `\n[预检提示] ${sanitized.warnings.join('；')}` : '';
  return {
    ok: true,
    content: `[教学示意已挂载] ${instance.title}：${instance.summary}${water?.hard!==undefined?waterTruth(water.hard):''}${warnText}\n请在下一步紧扣该图示完成简明讲解，勿重复调用图示工具。`,
    data: instance,
  };
}

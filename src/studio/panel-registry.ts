import { preferences } from './preferences.ts';
import type { HostAdapter, HostContext, ToolDefinition } from '../agent/types';
import {
  canExposeGisWidgetTool,
  executeRenderGisWidget,
  RENDER_GIS_WIDGET_TOOL_DEF,
  RENDER_GIS_WIDGET_TOOL_NAME,
} from '../agent/gis-widgets/tool.ts';
import {
  executeGetGisDiagramGuide,
  executeRenderGisDiagram,
  GET_GIS_DIAGRAM_GUIDE_TOOL_DEF,
  GET_GIS_DIAGRAM_GUIDE_TOOL_NAME,
  RENDER_GIS_DIAGRAM_TOOL_DEF,
  RENDER_GIS_DIAGRAM_TOOL_NAME,
} from '../agent/gis-diagrams/tool.ts';
import {
  executeGetGisPrimitiveGuide,
  executeRenderGisPrimitive,
  GET_GIS_PRIMITIVE_GUIDE_TOOL_DEF,
  GET_GIS_PRIMITIVE_GUIDE_TOOL_NAME,
  RENDER_GIS_PRIMITIVE_TOOL_DEF,
  RENDER_GIS_PRIMITIVE_TOOL_NAME,
} from '../agent/gis-primitives/tool.ts';

export type WorkspacePanelId = 'rustgis';

export interface WorkspacePanelMeta {
  id: WorkspacePanelId;
  title: string;
  shortLabel: string;
  description: string;
}

export const WORKSPACE_PANELS: readonly WorkspacePanelMeta[] = [
  {
    id: 'rustgis',
    title: 'RustGIS 制图画布',
    shortLabel: 'RustGIS',
    description: '同源 RustGIS WASM 引擎：支持图层管理、投影切换、符号化配色、标注、版面布局、导出与原生 Undo/Redo。',
  },
];

const WORKSPACE_SYSTEM_PROMPT = `你是 AGISTutor 独立 AI 制图工作台（#/studio）主 Agent：普通 GIS 问答直接作答；需操作地图而画布未打开时，先调 open_workspace_panel({"panel":"rustgis"}) 再执行。仅按工具回执报告成功，结论优先。若用户消息附带 <widget_anchor>，其中的 props 与 truth 为当前页面本地权威参数与计算结果：仅需解释时直接引用 truth（勿重复调用 render_gis_widget）；当用户明确要求修改参数或切换对比视角时，基于 props 合并变更并调用 render_gis_widget 派生新图示，勿声称修改了原图。三层交互图示路由（默认纯文字，宁缺毋滥，共享每轮 1 图上限）：简单定义、单一事实或几句话/小表格能讲清的问题直接用文字回答，不强行出图；仅当空间几何、动态参数、光谱/剖面/分布规律有图明显更易懂时再择一调用：① 投影变形、格陵兰/非洲面积对比、IDW 插值或球状半变异函数优先调 render_gis_widget；② 高频空间视觉母题（栅格 D8/坡度/卷积、矢量叠加/DE-9IM/PostGIS SQL、遥感光谱/NDVI、水准/GNSS DOP、分级设色、空间索引/图算法、地形剖面/圈层）按需查 get_gis_primitive_guide 后调 render_gis_primitive（concept_flow_card 仅限复杂多阶段演化或深度对照，简单对比直接用 Markdown 表格）；③ 仅对长尾空间机理示意先调 get_gis_diagram_guide 再调 render_gis_diagram。`;

/**
 * Composite HostAdapter for `#/studio`.
 * - Always provides workspace panel management tools (`list_workspace_panels`, `open_workspace_panel`, `close_workspace_panel`).
 * - Dynamically merges the active panel's adapter tools (e.g. `RustGisStudioAdapter`) only when that panel is mounted.
 */
export class StudioWorkspaceAdapter implements HostAdapter {
  readonly id = 'studio-workspace';

  private getActivePanel: () => WorkspacePanelId | null;
  private setActivePanel: (panel: WorkspacePanelId | null) => void;
  private getPanelAdapter: (panel: WorkspacePanelId) => HostAdapter | null;
  private onPanelOpened?: (panel: WorkspacePanelId, signal?: AbortSignal) => Promise<void>;

  constructor(opts: {
    getActivePanel: () => WorkspacePanelId | null;
    setActivePanel: (panel: WorkspacePanelId | null) => void;
    getPanelAdapter: (panel: WorkspacePanelId) => HostAdapter | null;
    onPanelOpened?: (panel: WorkspacePanelId, signal?: AbortSignal) => Promise<void>;
  }) {
    this.getActivePanel = opts.getActivePanel;
    this.setActivePanel = opts.setActivePanel;
    this.getPanelAdapter = opts.getPanelAdapter;
    this.onPanelOpened = opts.onPanelOpened;
  }

  get budget() {
    return this.getPanelAdapter('rustgis')?.budget;
  }

  get systemPrompt(): string {
    const active = this.getActivePanel();
    const child = active ? this.getPanelAdapter(active) : null;
    if (!child) return WORKSPACE_SYSTEM_PROMPT;
    return `${WORKSPACE_SYSTEM_PROMPT}\n---\n${child.systemPrompt}`;
  }

  get turnGuidance(): string {
    const active = this.getActivePanel();
    const child = active ? this.getPanelAdapter(active) : null;
    const prefs = preferences();
    return [
      prefs.detail ? '制图完成时简述关键设计依据。' : '默认只说成果和关键变化，不列命令和参数。',
      prefs.preserve ? '局部修改默认保留视野。' : '',
      child?.turnGuidance ?? '',
    ].filter(Boolean).join('\n');
  }

  async getContext(): Promise<HostContext> {
    const active = this.getActivePanel();
    const child = active ? this.getPanelAdapter(active) : null;
    const childCtx = child ? await child.getContext() : null;
    const state = {
      activePanel: active,
      availablePanels: WORKSPACE_PANELS.map((p) => p.id),
      panelContext: childCtx?.state ?? null,
    };
    const summary = JSON.stringify(state);
    return {
      hostId: this.id,
      summary,
      state,
      fingerprint: `${active ?? 'none'}|${childCtx?.fingerprint ?? ''}`,
    };
  }

  listTools(): ToolDefinition[] {
    const baseTools: ToolDefinition[] = [
      {
        name: 'list_workspace_panels',
        description: '列出可挂载画布组件。',
        parameters: { type: 'object', properties: {} },
        risk: 'safe',
      },
      {
        name: 'open_workspace_panel',
        description: '挂载并打开画布组件（如 rustgis）。',
        parameters: {
          type: 'object',
          properties: {
            panel: { type: 'string', enum: WORKSPACE_PANELS.map((p) => p.id) },
          },
          required: ['panel'],
        },
        risk: 'safe',
      },
      {
        name: 'close_workspace_panel',
        description: '收起并卸载当前画布组件。',
        parameters: { type: 'object', properties: {} },
        risk: 'safe',
      },
    ];
    if (canExposeGisWidgetTool()) {
      baseTools.push(
        RENDER_GIS_WIDGET_TOOL_DEF,
        GET_GIS_PRIMITIVE_GUIDE_TOOL_DEF,
        RENDER_GIS_PRIMITIVE_TOOL_DEF,
        GET_GIS_DIAGRAM_GUIDE_TOOL_DEF,
        RENDER_GIS_DIAGRAM_TOOL_DEF,
      );
    }

    const active = this.getActivePanel();
    const child = active ? this.getPanelAdapter(active) : null;
    return child ? [...baseTools, ...child.listTools()] : baseTools;
  }

  async callTool(name: string, args: Record<string, unknown>, signal?: AbortSignal) {
    if (name === 'list_workspace_panels') {
      return {
        ok: true,
        content: JSON.stringify({
          activePanel: this.getActivePanel(),
          panels: WORKSPACE_PANELS,
        }),
      };
    }
    if (name === 'open_workspace_panel') {
      const panel = args.panel === 'rustgis' ? 'rustgis' : null;
      if (!panel) {
        return { ok: false, content: `未知画布组件: ${String(args.panel)}`, error: 'unknown panel' };
      }
      this.setActivePanel(panel);
      if (this.onPanelOpened) {
        try {
          await this.onPanelOpened(panel, signal);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          return {
            ok: false,
            content: JSON.stringify({ ok: false, activePanel: panel, error: msg }),
            error: msg,
          };
        }
      }
      return {
        ok: true,
        content: JSON.stringify({
          ok: true,
          activePanel: panel,
          ready: true,
          note: '画布已挂载并就绪，现在可以直接调用 inspect_project / load_sample_or_geojson / run_rustgis_command 等制图工具。',
        }),
      };
    }
    if (name === 'close_workspace_panel') {
      this.setActivePanel(null);
      return { ok: true, content: JSON.stringify({ ok: true, activePanel: null }) };
    }
    if (name === RENDER_GIS_WIDGET_TOOL_NAME) {
      return executeRenderGisWidget(args);
    }
    if (name === GET_GIS_PRIMITIVE_GUIDE_TOOL_NAME) {
      return executeGetGisPrimitiveGuide(args);
    }
    if (name === RENDER_GIS_PRIMITIVE_TOOL_NAME) {
      return executeRenderGisPrimitive(args);
    }
    if (name === GET_GIS_DIAGRAM_GUIDE_TOOL_NAME) {
      return executeGetGisDiagramGuide(args);
    }
    if (name === RENDER_GIS_DIAGRAM_TOOL_NAME) {
      return executeRenderGisDiagram(args);
    }

    const active = this.getActivePanel();
    const child = active ? this.getPanelAdapter(active) : null;
    if (!child) {
      return {
        ok: false,
        content: `当前未挂载画布组件，无法执行 ${name}。请先调用 open_workspace_panel。`,
        error: 'panel not mounted',
      };
    }
    return child.callTool(name, args, signal);
  }
}

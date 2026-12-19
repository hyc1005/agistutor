import { preferences } from './preferences';
import type { HostAdapter, HostContext, ToolDefinition } from '../agent/types';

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

const WORKSPACE_SYSTEM_PROMPT = `你是 AGISTutor 独立 AI 制图工作台（#/studio）的主 Agent，擅长 GIS 原理讲解、空间分析方案规划以及按需调用画布工具完成出版级制图任务。

核心规则：
1. 普通 GIS 问答、概念推导、制图方案设计请直接作答，无需打开重型画布。
2. 当用户需要实际操作图层、切换投影、符号化配色、标注、版面布局或导出地图，而 RustGIS 画布尚未打开时，先调用 open_workspace_panel({"panel": "rustgis"}) 挂载画布，再使用 RustGIS 制图工具完成操作。
3. 必须通过工具返回结果确认操作成功，绝不臆造图层名、字段名或执行结果。

结论优先，按任务详略作答。`;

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
    const prefs = preferences();
    const guidance = [
      '优先使用已有图层。制图时在任务范围内主动完善视觉层级，局部修改保留无关样式，不重复加载底图或重建布局。简单操作一句话交代结果，分析给出结论与依据，未完成时说明影响和下一步。',
      prefs.detail ? '制图完成时简述关键设计依据。' : '默认只说成果和关键变化，除非用户询问，不列命令和参数。',
      prefs.preserve ? '局部修改默认保留视野，除非用户指定重新定位。' : '',
    ].join('\n');
    if (!child) return [WORKSPACE_SYSTEM_PROMPT, guidance].join('\n');
    return `${WORKSPACE_SYSTEM_PROMPT}\n${guidance}\n---\n当前已挂载画布组件（${active}）操作规范：\n${child.systemPrompt}`;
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
        description: '列出当前独立工作台支持按需挂载的画布/工具组件（如 rustgis）。',
        parameters: { type: 'object', properties: {} },
        risk: 'safe',
      },
      {
        name: 'open_workspace_panel',
        description: '按需挂载并展开一个工作台画布组件（例如打开 rustgis 进行制图与空间操作）。',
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
        description: '收起并卸载当前右侧画布组件，回到纯粹的 Agent 对话视图。',
        parameters: { type: 'object', properties: {} },
        risk: 'safe',
      },
    ];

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

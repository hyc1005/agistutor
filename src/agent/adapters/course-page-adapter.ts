import type { HostAdapter, HostContext, ToolDefinition } from '../types';
import { getAgentContext, subscribeAgentContext } from '../../agent-context';

const COURSE_SYSTEM_PROMPT = `你是 AGISTutor 的 AI 地理助教。当前用户正在浏览 AGISTutor 教学页面（首页水滴地球、概念讲解页或标本/图板预览）。

核心规则：
1. 紧扣 <host_context> 中提供的当前课程章节、活动状态与正在查看的图板/标本信息作答，准确、简洁、通俗易懂。
2. 如需确认最新页面或图板细节，可调用 inspect_current_page 读取。
3. 你处于只读教学答疑模式，不直接操控闯关关卡。如果用户明确希望进行实际制图、投影切换、空间分析或版面排版，可简明提示他们点击「在独立工作台继续」进入 #/studio。`;

export class CoursePageAdapter implements HostAdapter {
  readonly id = 'course-page';
  readonly systemPrompt = COURSE_SYSTEM_PROMPT;

  onContextChange(listener: () => void): () => void {
    return subscribeAgentContext(listener);
  }

  async getContext(): Promise<HostContext> {
    const page = getAgentContext();
    const state = {
      route: page.route,
      courseId: page.courseId ?? null,
      chapterId: page.chapterId ?? null,
      chapterTitle: page.chapterTitle ?? null,
      activityState: page.activityState ?? null,
      activeMedia: page.activeMedia
        ? {
            kind: page.activeMedia.kind,
            title: page.activeMedia.title,
            subtitle: page.activeMedia.subtitle,
            caption: page.activeMedia.caption,
            facts: page.activeMedia.facts,
          }
        : null,
    };
    const summary = JSON.stringify(state);
    return {
      hostId: this.id,
      summary,
      state,
      fingerprint: `${page.route}|${page.updatedAt}|${summary}`,
    };
  }

  listTools(): ToolDefinition[] {
    return [
      {
        name: 'inspect_current_page',
        description: '读取用户当前所在教学页面、章节以及正在预览的图板/标本说明。',
        parameters: { type: 'object', properties: {} },
        risk: 'safe',
      },
    ];
  }

  async callTool(name: string) {
    if (name === 'inspect_current_page') {
      const ctx = await this.getContext();
      return { ok: true, content: ctx.summary, data: ctx.state };
    }
    return { ok: false, content: `未知工具: ${name}`, error: `Unknown tool: ${name}` };
  }
}

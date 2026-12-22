/**
 * 标准工作台自定义课程（schemaVersion: 2, kind: 'workbench'）。
 * 让代码基础不强的作者也能直接使用 AGISTutor 内置课程同款的
 * CourseChapterDeck / ExhibitFrame / ChapterReadout / 分段按钮 / 下拉框 / 精密滑条 / ExercismQuiz / 概念速查。
 */

export type WorkbenchControl =
  | {
      kind: 'buttons';
      label: string;
      options: { id: string; label: string }[];
    }
  | {
      kind: 'select';
      label: string;
      options: { id: string; label: string; meta?: string }[];
    }
  | {
      kind: 'slider';
      label: string;
      min: number;
      max: number;
      step: number;
      unit: string;
      defaultValue: number;
      stops: { max: number; stateId: string; badge?: string }[];
    };

export type DiagramPreset =
  | 'subduction'
  | 'ridge'
  | 'collision'
  | 'transform'
  | 'depth-profile'
  | 'earth-layers';

export type WorkbenchVisual =
  | {
      kind: 'diagram';
      preset: DiagramPreset;
      focus?: string;
      depthKm?: number;
    }
  | {
      kind: 'bars';
      unit: string;
      items: { label: string; value: number; note?: string; accent?: boolean }[];
    }
  | {
      kind: 'image';
      src: string;
      alt: string;
      caption?: string;
    };

export type WorkbenchState = {
  id: string;
  title: string;
  tag?: string;
  conclusion: string;
  metrics: { label: string; value: string }[];
  visual: WorkbenchVisual;
  meter?: { label: string; value: string };
  footerNote?: string;
};

export type WorkbenchChapter = {
  id: string;
  code: string;
  title: string;
  exhibitTitle: string;
  exhibitMeta: string;
  question: string;
  missionPrompt?: string;
  missionDoneLabel?: string;
  control: WorkbenchControl;
  states: WorkbenchState[];
};

export type WorkbenchQuizItem = {
  id: string;
  prompt: string;
  choices: { id: string; label: string }[];
  answer: string;
  explain: string;
  chapterId?: string;
};

export type WorkbenchCourse = {
  schemaVersion: 2;
  kind: 'workbench';
  id: string;
  title: string;
  subtitle: string;
  attribution: string;
  chapters: WorkbenchChapter[];
  quiz: WorkbenchQuizItem[];
  glossary: { term: string; detail: string }[];
};

const STORAGE_KEY = 'agistutor:workbench-courses:v1';
export const MAX_WORKBENCH_PACKAGE = 2 * 1024 * 1024;

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label}格式无效，应为对象。`);
  }
  return value as Record<string, unknown>;
}

function asText(value: unknown, label: string, max = 600, allowEmpty = false): string {
  if (typeof value !== 'string') throw new Error(`${label}应为文本。`);
  const trimmed = value.trim();
  if (!allowEmpty && !trimmed) throw new Error(`${label}不能为空。`);
  return trimmed.slice(0, max);
}

export function isWorkbenchCourseJson(raw: unknown): boolean {
  return Boolean(
    raw && typeof raw === 'object' && !Array.isArray(raw)
    && (raw as Record<string, unknown>).kind === 'workbench'
    && (raw as Record<string, unknown>).schemaVersion === 2,
  );
}

export function validateWorkbenchCourse(raw: unknown, keepId?: string): WorkbenchCourse {
  const obj = asRecord(raw, '工作台课程');
  if (obj.schemaVersion !== 2 || obj.kind !== 'workbench') {
    throw new Error('工作台课程需包含 schemaVersion: 2 与 kind: "workbench"。');
  }
  const title = asText(obj.title, '课程标题', 100);
  const subtitle = typeof obj.subtitle === 'string' ? obj.subtitle.trim().slice(0, 240) : '';
  const attribution = typeof obj.attribution === 'string' ? obj.attribution.trim().slice(0, 300) : '';

  if (!Array.isArray(obj.chapters) || obj.chapters.length === 0) {
    throw new Error('工作台课程至少需要 1 个交互章节。');
  }
  const chapters: WorkbenchChapter[] = obj.chapters.slice(0, 12).map((item, idx) => {
    const ch = asRecord(item, `第 ${idx + 1} 节`);
    const id = asText(ch.id, `第 ${idx + 1} 节 ID`, 60);
    const code = typeof ch.code === 'string' && ch.code.trim() ? ch.code.trim().slice(0, 6) : String(idx + 1).padStart(2, '0');
    const chTitle = asText(ch.title, `第 ${idx + 1} 节标题`, 40);
    const exhibitTitle = asText(ch.exhibitTitle ?? chTitle, `第 ${idx + 1} 节展品标题`, 60);
    const exhibitMeta = typeof ch.exhibitMeta === 'string' ? ch.exhibitMeta.trim().slice(0, 60) : '交互模拟';
    const question = asText(ch.question, `第 ${idx + 1} 节核心问题`, 180);

    const ctrlObj = asRecord(ch.control, `第 ${idx + 1} 节控件`);
    let control: WorkbenchControl;
    if (ctrlObj.kind === 'buttons' || ctrlObj.kind === 'select') {
      if (!Array.isArray(ctrlObj.options) || ctrlObj.options.length === 0) {
        throw new Error(`第 ${idx + 1} 节控件至少需要 1 个选项。`);
      }
      const options = ctrlObj.options.slice(0, 10).map((opt, oi) => {
        const o = asRecord(opt, `选项 ${oi + 1}`);
        return {
          id: asText(o.id, `选项 ${oi + 1} ID`, 60),
          label: asText(o.label, `选项 ${oi + 1} 名称`, 40),
          ...(typeof o.meta === 'string' && o.meta.trim() ? { meta: o.meta.trim().slice(0, 40) } : {}),
        };
      });
      control = ctrlObj.kind === 'buttons'
        ? { kind: 'buttons', label: asText(ctrlObj.label ?? '切换状态', '控件标签', 40), options: options.map(({ id: oid, label }) => ({ id: oid, label })) }
        : { kind: 'select', label: asText(ctrlObj.label ?? '选择对象', '控件标签', 40), options };
    } else if (ctrlObj.kind === 'slider') {
      const min = Number(ctrlObj.min);
      const max = Number(ctrlObj.max);
      const step = Number(ctrlObj.step) || 1;
      const defaultValue = Number(ctrlObj.defaultValue ?? min);
      if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
        throw new Error(`第 ${idx + 1} 节滑条范围无效。`);
      }
      if (!Array.isArray(ctrlObj.stops) || ctrlObj.stops.length === 0) {
        throw new Error(`第 ${idx + 1} 节滑条至少需要 1 个分段映射。`);
      }
      const stops = ctrlObj.stops.slice(0, 8).map((s, si) => {
        const st = asRecord(s, `滑条分段 ${si + 1}`);
        return {
          max: Number(st.max),
          stateId: asText(st.stateId, `滑条分段 ${si + 1} stateId`, 60),
          ...(typeof st.badge === 'string' && st.badge.trim() ? { badge: st.badge.trim().slice(0, 30) } : {}),
        };
      });
      control = {
        kind: 'slider',
        label: asText(ctrlObj.label ?? '参数调节', '滑条标签', 40),
        min,
        max,
        step: step > 0 ? step : 1,
        unit: typeof ctrlObj.unit === 'string' ? ctrlObj.unit.trim().slice(0, 16) : '',
        defaultValue: Math.min(max, Math.max(min, Number.isFinite(defaultValue) ? defaultValue : min)),
        stops,
      };
    } else {
      throw new Error(`第 ${idx + 1} 节控件类型不支持（需为 buttons / select / slider）。`);
    }

    if (!Array.isArray(ch.states) || ch.states.length === 0) {
      throw new Error(`第 ${idx + 1} 节至少需要 1 个展示状态。`);
    }
    const states: WorkbenchState[] = ch.states.slice(0, 10).map((s, si) => {
      const st = asRecord(s, `状态 ${si + 1}`);
      const visualRaw = asRecord(st.visual, `状态 ${si + 1} 舞台配置`);
      let visual: WorkbenchVisual;
      if (visualRaw.kind === 'diagram') {
        visual = {
          kind: 'diagram',
          preset: asText(visualRaw.preset, '图解预设', 40) as DiagramPreset,
          ...(typeof visualRaw.focus === 'string' ? { focus: visualRaw.focus.slice(0, 40) } : {}),
          ...(typeof visualRaw.depthKm === 'number' && Number.isFinite(visualRaw.depthKm) ? { depthKm: visualRaw.depthKm } : {}),
        };
      } else if (visualRaw.kind === 'bars') {
        const items = Array.isArray(visualRaw.items) ? visualRaw.items.slice(0, 8).map((b, bi) => {
          const bar = asRecord(b, `柱状项 ${bi + 1}`);
          return {
            label: asText(bar.label, `柱状项 ${bi + 1} 名称`, 32),
            value: Number(bar.value) || 0,
            ...(typeof bar.note === 'string' ? { note: bar.note.slice(0, 40) } : {}),
            ...(bar.accent ? { accent: true } : {}),
          };
        }) : [];
        visual = { kind: 'bars', unit: typeof visualRaw.unit === 'string' ? visualRaw.unit.slice(0, 20) : '', items };
      } else if (visualRaw.kind === 'image') {
        visual = {
          kind: 'image',
          src: asText(visualRaw.src, '图片地址', 500),
          alt: asText(visualRaw.alt ?? '展品图片', '图片说明', 120),
          ...(typeof visualRaw.caption === 'string' ? { caption: visualRaw.caption.slice(0, 160) } : {}),
        };
      } else {
        throw new Error(`状态 ${si + 1} 舞台类型不支持。`);
      }

      const metrics = Array.isArray(st.metrics)
        ? st.metrics.slice(0, 3).map((m, mi) => {
          const mr = asRecord(m, `指标 ${mi + 1}`);
          return {
            label: asText(mr.label, `指标 ${mi + 1} 名称`, 30),
            value: asText(mr.value, `指标 ${mi + 1} 数值`, 40),
          };
        })
        : [];

      const meter = st.meter && typeof st.meter === 'object'
        ? {
          label: asText((st.meter as Record<string, unknown>).label, '仪表标签', 30),
          value: asText((st.meter as Record<string, unknown>).value, '仪表数值', 30),
        }
        : undefined;

      return {
        id: asText(st.id, `状态 ${si + 1} ID`, 60),
        title: asText(st.title, `状态 ${si + 1} 标题`, 80),
        ...(typeof st.tag === 'string' && st.tag.trim() ? { tag: st.tag.trim().slice(0, 32) } : {}),
        conclusion: asText(st.conclusion, `状态 ${si + 1} 结论`, 400),
        metrics,
        visual,
        ...(meter ? { meter } : {}),
        ...(typeof st.footerNote === 'string' && st.footerNote.trim() ? { footerNote: st.footerNote.trim().slice(0, 120) } : {}),
      };
    });

    return {
      id,
      code,
      title: chTitle,
      exhibitTitle,
      exhibitMeta,
      question,
      ...(typeof ch.missionPrompt === 'string' && ch.missionPrompt.trim() ? { missionPrompt: ch.missionPrompt.trim().slice(0, 120) } : {}),
      ...(typeof ch.missionDoneLabel === 'string' && ch.missionDoneLabel.trim() ? { missionDoneLabel: ch.missionDoneLabel.trim().slice(0, 120) } : {}),
      control,
      states,
    };
  });

  const quiz: WorkbenchQuizItem[] = Array.isArray(obj.quiz)
    ? obj.quiz.slice(0, 12).map((q, qi) => {
      const qr = asRecord(q, `自测题 ${qi + 1}`);
      const choices = Array.isArray(qr.choices)
        ? qr.choices.slice(0, 5).map((c, ci) => {
          const cr = asRecord(c, `选项 ${ci + 1}`);
          return {
            id: asText(cr.id, `选项 ${ci + 1} ID`, 20),
            label: asText(cr.label, `选项 ${ci + 1} 文案`, 140),
          };
        })
        : [];
      return {
        id: asText(qr.id ?? `q-${qi + 1}`, `题目 ${qi + 1} ID`, 40),
        prompt: asText(qr.prompt, `题目 ${qi + 1} 题干`, 240),
        choices,
        answer: asText(qr.answer, `题目 ${qi + 1} 答案`, 20),
        explain: asText(qr.explain, `题目 ${qi + 1} 解析`, 300),
        ...(typeof qr.chapterId === 'string' && qr.chapterId.trim() ? { chapterId: qr.chapterId.trim().slice(0, 60) } : {}),
      };
    })
    : [];

  const glossary = Array.isArray(obj.glossary)
    ? obj.glossary.slice(0, 20).map((g, gi) => {
      const gr = asRecord(g, `术语 ${gi + 1}`);
      return {
        term: asText(gr.term, `术语 ${gi + 1} 名称`, 60),
        detail: asText(gr.detail, `术语 ${gi + 1} 说明`, 300),
      };
    })
    : [];

  const resolvedId = keepId
    ?? (typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 80) : crypto.randomUUID());

  return {
    schemaVersion: 2,
    kind: 'workbench',
    id: resolvedId,
    title,
    subtitle,
    attribution,
    chapters,
    quiz,
    glossary,
  };
}

export function readWorkbenchCourses(): WorkbenchCourse[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((entry) => {
      try { return [validateWorkbenchCourse(entry)]; } catch { return []; }
    });
  } catch {
    return [];
  }
}

export function saveWorkbenchCourses(courses: WorkbenchCourse[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(courses));
}

export function upsertWorkbenchCourse(course: WorkbenchCourse): WorkbenchCourse[] {
  const existing = readWorkbenchCourses();
  const idx = existing.findIndex((item) => item.id === course.id);
  const next = idx >= 0
    ? existing.map((item, at) => (at === idx ? course : item))
    : [course, ...existing];
  saveWorkbenchCourses(next);
  return next;
}

export function removeWorkbenchCourse(id: string): WorkbenchCourse[] {
  const next = readWorkbenchCourses().filter((item) => item.id !== id);
  saveWorkbenchCourses(next);
  return next;
}

export function emptyWorkbenchCourse(): WorkbenchCourse {
  return {
    schemaVersion: 2,
    kind: 'workbench',
    id: crypto.randomUUID(),
    title: '未命名工作台课程',
    subtitle: '使用 AGISTutor 标准课程工作台组件编排的交互式课程。',
    attribution: '作者自建教学内容',
    chapters: [
      {
        id: 'ch-1',
        code: '01',
        title: '核心概念',
        exhibitTitle: '现象对比展品',
        exhibitMeta: '分段按钮 · 状态联动',
        question: '切换不同状态时，核心指标和左侧图解发生了什么变化？',
        missionPrompt: '点击下方任意状态按钮，观察左侧剖面与右侧读数变化。',
        missionDoneLabel: '已完成状态对比探索',
        control: {
          kind: 'buttons',
          label: '切换状态',
          options: [
            { id: 'st-a', label: '状态 A' },
            { id: 'st-b', label: '状态 B' },
          ],
        },
        states: [
          {
            id: 'st-a',
            title: '状态 A 的科学结论',
            tag: '基准对照',
            conclusion: '在这里写 1–2 句准确、凝练的结论，右侧与左侧展品会同步联动。',
            metrics: [
              { label: '核心指标 1', value: '8.5 cm/yr' },
              { label: '核心指标 2', value: '600 km' },
            ],
            visual: { kind: 'diagram', preset: 'subduction' },
            meter: { label: '状态', value: 'A' },
          },
          {
            id: 'st-b',
            title: '状态 B 的科学结论',
            tag: '对比观察',
            conclusion: '切换按钮后，结论、指标和左侧视觉舞台都会平滑同步切换。',
            metrics: [
              { label: '核心指标 1', value: '2.5 cm/yr' },
              { label: '核心指标 2', value: '10 km' },
            ],
            visual: { kind: 'diagram', preset: 'ridge' },
            meter: { label: '状态', value: 'B' },
          },
        ],
      },
    ],
    quiz: [
      {
        id: 'q-1',
        prompt: '在 AGISTutor 标准工作台课程中，哪种控件最适合连续数值（如震源深度、海拔）的实时探索？',
        choices: [
          { id: 'a', label: '精密游标滑条（TactileSlider）' },
          { id: 'b', label: '静态纯文本段落' },
          { id: 'c', label: '普通超链接' },
        ],
        answer: 'a',
        explain: '精密滑条可以将连续数值区间自动映射到不同教学状态，并实时更新左侧剖面和右侧指标。',
        chapterId: 'ch-1',
      },
    ],
    glossary: [
      { term: '标准工作台课程', detail: '直接复用 CourseChapterDeck、ExhibitFrame、ChapterReadout 与安全 API 组装的交互课程。' },
    ],
  };
}

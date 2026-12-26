import { buildSpatialSteps, type SpatialStepKind, type SpatialStepRecord } from './studio-progress.ts';

export interface StudioRecipeStep {
  title: string;
  kind: SpatialStepKind;
  commands: string[];
  sqlWhere?: string;
  summary?: string;
  teachingNote?: string;
}

export interface StudioRecipe {
  id: string;
  title: string;
  prompt: string;
  createdAt: number;
  layerNames: string[];
  steps: StudioRecipeStep[];
  replayPrompt: string;
}

const RECIPE_STORAGE_KEY = 'agistutor:studio-recipes:v1';
const MAX_SAVED_RECIPES = 24;

function canUseStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';
  } catch {
    return false;
  }
}

export function buildReplayPrompt(prompt: string, steps: StudioRecipeStep[], layerNames: string[]): string {
  const stepLines = steps.map((s, idx) => {
    const parts = [
      `${idx + 1}. ${s.title}`,
      s.summary ? `（${s.summary}）` : '',
      s.sqlWhere ? ` [WHERE: ${s.sqlWhere}]` : '',
    ].filter(Boolean);
    return parts.join('');
  });
  return [
    `请按以下已固化的空间分析配方逐步执行：`,
    layerNames.length ? `目标图层：${layerNames.join('、')}` : '',
    `原始任务：${prompt.trim()}`,
    `标准步骤：`,
    ...stepLines,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildRecipeFromTurn(input: {
  prompt: string;
  steps?: SpatialStepRecord[];
  items?: Array<{ id: string; toolTrace?: Parameters<typeof buildSpatialSteps>[0][number]['toolTrace'] }>;
  layerNames?: string[];
  title?: string;
}): StudioRecipe | null {
  const spatialSteps = input.steps ?? (input.items ? buildSpatialSteps(input.items) : []);
  if (!spatialSteps.length) return null;

  const cleanPrompt = input.prompt.trim() || spatialSteps[0].title;
  const derivedTitle = (input.title?.trim() || cleanPrompt.replace(/\s+/g, ' '))
    .slice(0, 28);
  const title = derivedTitle.length < cleanPrompt.trim().length && !input.title
    ? `${derivedTitle}…`
    : derivedTitle;
  const layerNames = Array.from(new Set((input.layerNames ?? []).filter(Boolean)));
  const steps: StudioRecipeStep[] = spatialSteps.map((s) => ({
    title: s.title,
    kind: s.kind,
    commands: s.commands.map((c) => c.command),
    ...(s.sqlWhere ? { sqlWhere: s.sqlWhere } : {}),
    ...(s.summary ? { summary: s.summary } : {}),
    ...(s.teachingNote ? { teachingNote: s.teachingNote } : {}),
  }));

  return {
    id: `rcp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    prompt: cleanPrompt,
    createdAt: Date.now(),
    layerNames,
    steps,
    replayPrompt: buildReplayPrompt(cleanPrompt, steps, layerNames),
  };
}

export function loadStudioRecipes(): StudioRecipe[] {
  if (!canUseStorage()) return [];
  try {
    const raw = localStorage.getItem(RECIPE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is StudioRecipe =>
        Boolean(r && typeof r.id === 'string' && typeof r.title === 'string' && Array.isArray(r.steps)),
    );
  } catch {
    return [];
  }
}

export function saveStudioRecipe(list: StudioRecipe[], recipe: StudioRecipe): StudioRecipe[] {
  const deduped = list.filter((r) => r.id !== recipe.id);
  const next = [recipe, ...deduped].slice(0, MAX_SAVED_RECIPES);
  if (canUseStorage()) {
    try {
      localStorage.setItem(RECIPE_STORAGE_KEY, JSON.stringify(next));
    } catch { /* ignore quota */ }
  }
  return next;
}

export function deleteStudioRecipe(list: StudioRecipe[], id: string): StudioRecipe[] {
  const next = list.filter((r) => r.id !== id);
  if (canUseStorage()) {
    try {
      localStorage.setItem(RECIPE_STORAGE_KEY, JSON.stringify(next));
    } catch { /* ignore */ }
  }
  return next;
}

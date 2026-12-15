import { CASES, COURSES, casePhase, readCaseProgress } from './curriculum.ts';
import {
  EARTH_STEPS,
  achievementById,
  evaluateAchievementDetails,
  evaluateAchievements,
  type AchievementDef,
  type AchievementId,
  type CaseStatusMap,
  type CourseMastery,
  type CurriculumProgressSnapshot,
  type CustomCourseBadge,
  type CustomCourseCompletion,
  type SealIconKind,
} from './achievements.ts';

// Old tabs still write six-step snapshots. Bootstrap from v1, then isolate further writes.
const LEGACY_KEY = 'agistutor:curriculum-progress-v1';
export const CURRICULUM_PROGRESS_KEY = 'agistutor:curriculum-progress-v2';

const VALID_COURSE_IDS = new Set([...COURSES.map((c) => c.id), 'custom']);

export function createEmptyProgress(): CurriculumProgressSnapshot {
  return {
    version: 1,
    courses: {},
    notifiedAchievements: [],
    updatedAt: 0,
  };
}

export function normalizeProgress(raw: unknown): CurriculumProgressSnapshot {
  if (!raw || typeof raw !== 'object') return createEmptyProgress();
  const obj = raw as Record<string, unknown>;
  const courses: Record<string, CourseMastery> = {};
  if (obj.courses && typeof obj.courses === 'object') {
    for (const [id, value] of Object.entries(obj.courses as Record<string, unknown>)) {
      if (!VALID_COURSE_IDS.has(id) || !value || typeof value !== 'object') continue;
      const item = value as Record<string, unknown>;
      const totalSteps = Number.isInteger(item.totalSteps) && (item.totalSteps as number) >= 0
        ? (item.totalSteps as number)
        : 0;
      if (id === 'earth' && totalSteps !== EARTH_STEPS) continue;
      const visitedRaw = Array.isArray(item.visitedSteps) ? item.visitedSteps : [];
      const visitedSteps = Array.from(
        new Set(
          visitedRaw.filter(
            (n): n is number =>
              Number.isInteger(n) && n >= 0 && (totalSteps === 0 || n < totalSteps),
          ),
        ),
      ).sort((a, b) => a - b);
      const completedAt =
        (id !== 'earth' || visitedSteps.length === EARTH_STEPS) &&
        typeof item.completedAt === 'number' && Number.isFinite(item.completedAt) && item.completedAt > 0
          ? item.completedAt
          : undefined;
      const interactionsRaw = Array.isArray(item.interactions) ? item.interactions : [];
      const interactions = Array.from(
        new Set(interactionsRaw.filter((s): s is string => typeof s === 'string' && s.length > 0 && s.length <= 64)),
      );
      courses[id] = {
        visitedSteps,
        totalSteps,
        ...(completedAt !== undefined ? { completedAt } : {}),
        ...(interactions.length > 0 ? { interactions } : {}),
      };
    }
  }
  const notifiedRaw = Array.isArray(obj.notifiedAchievements) ? obj.notifiedAchievements : [];
  const notifiedAchievements = Array.from(
    new Set(notifiedRaw.filter((s): s is string => typeof s === 'string' && s.length > 0)),
  );
  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) && obj.updatedAt >= 0
      ? obj.updatedAt
      : 0;

  const unlockedAt: Record<string, number> = {};
  if (obj.unlockedAt && typeof obj.unlockedAt === 'object' && !Array.isArray(obj.unlockedAt)) {
    for (const [k, v] of Object.entries(obj.unlockedAt as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        unlockedAt[k] = v;
      }
    }
  }

  if (courses.earth?.visitedSteps.length !== EARTH_STEPS) delete unlockedAt['earth-explorer'];
  const pinnedRaw = Array.isArray(obj.pinnedSeals) ? obj.pinnedSeals : [];
  const pinnedSeals = Array.from(
    new Set(pinnedRaw.filter((s): s is string => typeof s === 'string' && s.length > 0 && s.length <= 64)),
  ).slice(0, 8);

  const exportedRaw = Array.isArray(obj.exportedPlates) ? obj.exportedPlates : [];
  const exportedPlates = Array.from(
    new Set(exportedRaw.filter((s): s is string => typeof s === 'string' && s.length > 0 && s.length <= 64)),
  );

  const customCompleted: Record<string, CustomCourseCompletion> = {};
  if (obj.customCompleted && typeof obj.customCompleted === 'object' && !Array.isArray(obj.customCompleted)) {
    for (const [cid, val] of Object.entries(obj.customCompleted as Record<string, unknown>)) {
      if (!cid || cid.length > 96 || !val || typeof val !== 'object') continue;
      const rec = val as Record<string, unknown>;
      const title = typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim().slice(0, 64) : cid;
      const completedAt =
        typeof rec.completedAt === 'number' && Number.isFinite(rec.completedAt) && rec.completedAt > 0
          ? rec.completedAt
          : Date.now();
      let badge: CustomCourseBadge | undefined;
      if (rec.badge && typeof rec.badge === 'object') {
        const b = rec.badge as Record<string, unknown>;
        if (typeof b.title === 'string' && b.title.trim()) {
          badge = {
            title: b.title.trim().slice(0, 24),
            ...(typeof b.code === 'string' && b.code.trim() ? { code: b.code.trim().slice(0, 8) } : {}),
            ...(typeof b.icon === 'string' ? { icon: b.icon as SealIconKind } : {}),
            ...(typeof b.summary === 'string' && b.summary.trim() ? { summary: b.summary.trim().slice(0, 80) } : {}),
          };
        }
      }
      customCompleted[cid] = { title, completedAt, ...(badge ? { badge } : {}) };
    }
  }

  return {
    version: 1,
    courses,
    notifiedAchievements,
    updatedAt,
    ...(Object.keys(unlockedAt).length > 0 ? { unlockedAt } : {}),
    ...(pinnedSeals.length > 0 ? { pinnedSeals } : {}),
    ...(exportedPlates.length > 0 ? { exportedPlates } : {}),
    ...(Object.keys(customCompleted).length > 0 ? { customCompleted } : {}),
  };
}

export function serializeProgressBackup(snapshot: CurriculumProgressSnapshot): string {
  return JSON.stringify(
    {
      schema: 'agistutor-progress',
      version: 1,
      exportedAt: new Date().toISOString(),
      courses: snapshot.courses,
      notifiedAchievements: snapshot.notifiedAchievements,
      updatedAt: snapshot.updatedAt,
      ...(snapshot.unlockedAt && Object.keys(snapshot.unlockedAt).length > 0
        ? { unlockedAt: snapshot.unlockedAt }
        : {}),
      ...(snapshot.pinnedSeals && snapshot.pinnedSeals.length > 0
        ? { pinnedSeals: snapshot.pinnedSeals }
        : {}),
      ...(snapshot.exportedPlates && snapshot.exportedPlates.length > 0
        ? { exportedPlates: snapshot.exportedPlates }
        : {}),
      ...(snapshot.customCompleted && Object.keys(snapshot.customCompleted).length > 0
        ? { customCompleted: snapshot.customCompleted }
        : {}),
    },
    null,
    2,
  );
}

export function parseProgressBackup(
  jsonText: string,
): { ok: true; data: CurriculumProgressSnapshot } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: '文件内容不是有效的 JSON 对象。' };
    }
    const obj = parsed as Record<string, unknown>;
    if (obj.version !== 1 || !obj.courses || typeof obj.courses !== 'object' || Array.isArray(obj.courses)) {
      return { ok: false, error: '不是有效的 AGISTutor 学习进度备份文件。' };
    }
    return { ok: true, data: normalizeProgress(obj) };
  } catch {
    return { ok: false, error: 'JSON 解析失败，请检查文件是否损坏。' };
  }
}

export function readCaseStatusMap(): CaseStatusMap {
  if (!getSafeStorage()) return {};
  const map: CaseStatusMap = {};
  for (const item of CASES) {
    map[item.id] = casePhase(readCaseProgress(item), item);
  }
  return map;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function getSafeStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

// Keep the most recent unsaved session scoped to the storage that failed.
const pending = new WeakMap<StorageLike, CurriculumProgressSnapshot>();
let memoryOnly = createEmptyProgress();

function save(next: CurriculumProgressSnapshot, storage: StorageLike | null) {
  if (!storage) {
    memoryOnly = next;
  } else {
    try {
      storage.setItem(CURRICULUM_PROGRESS_KEY, JSON.stringify(next));
      pending.delete(storage);
    } catch {
      pending.set(storage, next);
    }
  }
  emitChange(next);
}

export function readCurriculumProgress(storage: StorageLike | null = getSafeStorage()): CurriculumProgressSnapshot {
  if (!storage) return memoryOnly;
  const unsaved = pending.get(storage);
  if (unsaved) return unsaved;
  try {
    const raw = storage.getItem(CURRICULUM_PROGRESS_KEY) ?? storage.getItem(LEGACY_KEY);
    if (!raw) return createEmptyProgress();
    return normalizeProgress(JSON.parse(raw));
  } catch {
    return createEmptyProgress();
  }
}

let cachedSnapshot: CurriculumProgressSnapshot | null = null;
const listeners = new Set<() => void>();
let unlockHandler: ((badge: AchievementDef) => void) | null = null;

export function setAchievementUnlockHandler(handler: ((badge: AchievementDef) => void) | null) {
  unlockHandler = handler;
}

function emitChange(next: CurriculumProgressSnapshot) {
  cachedSnapshot = next;
  for (const listener of listeners) listener();
}

export function getCurriculumProgressSnapshot(): CurriculumProgressSnapshot {
  if (!cachedSnapshot) {
    cachedSnapshot = readCurriculumProgress();
  }
  return cachedSnapshot;
}

function publishIfChanged(current: CurriculumProgressSnapshot) {
  if (JSON.stringify(cachedSnapshot) !== JSON.stringify(current)) emitChange(current);
}

function onStorage(event: StorageEvent) {
  if (event.key === CURRICULUM_PROGRESS_KEY || event.key === null) {
    publishIfChanged(readCurriculumProgress());
  }
}

export function subscribeCurriculumProgress(listener: () => void): () => void {
  if (!listeners.size && typeof window !== 'undefined') window.addEventListener('storage', onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size && typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
  };
}

function persistAndNotify(
  next: CurriculumProgressSnapshot,
  storage: StorageLike | null = getSafeStorage(),
  caseStatus: CaseStatusMap = readCaseStatusMap(),
  fireToasts = true,
): { unlocked: AchievementId[]; snapshot: CurriculumProgressSnapshot } {
  const currentlyUnlocked = evaluateAchievements(next, caseStatus);
  const notifiedSet = new Set(next.notifiedAchievements);
  const newlyUnlocked = currentlyUnlocked.filter((id) => !notifiedSet.has(id));

  const now = Date.now();
  const nextUnlockedAt: Record<string, number> = { ...(next.unlockedAt ?? {}) };
  let unlockedAtChanged = false;
  for (const id of currentlyUnlocked) {
    if (nextUnlockedAt[id] == null) {
      nextUnlockedAt[id] = now;
      unlockedAtChanged = true;
    }
  }

  const finalSnapshot: CurriculumProgressSnapshot =
    newlyUnlocked.length > 0 || unlockedAtChanged
      ? {
          ...next,
          notifiedAchievements: Array.from(new Set([...next.notifiedAchievements, ...newlyUnlocked])),
          ...(Object.keys(nextUnlockedAt).length > 0 ? { unlockedAt: nextUnlockedAt } : {}),
        }
      : next;

  save(finalSnapshot, storage);

  if (fireToasts && unlockHandler && newlyUnlocked.length > 0) {
    // Emit ceremony-tier achievements first so major milestones/secrets take center stage.
    const defs = newlyUnlocked
      .map((id) => achievementById(id))
      .filter((d): d is AchievementDef => Boolean(d))
      .sort((a, b) => (a.celebration === b.celebration ? 0 : a.celebration === 'ceremony' ? -1 : 1));
    for (const def of defs) {
      unlockHandler(def);
    }
  }

  return { unlocked: newlyUnlocked, snapshot: finalSnapshot };
}

export function recordCourseStep(
  courseId: string,
  stepIndex: number,
  totalSteps: number,
  storage: StorageLike | null = getSafeStorage(),
  caseStatus: CaseStatusMap = readCaseStatusMap(),
): { unlocked: AchievementId[]; snapshot: CurriculumProgressSnapshot } {
  if (
    !VALID_COURSE_IDS.has(courseId) ||
    !Number.isInteger(totalSteps) ||
    !Number.isInteger(stepIndex) ||
    (courseId === 'earth' && totalSteps !== EARTH_STEPS) ||
    totalSteps <= 0 ||
    stepIndex < 0 ||
    stepIndex >= totalSteps
  ) {
    return { unlocked: [], snapshot: getCurriculumProgressSnapshot() };
  }
  const current = readCurriculumProgress(storage);
  // A chapter number from the former projection syllabus has a different meaning.
  const saved = current.courses[courseId];
  const prev = courseId === 'earth' && saved?.totalSteps !== totalSteps ? undefined : saved;
  const visitedSet = new Set(prev?.visitedSteps ?? []);
  const alreadyVisited = visitedSet.has(stepIndex);
  visitedSet.add(stepIndex);

  const isLastStep = stepIndex === totalSteps - 1 && courseId !== 'earth';
  const reachedAll = visitedSet.size >= totalSteps;
  const completedAt = prev?.completedAt ?? (isLastStep || reachedAll ? Date.now() : undefined);

  // Skip redundant writes if nothing meaningfully changed
  if (alreadyVisited && prev?.totalSteps === totalSteps && prev?.completedAt === completedAt) {
    publishIfChanged(current);
    return { unlocked: [], snapshot: current };
  }

  const next: CurriculumProgressSnapshot = {
    ...current,
    courses: {
      ...current.courses,
      [courseId]: {
        visitedSteps: Array.from(visitedSet).sort((a, b) => a - b),
        totalSteps,
        ...(completedAt !== undefined ? { completedAt } : {}),
        ...(prev?.interactions && prev.interactions.length > 0 ? { interactions: prev.interactions } : {}),
      },
    },
    updatedAt: Date.now(),
  };

  return persistAndNotify(next, storage, caseStatus, true);
}

export function recordCourseInteraction(
  courseId: string,
  interactionTag: string,
  storage: StorageLike | null = getSafeStorage(),
  caseStatus: CaseStatusMap = readCaseStatusMap(),
): { unlocked: AchievementId[]; snapshot: CurriculumProgressSnapshot } {
  if (!VALID_COURSE_IDS.has(courseId) || !interactionTag) {
    return { unlocked: [], snapshot: getCurriculumProgressSnapshot() };
  }
  const current = readCurriculumProgress(storage);
  const prev = current.courses[courseId];
  const prevInteractions = prev?.interactions ?? [];
  if (prevInteractions.includes(interactionTag)) {
    return { unlocked: [], snapshot: current };
  }

  const next: CurriculumProgressSnapshot = {
    ...current,
    courses: {
      ...current.courses,
      [courseId]: {
        visitedSteps: prev?.visitedSteps ?? [],
        totalSteps: prev?.totalSteps ?? 0,
        ...(prev?.completedAt !== undefined ? { completedAt: prev.completedAt } : {}),
        interactions: [...prevInteractions, interactionTag],
      },
    },
    updatedAt: Date.now(),
  };

  return persistAndNotify(next, storage, caseStatus, true);
}

export function recordPlateExport(
  sceneId: string,
  storage: StorageLike | null = getSafeStorage(),
  caseStatus: CaseStatusMap = readCaseStatusMap(),
): { unlocked: AchievementId[]; snapshot: CurriculumProgressSnapshot } {
  if (!sceneId) return { unlocked: [], snapshot: getCurriculumProgressSnapshot() };
  const current = readCurriculumProgress(storage);
  const prev = current.exportedPlates ?? [];
  const nextPlates = prev.includes(sceneId) ? prev : [...prev, sceneId];
  if (nextPlates === prev) return { unlocked: [], snapshot: current };
  return persistAndNotify(
    { ...current, exportedPlates: nextPlates, updatedAt: Date.now() },
    storage,
    caseStatus,
    true,
  );
}

export function recordCustomCourseCompletion(
  courseId: string,
  title: string,
  badge?: CustomCourseBadge,
  storage: StorageLike | null = getSafeStorage(),
  caseStatus: CaseStatusMap = readCaseStatusMap(),
): { unlocked: AchievementId[]; snapshot: CurriculumProgressSnapshot } {
  if (!courseId) return { unlocked: [], snapshot: getCurriculumProgressSnapshot() };
  const current = readCurriculumProgress(storage);
  const prevMap = current.customCompleted ?? {};
  const existing = prevMap[courseId];
  const nextEntry: CustomCourseCompletion = {
    title: title.trim() || courseId,
    completedAt: existing?.completedAt ?? Date.now(),
    ...(badge ?? existing?.badge ? { badge: badge ?? existing?.badge } : {}),
  };
  const next: CurriculumProgressSnapshot = {
    ...current,
    customCompleted: {
      ...prevMap,
      [courseId]: nextEntry,
    },
    updatedAt: Date.now(),
  };
  return persistAndNotify(next, storage, caseStatus, true);
}

export function setPinnedSeals(
  sealIds: string[],
  storage: StorageLike | null = getSafeStorage(),
): CurriculumProgressSnapshot {
  const current = readCurriculumProgress(storage);
  const cleaned = Array.from(new Set(sealIds.filter((id) => typeof id === 'string' && id.length > 0))).slice(0, 8);
  const next: CurriculumProgressSnapshot = {
    ...current,
    pinnedSeals: cleaned.length > 0 ? cleaned : undefined,
    updatedAt: Date.now(),
  };
  save(next, storage);
  return next;
}

/** Developer-only full vault readout (includes secret achievements & live sub-progress). */
export function inspectAchievementVault(
  snapshot: CurriculumProgressSnapshot = getCurriculumProgressSnapshot(),
  caseStatus: CaseStatusMap = readCaseStatusMap(),
) {
  const details = evaluateAchievementDetails(snapshot, caseStatus);
  const unlockedCount = details.filter((d) => d.unlocked).length;
  return {
    summary: `${unlockedCount}/${details.length} unlocked · ${Object.keys(snapshot.customCompleted ?? {}).length} custom courses · ${(snapshot.exportedPlates ?? []).length} plates exported`,
    items: details.map((d) => ({
      code: d.def.stampCode,
      id: d.def.id,
      title: d.def.title,
      category: d.def.category,
      visibility: d.def.visibility,
      unlocked: d.unlocked,
      progress: d.progress ? `${d.progress.current}/${d.progress.target}` : '-',
      unlockedAt: d.unlockedAt ? new Date(d.unlockedAt).toISOString() : null,
      clue: d.def.clue,
    })),
    guestBadges: Object.entries(snapshot.customCompleted ?? {}).map(([id, rec]) => ({
      courseId: id,
      title: rec.title,
      badge: rec.badge ?? null,
      completedAt: new Date(rec.completedAt).toISOString(),
    })),
  };
}

export function notifyCaseProgressChanged(
  storage: StorageLike | null = getSafeStorage(),
  caseStatus: CaseStatusMap = readCaseStatusMap(),
) {
  const current = readCurriculumProgress(storage);
  return persistAndNotify({ ...current, updatedAt: Date.now() }, storage, caseStatus, true);
}

export function importCurriculumProgress(
  jsonText: string,
  storage: StorageLike | null = getSafeStorage(),
): { ok: true; snapshot: CurriculumProgressSnapshot } | { ok: false; error: string } {
  const parsed = parseProgressBackup(jsonText);
  if (!parsed.ok) return parsed;
  const imported: CurriculumProgressSnapshot = {
    ...parsed.data,
    updatedAt: Date.now(),
  };
  // Do not spam unlock toasts for previously unlocked imported progress; sync notifiedAchievements silently.
  const evaluated = evaluateAchievements(imported, readCaseStatusMap());
  const synced: CurriculumProgressSnapshot = {
    ...imported,
    notifiedAchievements: Array.from(new Set([...imported.notifiedAchievements, ...evaluated])),
  };
  const { snapshot } = persistAndNotify(synced, storage, readCaseStatusMap(), false);
  return { ok: true, snapshot };
}

export function resetCurriculumProgress(
  storage: StorageLike | null = getSafeStorage(),
): CurriculumProgressSnapshot {
  // An explicit empty snapshot prevents re-importing legacy progress on reload.
  const empty = createEmptyProgress();
  save(empty, storage);
  return empty;
}

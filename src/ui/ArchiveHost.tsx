import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { ACHIEVEMENTS, countMasteredCourses, evaluateAchievements } from '../achievements';
import { pickText, useLocale } from '../i18n';
import {
  getCurriculumProgressSnapshot,
  readCaseStatusMap,
  subscribeCurriculumProgress,
} from '../progress-store';
import { BrandMark } from './BrandMark';

const LazyArchiveDrawer = lazy(() =>
  import('./ArchiveDrawer').then((mod) => ({ default: mod.ArchiveDrawer })),
);

const listeners = new Set<() => void>();

export function openArchiveDrawer() {
  for (const listener of listeners) listener();
}

export function ArchiveTriggerButton({ compact = false }: { compact?: boolean }) {
  const [locale] = useLocale();
  const snapshot = useSyncExternalStore(
    subscribeCurriculumProgress,
    getCurriculumProgressSnapshot,
  );
  const caseStatus = readCaseStatusMap();
  const unlockedCount = evaluateAchievements(snapshot, caseStatus).length;

  return (
    <button
      type="button"
      className="button compact archive-trigger-btn"
      aria-label={pickText(locale, '打开学习档案', 'Open learning archive')}
      onClick={openArchiveDrawer}
    >
      <BrandMark size={15} />
      {!compact && <span>{pickText(locale, '学习档案', 'Archive')}</span>}
      <span className="archive-trigger-count">
        {unlockedCount}/{ACHIEVEMENTS.length}
      </span>
    </button>
  );
}

export function RouteArchiveSummary() {
  const [locale] = useLocale();
  const snapshot = useSyncExternalStore(
    subscribeCurriculumProgress,
    getCurriculumProgressSnapshot,
  );
  const caseStatus = readCaseStatusMap();
  const counts = countMasteredCourses(snapshot, caseStatus);
  const unlockedCount = evaluateAchievements(snapshot, caseStatus).length;

  return (
    <div className="route-archive-summary">
      <div
        className="route-progress-pill"
        aria-label={
          locale === 'en'
            ? `Mastered ${counts.mastered} of ${counts.interactiveTotal} interactive backbone courses`
            : `已掌握 ${counts.mastered} / ${counts.interactiveTotal} 门互动主干课程`
        }
      >
        <span>{pickText(locale, '已掌握', 'Mastered')}</span>
        <strong>
          {counts.mastered}/{counts.interactiveTotal}
        </strong>
        <span className="route-progress-track" aria-hidden="true">
          <i
            className="route-progress-fill"
            style={{ transform: `scaleX(${counts.mastered / Math.max(1, counts.interactiveTotal)})` }}
          />
        </span>
      </div>
      <button
        type="button"
        className="button compact archive-trigger-btn"
        onClick={openArchiveDrawer}
      >
        <BrandMark size={15} />
        <span>{pickText(locale, '学习档案', 'Archive')}</span>
        <span className="archive-trigger-count">
          {unlockedCount}/{ACHIEVEMENTS.length}
        </span>
      </button>
    </div>
  );
}

export function ArchiveHost() {
  const [everOpened, setEverOpened] = useState(false);
  const [open, setOpen] = useState(false);
  const snapshot = useSyncExternalStore(
    subscribeCurriculumProgress,
    getCurriculumProgressSnapshot,
  );
  const caseStatus = readCaseStatusMap();

  useEffect(() => {
    const handleOpen = () => {
      setEverOpened(true);
      setOpen(true);
    };
    listeners.add(handleOpen);
    return () => {
      listeners.delete(handleOpen);
    };
  }, []);

  if (!everOpened) return null;

  return (
    <Suspense fallback={null}>
      <LazyArchiveDrawer
        snapshot={snapshot}
        caseStatus={caseStatus}
        open={open}
        onOpenChange={setOpen}
        hideTrigger
      />
    </Suspense>
  );
}

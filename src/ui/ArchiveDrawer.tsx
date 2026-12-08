import { Dialog } from '@base-ui/react/dialog';
import { motion, useReducedMotion } from 'motion/react';
import { lazy, Suspense, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  ACHIEVEMENTS,
  computeRadarAxes,
  countMasteredCourses,
  evaluateAchievementDetails,
  type AchievementCategory,
  type CaseStatusMap,
  type CurriculumProgressSnapshot,
  type RadarAxis,
} from '../achievements';
import {
  buildAllDisplaySeals,
  deriveLearnerTitle,
  nextLearnerRank,
  selectArchiveSeals,
} from '../archive-atlas';
import { pickText, useLocale, type Locale } from '../i18n';
import { localizedAchievement, localizedRadarLabel } from '../i18n-curriculum';
import {
  importCurriculumProgress,
  resetCurriculumProgress,
  serializeProgressBackup,
} from '../progress-store';
import { BrandMark } from './BrandMark';
import { CartographicSealSvg } from './CartographicSealSvg';
import { TactileTabs } from './TactileTabs';
import '../styles/archive.css';

const ArchivePosterModal = lazy(() =>
  import('./ArchivePosterModal').then((mod) => ({ default: mod.ArchivePosterModal })),
);

type BadgeFilter = 'all' | AchievementCategory;

function formatUnlockDate(ts: number | undefined): string {
  if (!ts) return '';
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

function CapabilityRadar({ axes, locale }: { axes: RadarAxis[]; locale: Locale }) {
  const cx = 92;
  const cy = 84;
  const radius = 52;
  const rings = [0.33, 0.66, 1];
  const angles = axes.map((_, i) => -Math.PI / 2 + (i * Math.PI * 2) / axes.length);

  const pointAt = (angle: number, r: number) => ({
    x: cx + Math.cos(angle) * r,
    y: cy + Math.sin(angle) * r,
  });

  const dataPoints = axes
    .map((axis, i) => {
      const p = pointAt(angles[i], Math.max(0.08, axis.score) * radius);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="archive-radar-card">
      <svg
        className="archive-radar-svg"
        viewBox="-48 0 280 168"
        role="img"
        aria-label={pickText(locale, 'GIS 四维能力雷达图', '4-axis GIS capability radar')}
      >
        {rings.map((ratio) => {
          const pts = angles
            .map((a) => {
              const p = pointAt(a, radius * ratio);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return <polygon key={ratio} className="archive-radar-grid" points={pts} />;
        })}
        {angles.map((a, idx) => {
          const outer = pointAt(a, radius);
          return (
            <line
              key={axes[idx].id}
              className="archive-radar-axis"
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
            />
          );
        })}
        <polygon className="archive-radar-area" points={dataPoints} />
        {axes.map((axis, i) => {
          const p = pointAt(angles[i], Math.max(0.08, axis.score) * radius);
          return <circle key={axis.id} className="archive-radar-dot" cx={p.x} cy={p.y} r="3.2" />;
        })}
        {axes.map((axis, i) => {
          const lp = pointAt(angles[i], radius + 16);
          const anchor = Math.abs(lp.x - cx) < 6 ? 'middle' : lp.x > cx ? 'start' : 'end';
          const dy = lp.y < cy - 20 ? -2 : lp.y > cy + 20 ? 10 : 4;
          return (
            <text
              key={axis.id}
              className="archive-radar-label"
              x={lp.x}
              y={lp.y + dy}
              textAnchor={anchor}
            >
              {localizedRadarLabel(axis.id, axis.label, locale)}
            </text>
          );
        })}
      </svg>
      <ul className="archive-radar-stats" aria-label={pickText(locale, '各领域掌握度', 'Domain mastery')}>
        {axes.map((axis) => (
          <li key={axis.id}>
            <div className="archive-radar-stat-head">
              <span>{localizedRadarLabel(axis.id, axis.label, locale)}</span>
              <code>
                {axis.mastered}/{axis.total}
              </code>
            </div>
            <div className="archive-radar-bar" aria-hidden="true">
              <i style={{ transform: `scaleX(${axis.score})` }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ArchiveDrawer({
  snapshot,
  caseStatus,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  hideTrigger = false,
}: {
  snapshot: CurriculumProgressSnapshot;
  caseStatus: CaseStatusMap;
  open?: boolean;
  onOpenChange?: (next: boolean) => void;
  hideTrigger?: boolean;
}) {
  const [locale] = useLocale();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = controlledOnOpenChange ?? setInternalOpen;
  const [posterOpen, setPosterOpen] = useState(false);
  const [filter, setFilter] = useState<BadgeFilter>('all');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const reduced = useReducedMotion();

  const evaluated = evaluateAchievementDetails(snapshot, caseStatus);
  const unlockedItems = evaluated.filter((item) => item.unlocked);
  const unlockedSet = new Set(unlockedItems.map((item) => item.def.id));
  const secretUnlockedCount = unlockedItems.filter((item) => item.def.visibility === 'secret').length;
  const secretTotalCount = evaluated.filter((item) => item.def.visibility === 'secret').length;
  const axes = computeRadarAxes(snapshot, caseStatus);
  const counts = countMasteredCourses(snapshot, caseStatus);
  const rankInfo = nextLearnerRank(counts.mastered, counts.interactiveTotal);

  const strongestDomain = [...axes].sort((a, b) => b.score - a.score)[0]?.id ?? 'geodesy';
  const eligibleSeals = buildAllDisplaySeals(unlockedSet, snapshot.customCompleted, locale);
  const selectedSeals = selectArchiveSeals(unlockedSet, snapshot.pinnedSeals, snapshot.customCompleted, locale);

  const posterBaseData = {
    title: deriveLearnerTitle(counts.mastered, counts.interactiveTotal, locale),
    completionPct: Math.round((counts.mastered / Math.max(1, counts.interactiveTotal)) * 100),
    coursesDone: counts.mastered,
    coursesTotal: counts.interactiveTotal,
    stampsDone: unlockedItems.length,
    stampsTotal: ACHIEVEMENTS.length,
    dimensions: axes.map((axis) => ({
      id: axis.id,
      label: localizedRadarLabel(axis.id, axis.label, locale),
      done: axis.mastered,
      total: axis.total,
    })),
    stamps: selectedSeals,
  };

  const visibleEvaluated =
    filter === 'all'
      ? evaluated
      : filter === 'secret'
        ? evaluated.filter((item) => item.def.visibility === 'secret')
        : evaluated.filter((item) => item.def.category === filter);

  const guestBadges = Object.entries(snapshot.customCompleted ?? {}).filter(([, rec]) => Boolean(rec.badge));

  function handleExportJson() {
    const json = serializeProgressBackup(snapshot);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `agistutor-progress-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success(pickText(locale, '已导出本地学习进度 JSON', 'Exported local progress JSON'));
  }

  async function handleImportJson(file: File) {
    try {
      const text = await file.text();
      const result = importCurriculumProgress(text);
      if (result.ok) {
        toast.success(pickText(locale, '已导入学习进度并同步路线图', 'Imported progress and synced skill tree'));
      } else {
        toast.error(pickText(locale, result.error, 'Invalid AGISTutor progress backup file.'));
      }
    } catch {
      toast.error(pickText(locale, '读取进度文件失败', 'Failed to read progress file'));
    }
  }

  function handleReset() {
    resetCurriculumProgress();
    setConfirmReset(false);
    toast(pickText(locale, '已清空本机课程路线进度', 'Cleared local curriculum progress'));
  }

  return (
    <div className={hideTrigger ? undefined : 'route-archive-summary'}>
      {!hideTrigger && (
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
      )}

      <Dialog.Root
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setConfirmReset(false);
        }}
      >
        {!hideTrigger && (
          <Dialog.Trigger
            render={
              <button type="button" className="button compact archive-trigger-btn">
                <BrandMark size={15} />
                <span>{pickText(locale, '学习档案', 'Archive')}</span>
                <span className="archive-trigger-count">
                  {unlockedItems.length}/{ACHIEVEMENTS.length}
                </span>
              </button>
            }
          />
        )}

        <Dialog.Portal>
          <Dialog.Backdrop className="archive-backdrop" />
          <Dialog.Popup
            render={
              <motion.aside
                className="archive-drawer"
                initial={reduced ? { opacity: 1 } : { x: 40, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={
                  reduced
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 420, damping: 36, mass: 0.9 }
                }
              />
            }
          >
            <header className="archive-header">
              <div>
                <Dialog.Title className="archive-title">
                  {pickText(locale, '学习档案', 'Learning Archive')}
                </Dialog.Title>
                <Dialog.Description className="archive-subtitle">
                  {locale === 'en'
                    ? `${counts.mastered}/${counts.interactiveTotal} interactive courses · ${unlockedItems.length}/${ACHIEVEMENTS.length} seals (${secretUnlockedCount}/${secretTotalCount} secret)`
                    : `已掌握 ${counts.mastered}/${counts.interactiveTotal} 门主干课 · 已点亮 ${unlockedItems.length}/${ACHIEVEMENTS.length} 枚印章（含隐藏 ${secretUnlockedCount}/${secretTotalCount}）`}
                </Dialog.Description>
              </div>
              <Dialog.Close
                render={
                  <button
                    type="button"
                    className="button compact archive-close-btn"
                    aria-label={pickText(locale, '关闭学习档案', 'Close learning archive')}
                  >
                    ×
                  </button>
                }
              />
            </header>

            <div className="archive-body">
              <section className="archive-rank-strip" aria-label={pickText(locale, '当前头衔', 'Current rank')}>
                <div className="archive-rank-current">
                  <span className="archive-rank-diamond" aria-hidden="true" />
                  <strong>{pickText(locale, rankInfo.current.title, rankInfo.current.enTitle)}</strong>
                </div>
                <span className="archive-rank-next">
                  {rankInfo.next
                    ? pickText(
                        locale,
                        `再掌握 ${rankInfo.remaining} 门主干课晋升「${rankInfo.next.title}」`,
                        `Master ${rankInfo.remaining} more course(s) for ${rankInfo.next.enTitle}`,
                      )
                    : pickText(locale, '已达成最高典藏头衔', 'Highest archival rank achieved')}
                </span>
              </section>

              <section aria-label={pickText(locale, '四维能力雷达', 'Capability radar')}>
                <CapabilityRadar axes={axes} locale={locale} />
              </section>

              <section aria-label={pickText(locale, '检定印章陈列柜', 'Verification seal cabinet')}>
                <div className="archive-section-head">
                  <h3>{pickText(locale, '检定印章', 'Verification Seals')}</h3>
                  <TactileTabs
                    value={filter}
                    onValueChange={setFilter}
                    layoutId="archive-badge-filter"
                    ariaLabel={pickText(locale, '按类别筛选印章', 'Filter seals by category')}
                    items={[
                      { value: 'all', label: pickText(locale, `全部 ${ACHIEVEMENTS.length}`, `All ${ACHIEVEMENTS.length}`) },
                      { value: 'milestone', label: pickText(locale, '里程碑', 'Milestones') },
                      { value: 'experiment', label: pickText(locale, '实验', 'Labs') },
                      { value: 'explore', label: pickText(locale, '扩展', 'Custom') },
                      { value: 'secret', label: pickText(locale, '隐藏', 'Secret') },
                    ]}
                  />
                </div>
                <div className="archive-badge-grid">
                  {visibleEvaluated.map(({ def, unlocked, unlockedAt, progress }) => {
                    const isMaskedSecret = def.visibility === 'secret' && !unlocked;
                    const copy = localizedAchievement(def, locale);
                    const dateStr = formatUnlockDate(unlockedAt);

                    return (
                      <article
                        key={def.id}
                        className={`archive-badge-card${unlocked ? ' is-unlocked' : ''}${isMaskedSecret ? ' is-secret-locked' : ''}`}
                      >
                        <div className="archive-badge-seal-wrap">
                          <CartographicSealSvg
                            icon={def.icon}
                            code={def.stampCode}
                            unlocked={unlocked}
                            maskedSecret={isMaskedSecret}
                            size={56}
                          />
                        </div>
                        <div className="archive-badge-content">
                          <div className="archive-badge-top">
                            <span className="archive-stamp-code">
                              {isMaskedSecret ? '???' : def.stampCode}
                            </span>
                            {unlocked && dateStr ? (
                              <span className="archive-stamp-date">{dateStr}</span>
                            ) : def.visibility === 'secret' ? (
                              <span className="archive-secret-tag">
                                {unlocked
                                  ? pickText(locale, '已解密', 'Decoded')
                                  : pickText(locale, '隐藏', 'Secret')}
                              </span>
                            ) : null}
                          </div>

                          <strong>
                            {isMaskedSecret
                              ? pickText(locale, '未解密隐藏印章', 'Encrypted Secret Seal')
                              : copy.title}
                          </strong>
                          <p>
                            {isMaskedSecret
                              ? pickText(
                                  locale,
                                  '在交互舞台、自定义课程或图谱探索中触发特定条件后自动解密。',
                                  'Explore interactive stages, custom courses, or atlas plates to decode.',
                                )
                              : unlocked
                                ? copy.description
                                : copy.clue}
                          </p>

                          {!unlocked && !isMaskedSecret && progress && progress.target > 1 ? (
                            <div className="archive-badge-progress">
                              <div className="archive-badge-progress-track">
                                <i
                                  style={{
                                    transform: `scaleX(${Math.min(1, progress.current / progress.target)})`,
                                  }}
                                />
                              </div>
                              <span>
                                {progress.current}/{progress.target}
                              </span>
                            </div>
                          ) : null}

                          {!unlocked && !isMaskedSecret && def.targetHref ? (
                            <a
                              className="archive-badge-go"
                              href={def.targetHref}
                              onClick={() => setOpen(false)}
                            >
                              {pickText(locale, '前往挑战 →', 'Go to stage →')}
                            </a>
                          ) : null}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>

              {guestBadges.length > 0 ? (
                <section aria-label={pickText(locale, '自定义课程客座印章', 'Custom course guest seals')}>
                  <div className="archive-section-head">
                    <h3>{pickText(locale, '客座课程印章', 'Guest Course Seals')}</h3>
                  </div>
                  <div className="archive-badge-grid">
                    {guestBadges.map(([courseId, rec], idx) => (
                      <article key={courseId} className="archive-badge-card is-unlocked">
                        <div className="archive-badge-seal-wrap">
                          <CartographicSealSvg
                            icon={rec.badge?.icon ?? 'waypoint'}
                            code={rec.badge?.code ?? `C-0${idx + 1}`}
                            unlocked
                            size={56}
                          />
                        </div>
                        <div className="archive-badge-content">
                          <div className="archive-badge-top">
                            <span className="archive-stamp-code">{rec.badge?.code ?? `C-0${idx + 1}`}</span>
                            <span className="archive-stamp-date">{formatUnlockDate(rec.completedAt)}</span>
                          </div>
                          <strong>{rec.badge?.title ?? rec.title}</strong>
                          <p>{rec.badge?.summary ?? rec.title}</p>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ) : null}
            </div>

            <footer className="archive-footer">
              <div className="archive-footer-actions">
                <button
                  type="button"
                  className="button primary compact"
                  onClick={() => setPosterOpen(true)}
                >
                  {pickText(locale, '导出档案图谱', 'Export Archive Plate')}
                </button>
                <button type="button" className="button compact" onClick={handleExportJson}>
                  {pickText(locale, '导出进度 JSON', 'Export Progress JSON')}
                </button>
                <button
                  type="button"
                  className="button compact"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {pickText(locale, '导入进度', 'Import Progress')}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    if (file) void handleImportJson(file);
                    event.currentTarget.value = '';
                  }}
                />
              </div>

              {confirmReset ? (
                <div className="archive-reset-confirm">
                  <button
                    type="button"
                    className="button compact danger-outline"
                    onClick={handleReset}
                  >
                    {pickText(locale, '确认清空', 'Confirm Reset')}
                  </button>
                  <button
                    type="button"
                    className="button compact"
                    onClick={() => setConfirmReset(false)}
                  >
                    {pickText(locale, '取消', 'Cancel')}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="button compact"
                  onClick={() => setConfirmReset(true)}
                >
                  {pickText(locale, '重置进度', 'Reset Progress')}
                </button>
              )}
            </footer>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      {posterOpen && (
        <Suspense fallback={null}>
          <ArchivePosterModal
            open={posterOpen}
            onOpenChange={setPosterOpen}
            baseData={posterBaseData}
            eligibleSeals={eligibleSeals}
            pinnedSeals={snapshot.pinnedSeals ?? []}
            exportedPlates={snapshot.exportedPlates ?? []}
            recommendedDomain={strongestDomain}
            locale={locale}
          />
        </Suspense>
      )}
    </div>
  );
}

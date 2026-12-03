import { Dialog } from '@base-ui/react/dialog';
import { motion, useReducedMotion } from 'motion/react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  ACHIEVEMENTS,
  computeRadarAxes,
  countMasteredCourses,
  evaluateAchievements,
  type AchievementCategory,
  type CaseStatusMap,
  type CurriculumProgressSnapshot,
  type RadarAxis,
} from '../achievements';
import { pickText, useLocale, type Locale } from '../i18n';
import { localizedAchievement, localizedRadarLabel } from '../i18n-curriculum';
import {
  importCurriculumProgress,
  resetCurriculumProgress,
  serializeProgressBackup,
} from '../progress-store';
import { BrandMark } from './BrandMark';
import { TactileTabs } from './TactileTabs';
import '../styles/archive.css';

type BadgeFilter = 'all' | AchievementCategory;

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
        viewBox="0 0 184 168"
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
}: {
  snapshot: CurriculumProgressSnapshot;
  caseStatus: CaseStatusMap;
}) {
  const [locale] = useLocale();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<BadgeFilter>('all');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const reduced = useReducedMotion();

  const unlockedList = evaluateAchievements(snapshot, caseStatus);
  const unlockedSet = new Set(unlockedList);
  const axes = computeRadarAxes(snapshot, caseStatus);
  const counts = countMasteredCourses(snapshot, caseStatus);

  const visibleBadges =
    filter === 'all' ? ACHIEVEMENTS : ACHIEVEMENTS.filter((item) => item.category === filter);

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
            style={{ transform: `scaleX(${counts.mastered / counts.interactiveTotal})` }}
          />
        </span>
      </div>

      <Dialog.Root
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setConfirmReset(false);
        }}
      >
        <Dialog.Trigger
          render={
            <button type="button" className="button compact archive-trigger-btn">
              <BrandMark size={15} />
              <span>{pickText(locale, '学习档案', 'Archive')}</span>
              <span className="archive-trigger-count">
                {unlockedList.length}/{ACHIEVEMENTS.length}
              </span>
            </button>
          }
        />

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
                    ? `${counts.mastered} / ${counts.interactiveTotal} interactive courses mastered · ${unlockedList.length} / ${ACHIEVEMENTS.length} stamps`
                    : `已掌握 ${counts.mastered} / ${counts.interactiveTotal} 门主干互动课 · 已点亮 ${unlockedList.length} / ${ACHIEVEMENTS.length} 枚印章`}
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
              <section aria-label={pickText(locale, '能力雷达', 'Capability radar')}>
                <CapabilityRadar axes={axes} locale={locale} />
              </section>

              <section aria-label={pickText(locale, '成就印章列表', 'Achievement stamps')}>
                <div className="archive-section-head">
                  <h3>{pickText(locale, '成就印章', 'Achievement Stamps')}</h3>
                  <TactileTabs
                    value={filter}
                    onValueChange={setFilter}
                    layoutId="archive-badge-filter"
                    ariaLabel={pickText(locale, '按类别筛选印章', 'Filter stamps by category')}
                    items={[
                      { value: 'all', label: pickText(locale, `全部 ${ACHIEVEMENTS.length}`, `All ${ACHIEVEMENTS.length}`) },
                      { value: 'milestone', label: pickText(locale, '里程碑', 'Milestones') },
                      { value: 'experiment', label: pickText(locale, '实验彩蛋', 'Labs') },
                      { value: 'explore', label: pickText(locale, '探索', 'Explore') },
                    ]}
                  />
                </div>
                <div className="archive-badge-grid">
                  {visibleBadges.map((badge) => {
                    const unlocked = unlockedSet.has(badge.id);
                    const copy = localizedAchievement(badge, locale);
                    return (
                      <article
                        key={badge.id}
                        className={`archive-badge-card${unlocked ? ' is-unlocked' : ''}`}
                      >
                        <div className="archive-badge-top">
                          <span className="archive-stamp-code">{badge.stampCode}</span>
                          <span className="archive-stamp-mark" aria-hidden="true">
                            {unlocked ? '✓' : '·'}
                          </span>
                        </div>
                        <strong>{copy.title}</strong>
                        <p>{unlocked ? copy.description : copy.clue}</p>
                      </article>
                    );
                  })}
                </div>
              </section>
            </div>

            <footer className="archive-footer">
              <div className="archive-footer-actions">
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
    </div>
  );
}

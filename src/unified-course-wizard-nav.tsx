import { useEffect, useRef, useState } from 'react';
import type { CourseSnippetKind } from './course-authoring/snippets';
import { MAX_UNIFIED_MODULES } from './unified-course';
import { COVER_KEY, EXTRAS_KEY, PUBLISH_KEY, type WizardPage } from './unified-course-wizard';

export type NavMode = 'expanded' | 'rail' | 'drawer';

const ADD_MODULE_CHOICES: readonly {
  kind: CourseSnippetKind;
  label: string;
  desc: string;
  requiresLayer?: boolean;
}[] = [
  { kind: 'bars', label: '定量柱状对比', desc: '互动对比 · 柱状读数' },
  { kind: 'geo-sketch', label: '空间几何示意', desc: '受控 SVG 点线面图解' },
  { kind: 'formula', label: '公式实验室', desc: '多滑条实时计算与分级' },
  { kind: 'compare-matrix', label: '多维对照矩阵', desc: '方案/概念表格对比' },
  { kind: 'profile-chart', label: '二维剖面曲线', desc: '高程/光谱/气候曲线' },
  { kind: 'timeline', label: '演化步骤轨道', desc: '分步流程与阶段复盘' },
  { kind: 'map-scene', label: 'GeoJSON 实景地图', desc: '需先挂载地图图层', requiresLayer: true },
  { kind: 'gis-lab', label: 'RustGIS SQL 实操', desc: '需先挂载地图图层', requiresLayer: true },
];

export interface WizardSidebarProps {
  mode: NavMode;
  drawerOpen: boolean;
  pages: WizardPage[];
  activeKey: string;
  quizCount: number;
  glossaryCount: number;
  hasLayers: boolean;
  onSelectKey: (key: string) => void;
  onToggleCollapse: () => void;
  onCloseDrawer: () => void;
  onAddModule: (kind: CourseSnippetKind) => void;
  onMoveModule: (from: number, to: number) => void;
  onDeleteModule: (index: number) => void;
}

function moduleKindBadge(kind: 'interactive' | 'map-scene' | 'gis-lab'): string {
  if (kind === 'map-scene') return '图';
  if (kind === 'gis-lab') return '实';
  return '互';
}

export function WizardSidebar({
  mode,
  drawerOpen,
  pages,
  activeKey,
  quizCount,
  glossaryCount,
  hasLayers,
  onSelectKey,
  onToggleCollapse,
  onCloseDrawer,
  onAddModule,
  onMoveModule,
  onDeleteModule,
}: WizardSidebarProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const addMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!addOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) {
        setAddOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAddOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [addOpen]);

  const coverPage = pages.find((p) => p.kind === 'cover');
  const modulePages = pages.filter((p): p is Extract<WizardPage, { kind: 'module' }> => p.kind === 'module');
  const extrasPage = pages.find((p) => p.kind === 'extras');
  const publishPage = pages.find((p) => p.kind === 'publish');

  const isRail = mode === 'rail';
  const isDrawer = mode === 'drawer';

  function pick(key: string) {
    onSelectKey(key);
    if (isDrawer) onCloseDrawer();
  }

  function handleAdd(kind: CourseSnippetKind) {
    setAddOpen(false);
    onAddModule(kind);
    if (isDrawer) onCloseDrawer();
  }

  const navContent = (
    <nav
      className={`ucw-nav${isRail ? ' is-rail' : ''}${isDrawer ? ' is-drawer' : ''}`}
      aria-label="课程建课向导导航"
      data-nav-mode={mode}
    >
      <div className="ucw-nav-head">
        {!isRail && <span className="ucw-nav-title">建课步骤</span>}
        <button
          type="button"
          className="ucw-nav-collapse-btn"
          title={isDrawer ? '关闭导航' : isRail ? '展开步骤边栏' : '收起为迷你轨'}
          aria-label={isDrawer ? '关闭导航' : isRail ? '展开步骤边栏' : '收起为迷你轨'}
          onClick={isDrawer ? onCloseDrawer : onToggleCollapse}
        >
          {isDrawer ? '✕' : isRail ? '»' : '«'}
        </button>
      </div>

      <div className="ucw-nav-scroll">
        {/* Stage 1: Cover & Data */}
        {coverPage && (
          <div className="ucw-nav-group">
            {!isRail && <div className="ucw-nav-group-label">1 · 起步</div>}
            <button
              type="button"
              className={`ucw-nav-item${activeKey === COVER_KEY ? ' is-active' : ''}`}
              aria-current={activeKey === COVER_KEY ? 'page' : undefined}
              title={coverPage.label}
              onClick={() => pick(COVER_KEY)}
            >
              <span className={`ucw-nav-dot${coverPage.filled ? ' is-ok' : ''}`} aria-hidden="true" />
              {isRail ? (
                <span className="ucw-nav-rail-code">封</span>
              ) : (
                <span className="ucw-nav-text">{coverPage.label}</span>
              )}
            </button>
          </div>
        )}

        {/* Stage 2: Chapters */}
        <div className="ucw-nav-group">
          {!isRail && (
            <div className="ucw-nav-group-label">
              <span>2 · 章节内容</span>
              <span className="ucw-nav-count">{modulePages.length}/{MAX_UNIFIED_MODULES}</span>
            </div>
          )}

          <div className="ucw-nav-modules">
            {modulePages.map((mp) => {
              const isActive = activeKey === mp.key;
              const isOver = dragOver === mp.moduleIndex && dragFrom !== mp.moduleIndex;
              return (
                <div
                  key={mp.key}
                  className={`ucw-nav-mod-row${isActive ? ' is-active' : ''}${isOver ? ' is-drag-over' : ''}`}
                  draggable={!isRail && modulePages.length > 1}
                  onDragStart={(e) => {
                    setDragFrom(mp.moduleIndex);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', String(mp.moduleIndex));
                  }}
                  onDragOver={(e) => {
                    if (dragFrom === null) return;
                    e.preventDefault();
                    if (dragOver !== mp.moduleIndex) setDragOver(mp.moduleIndex);
                  }}
                  onDragLeave={() => {
                    if (dragOver === mp.moduleIndex) setDragOver(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const from = dragFrom;
                    setDragFrom(null);
                    setDragOver(null);
                    if (from !== null && from !== mp.moduleIndex) {
                      onMoveModule(from, mp.moduleIndex);
                    }
                  }}
                  onDragEnd={() => {
                    setDragFrom(null);
                    setDragOver(null);
                  }}
                >
                  <button
                    type="button"
                    className={`ucw-nav-item${isActive ? ' is-active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                    title={`${mp.code} · ${mp.label}`}
                    onClick={() => pick(mp.key)}
                  >
                    <span className={`ucw-nav-dot${mp.filled ? ' is-ok' : ''}`} aria-hidden="true" />
                    {isRail ? (
                      <span className="ucw-nav-rail-code">{mp.code}</span>
                    ) : (
                      <>
                        <span className="ucw-nav-code">{mp.code}</span>
                        <span className="ucw-nav-text">{mp.label}</span>
                        <span className={`ucw-nav-kind-dot is-${mp.moduleKind}`} aria-hidden="true">
                          {moduleKindBadge(mp.moduleKind)}
                        </span>
                      </>
                    )}
                  </button>

                  {!isRail && (
                    <div className="ucw-nav-hover-tools">
                      <button
                        type="button"
                        className="ucw-nav-mini-btn"
                        title="上移"
                        aria-label={`上移第 ${mp.moduleIndex + 1} 节`}
                        disabled={mp.moduleIndex === 0}
                        onClick={() => onMoveModule(mp.moduleIndex, mp.moduleIndex - 1)}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="ucw-nav-mini-btn"
                        title="下移"
                        aria-label={`下移第 ${mp.moduleIndex + 1} 节`}
                        disabled={mp.moduleIndex === modulePages.length - 1}
                        onClick={() => onMoveModule(mp.moduleIndex, mp.moduleIndex + 1)}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="ucw-nav-mini-btn is-danger"
                        title="删除本节"
                        aria-label={`删除第 ${mp.moduleIndex + 1} 节`}
                        disabled={modulePages.length <= 1}
                        onClick={() => onDeleteModule(mp.moduleIndex)}
                      >
                        ✕
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="ucw-nav-add-wrap" ref={addMenuRef}>
            <button
              type="button"
              className="ucw-nav-add-btn"
              title="添加新章节"
              aria-haspopup="menu"
              aria-expanded={addOpen}
              disabled={modulePages.length >= MAX_UNIFIED_MODULES}
              onClick={() => setAddOpen((v) => !v)}
            >
              {isRail ? '+' : '+ 加一节 ▾'}
            </button>
            {addOpen && (
              <div className="hig-menu-popover is-left ucw-nav-add-popover" role="menu">
                <div className="hig-menu-section-label">选择新章节类型</div>
                {ADD_MODULE_CHOICES.map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    role="menuitem"
                    onClick={() => handleAdd(item.kind)}
                  >
                    <strong>{item.label}</strong>
                    <span>
                      {item.requiresLayer && !hasLayers ? '需先在第 1 步挂载 GeoJSON 图层' : item.desc}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Stage 3: Quiz & Glossary */}
        {extrasPage && (
          <div className="ucw-nav-group">
            {!isRail && <div className="ucw-nav-group-label">3 · 巩固（可选）</div>}
            <button
              type="button"
              className={`ucw-nav-item${activeKey === EXTRAS_KEY ? ' is-active' : ''}`}
              aria-current={activeKey === EXTRAS_KEY ? 'page' : undefined}
              title={`自测与速查（${quizCount} 题 · ${glossaryCount} 词）`}
              onClick={() => pick(EXTRAS_KEY)}
            >
              <span className={`ucw-nav-dot${extrasPage.filled ? ' is-ok' : ''}`} aria-hidden="true" />
              {isRail ? (
                <span className="ucw-nav-rail-code">测</span>
              ) : (
                <>
                  <span className="ucw-nav-text">自测与速查</span>
                  {(quizCount > 0 || glossaryCount > 0) && (
                    <span className="ucw-nav-meta-chip">{quizCount}/{glossaryCount}</span>
                  )}
                </>
              )}
            </button>
          </div>
        )}

        {/* Stage 4: Preview & Publish */}
        {publishPage && (
          <div className="ucw-nav-group">
            {!isRail && <div className="ucw-nav-group-label">4 · 完成</div>}
            <button
              type="button"
              className={`ucw-nav-item${activeKey === PUBLISH_KEY ? ' is-active' : ''}`}
              aria-current={activeKey === PUBLISH_KEY ? 'page' : undefined}
              title={publishPage.label}
              onClick={() => pick(PUBLISH_KEY)}
            >
              <span className={`ucw-nav-dot${publishPage.filled ? ' is-ok' : ''}`} aria-hidden="true" />
              {isRail ? (
                <span className="ucw-nav-rail-code">发</span>
              ) : (
                <span className="ucw-nav-text">{publishPage.label}</span>
              )}
            </button>
          </div>
        )}
      </div>
    </nav>
  );

  if (isDrawer) {
    if (!drawerOpen) return null;
    return (
      <div
        className="ucw-nav-backdrop"
        role="presentation"
        onClick={(e) => {
          if (e.target === e.currentTarget) onCloseDrawer();
        }}
      >
        {navContent}
      </div>
    );
  }

  return navContent;
}

export interface WizardBarProps {
  index: number;
  total: number;
  label: string;
  filled: boolean;
  isLast: boolean;
  onHome: () => void;
  onPrev: () => void;
  onNext: () => void;
  onFinish: () => void;
}

export function WizardBar({
  index,
  total,
  label,
  filled,
  isLast,
  onHome,
  onPrev,
  onNext,
  onFinish,
}: WizardBarProps) {
  const pct = total > 0 ? Math.round(((index + 1) / total) * 100) : 0;

  return (
    <footer className="ucw-wizard-bar" aria-label="向导进度条">
      <div className="ucw-wizard-track" aria-hidden="true">
        <div className="ucw-wizard-fill" style={{ width: `${pct}%` }} />
      </div>

      <div className="ucw-wizard-left">
        <button type="button" className="ucw-wizard-home-btn" title="返回课程目录" aria-label="返回课程目录" onClick={onHome}>
          ⌂
        </button>
        <span className="ucw-wizard-counter">
          {index + 1} / {total}
        </span>
        <span className={`ucw-nav-dot${filled ? ' is-ok' : ''}`} aria-hidden="true" />
        <span className="ucw-wizard-label">{label}</span>
      </div>

      <div className="ucw-wizard-actions">
        <button type="button" className="button compact" disabled={index === 0} onClick={onPrev}>
          ← 上一步
        </button>
        {!isLast ? (
          <button type="button" className="button primary compact" onClick={onNext}>
            下一步 →
          </button>
        ) : (
          <button type="button" className="button primary compact" onClick={onFinish}>
            ✓ 保存并体验
          </button>
        )}
      </div>
    </footer>
  );
}

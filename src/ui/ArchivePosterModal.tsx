import { Dialog } from '@base-ui/react/dialog';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  ARCHIVE_ATLAS_24,
  ARCHIVE_LAYOUTS,
  ARCHIVE_SKIN_TOKENS,
  DOMAIN_RECOMMENDED_PLATES,
  archivePlateUrl,
  findArchiveScene,
  padTwo,
  type ArchiveFormat,
  type ArchiveScene,
  type ArchiveSealItem,
  type ArchiveSkin,
  type ArchiveSkinTokens,
} from '../archive-atlas';
import type { CapabilityDomain } from '../curriculum';
import {
  exportArchivePosterPng,
  fitNicknameFontSize,
  type ArchivePosterData,
} from '../archive-poster';
import { pickText, type Locale } from '../i18n';
import { recordPlateExport, setPinnedSeals } from '../progress-store';
import { CartographicSealSvg } from './CartographicSealSvg';
import { TactileTabs } from './TactileTabs';

const NICKNAME_STORAGE_KEY = 'agistutor:archive-nickname-v1';
const SCENE_STORAGE_KEY = 'agistutor:archive-scene-v1';

function PosterSeal({ seal, tokens }: { seal: ArchiveSealItem; tokens: ArchiveSkinTokens }) {
  return (
    <div className="poster-seal">
      <CartographicSealSvg
        icon={seal.icon}
        code={seal.code}
        unlocked={seal.unlocked}
        size={78}
        accentColor={tokens.accent}
        innerColor={tokens.ringInner}
        fillColor={tokens.fillUnlocked}
        lockedColor={tokens.ringLocked}
        lockedTextColor={tokens.textLocked}
      />
      <div
        className="poster-seal-name"
        style={{ color: seal.unlocked ? tokens.ink : tokens.textLocked }}
      >
        {seal.name}
      </div>
    </div>
  );
}

function PosterCanvasPreview({
  scene,
  data,
  skin,
  format,
  locale,
}: {
  scene: ArchiveScene;
  data: ArchivePosterData;
  skin: ArchiveSkin;
  format: ArchiveFormat;
  locale: Locale;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.45);
  const [plateLoaded, setPlateLoaded] = useState(false);

  const layout = ARCHIVE_LAYOUTS[format];
  const tokens = ARCHIVE_SKIN_TOKENS[skin];
  const plateSrc = archivePlateUrl(scene, skin, format);
  const isEn = locale === 'en';
  const displayName = data.name.trim() || (isEn ? 'Spatial Explorer' : '空间探索者');
  const isLatinName = /^[\x20-\x7E]+$/.test(displayName);
  const nameFontSize = fitNicknameFontSize(displayName, layout.safeZone.width - 220);

  useEffect(() => {
    setPlateLoaded(false);
  }, [plateSrc]);

  useEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const update = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const sx = rect.width / layout.logicalWidth;
      const sy = rect.height / layout.logicalHeight;
      setScale(Math.min(sx, sy));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [layout.logicalWidth, layout.logicalHeight]);

  const scaledW = Math.round(layout.logicalWidth * scale);
  const scaledH = Math.round(layout.logicalHeight * scale);
  const isMobile = format === 'mobile';

  return (
    <div className="poster-stage-frame" ref={stageRef}>
      <div
        className="poster-stage-viewport"
        style={{
          width: `${scaledW}px`,
          height: `${scaledH}px`,
          background: tokens.bg,
        }}
      >
        <div
          className={`poster-logical-canvas is-${format}`}
          style={
            {
              width: `${layout.logicalWidth}px`,
              height: `${layout.logicalHeight}px`,
              transform: `scale(${scale})`,
              '--p-ink': tokens.ink,
              '--p-ink-soft': tokens.inkSoft,
              '--p-ink-faint': tokens.inkFaint,
              '--p-rule': tokens.rule,
              '--p-accent': tokens.accent,
              '--p-accent-alt': tokens.accentAlt,
            } as React.CSSProperties
          }
        >
          <img
            className={`poster-base-plate${plateLoaded ? ' is-loaded' : ''}`}
            src={plateSrc}
            alt={`${scene.epsg} ${scene.landmarkZh}`}
            onLoad={() => setPlateLoaded(true)}
          />

          <div
            className="poster-safe-zone"
            style={{
              left: `${layout.safeZone.left}px`,
              top: `${layout.safeZone.top}px`,
              width: `${layout.safeZone.width}px`,
              height: `${layout.safeZone.height}px`,
            }}
          >
            <div
              className="poster-identity-block"
              style={{ padding: isMobile ? '20px 0 18px' : '26px 0 24px' }}
            >
              <div className="poster-identity-main">
                <div
                  className="poster-user-name"
                  style={{
                    fontSize: `${nameFontSize}px`,
                    fontFamily: isLatinName
                      ? "'Palatino Linotype', 'Book Antiqua', Georgia, serif"
                      : undefined,
                    letterSpacing: isLatinName ? '0.03em' : undefined,
                  }}
                >
                  {displayName}
                </div>
                <div
                  className="poster-rank-inline"
                  style={{ letterSpacing: isEn ? '0.08em' : undefined }}
                >
                  <span className="poster-rank-diamond" aria-hidden="true" />
                  <span>{data.title}</span>
                </div>
              </div>
            </div>

            <div
              className="poster-metrics-row"
              style={{ padding: isMobile ? '22px 0 20px' : '28px 0 26px' }}
            >
              <div className="poster-hero-stat">
                <div className="poster-hero-num-wrap">
                  <span className="poster-hero-num">{data.completionPct}</span>
                  <span className="poster-hero-pct">%</span>
                </div>
                <div
                  className="poster-hero-label"
                  style={{ letterSpacing: isEn ? '0.12em' : undefined }}
                >
                  {pickText(locale, '图鉴完成度', 'ATLAS COMPLETION')}
                </div>
              </div>
              <div className="poster-sub-stats">
                <div className="poster-sub-stat">
                  <div className="poster-sub-val">
                    {padTwo(data.coursesDone)}
                    <span>/{data.coursesTotal}</span>
                  </div>
                  <div className="poster-sub-lbl">{pickText(locale, '课程', 'Courses')}</div>
                </div>
                <div className="poster-sub-stat">
                  <div className="poster-sub-val">
                    {padTwo(data.stampsDone)}
                    <span>/{data.stampsTotal}</span>
                  </div>
                  <div className="poster-sub-lbl">{pickText(locale, '印章', 'Seals')}</div>
                </div>
              </div>
            </div>

            <div
              className="poster-mastery-section"
              style={{ padding: isMobile ? '20px 0' : '26px 0' }}
            >
              <div
                className="poster-sb-grid"
                style={{ gap: isMobile ? '18px 34px' : '22px 34px' }}
              >
                {data.dimensions.slice(0, 4).map((dim) => (
                  <div key={dim.id} className="poster-sb-item">
                    <div className="poster-sb-head">
                      <span className="poster-sb-zh">{dim.label}</span>
                      <span className="poster-sb-ratio">
                        <strong>{dim.done}</strong>
                        <span>/{dim.total}</span>
                      </span>
                    </div>
                    <div className="poster-sb-bar">
                      {Array.from({ length: Math.max(1, dim.total) }, (_, idx) => {
                        const filled = idx < dim.done;
                        const alt = idx % 2 === 1 ? ' is-alt' : '';
                        return (
                          <div
                            key={idx}
                            className={`poster-sb-cell ${filled ? 'is-filled' : 'is-empty'}${alt}`}
                          />
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div
              className="poster-seals-section"
              style={{ padding: isMobile ? '20px 0 8px' : '26px 0 10px' }}
            >
              <div
                className="poster-seals-grid"
                style={{ gap: isMobile ? '16px 14px' : '18px 14px' }}
              >
                {data.stamps.slice(0, 8).map((seal) => (
                  <PosterSeal key={seal.id} seal={seal} tokens={tokens} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function readStoredString(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStoredString(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in private mode.
  }
}

function initialSkinFromDocument(): ArchiveSkin {
  if (typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark') {
    return 'obsidian';
  }
  return 'archival';
}

export function ArchivePosterModal({
  open,
  onOpenChange,
  baseData,
  eligibleSeals,
  pinnedSeals,
  exportedPlates,
  recommendedDomain,
  locale,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  baseData: Omit<ArchivePosterData, 'name'>;
  eligibleSeals: ArchiveSealItem[];
  pinnedSeals: string[];
  exportedPlates: string[];
  recommendedDomain: CapabilityDomain;
  locale: Locale;
}) {
  const [skin, setSkin] = useState<ArchiveSkin>(() => initialSkinFromDocument());
  const [format, setFormat] = useState<ArchiveFormat>('desktop');
  const [nickname, setNickname] = useState<string>(() =>
    readStoredString(NICKNAME_STORAGE_KEY, ''),
  );
  const [sceneId, setSceneId] = useState<string>(() =>
    readStoredString(SCENE_STORAGE_KEY, '08-epsg-27700-london'),
  );
  const [exporting, setExporting] = useState(false);
  const [curateOpen, setCurateOpen] = useState(false);

  const scene = useMemo(() => findArchiveScene(sceneId), [sceneId]);
  const layout = ARCHIVE_LAYOUTS[format];
  const recommendedSet = useMemo(
    () => new Set(DOMAIN_RECOMMENDED_PLATES[recommendedDomain]),
    [recommendedDomain],
  );
  const exportedSet = useMemo(() => new Set(exportedPlates), [exportedPlates]);
  const pinnedSet = useMemo(() => new Set(pinnedSeals), [pinnedSeals]);

  function togglePinnedSeal(id: string) {
    if (pinnedSet.has(id)) {
      setPinnedSeals(pinnedSeals.filter((x) => x !== id));
    } else if (pinnedSeals.length < 8) {
      setPinnedSeals([...pinnedSeals, id]);
    } else {
      toast(pickText(locale, '最多可置顶 8 枚代表印章', 'You can pin up to 8 seals'));
    }
  }

  const posterData: ArchivePosterData = useMemo(
    () => ({
      ...baseData,
      name: nickname,
    }),
    [baseData, nickname],
  );

  function handleNicknameChange(next: string) {
    setNickname(next);
    writeStoredString(NICKNAME_STORAGE_KEY, next);
  }

  function handleSceneSelect(nextId: string) {
    setSceneId(nextId);
    writeStoredString(SCENE_STORAGE_KEY, nextId);
  }

  function handleRandomScene() {
    const others = ARCHIVE_ATLAS_24.filter((item) => item.id !== scene.id);
    const pick = others[Math.floor(Math.random() * others.length)] ?? ARCHIVE_ATLAS_24[0];
    handleSceneSelect(pick.id);
  }

  async function handleExportPng() {
    if (exporting) return;
    setExporting(true);
    try {
      const blob = await exportArchivePosterPng(scene, posterData, skin, format, locale);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `agistutor-${scene.id}-${skin}-${format}.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      recordPlateExport(scene.id);
      toast.success(
        pickText(
          locale,
          `已导出高清学习档案 (${layout.exportWidth}×${layout.exportHeight} PNG)`,
          `Exported high-res archive (${layout.exportWidth}×${layout.exportHeight} PNG)`,
        ),
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : pickText(locale, '导出图片失败，请重试', 'Failed to export image'),
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="archive-backdrop poster-modal-backdrop" />
        <Dialog.Popup className="poster-modal">
          <header className="poster-modal-header">
            <div>
              <Dialog.Title className="poster-modal-title">
                {pickText(locale, '导出学习档案图谱', 'Export Learning Archive Plate')}
              </Dialog.Title>
              <Dialog.Description className="poster-modal-subtitle">
                {pickText(
                  locale,
                  `CRS ATLAS 24 套 EPSG 双皮肤典藏底图 · 当前 ${scene.epsg} ${scene.landmarkZh}`,
                  `24 EPSG dual-skin cartographic plates · ${scene.epsg} ${scene.regionEn}`,
                )}
              </Dialog.Description>
            </div>
            <Dialog.Close
              render={
                <button
                  type="button"
                  className="button compact archive-close-btn"
                  aria-label={pickText(locale, '关闭导出窗口', 'Close export modal')}
                >
                  ×
                </button>
              }
            />
          </header>

          <div className="poster-modal-body">
            <div className="poster-stage-col">
              <PosterCanvasPreview
                scene={scene}
                data={posterData}
                skin={skin}
                format={format}
                locale={locale}
              />
            </div>

            <aside className="poster-controls-col">
              <div className="poster-control-group">
                <label className="poster-control-label" htmlFor="poster-nickname-input">
                  {pickText(locale, '档案署名', 'Learner Name')}
                </label>
                <input
                  id="poster-nickname-input"
                  className="poster-text-input"
                  type="text"
                  maxLength={16}
                  value={nickname}
                  placeholder={pickText(locale, '输入你的昵称或姓名', 'Enter your display name')}
                  onChange={(e) => handleNicknameChange(e.currentTarget.value)}
                />
              </div>

              <div className="poster-control-row">
                <div className="poster-control-group">
                  <span className="poster-control-label">
                    {pickText(locale, '双皮肤', 'Skin')}
                  </span>
                  <TactileTabs
                    value={skin}
                    onValueChange={setSkin}
                    layoutId="poster-skin-tabs"
                    ariaLabel={pickText(locale, '选择学习档案皮肤', 'Select archive skin')}
                    items={[
                      { value: 'archival', label: pickText(locale, '白昼典藏', 'Archival') },
                      { value: 'obsidian', label: pickText(locale, '暗黑铜版', 'Obsidian') },
                    ]}
                  />
                </div>

                <div className="poster-control-group">
                  <span className="poster-control-label">
                    {pickText(locale, '导出比例', 'Aspect Ratio')}
                  </span>
                  <TactileTabs
                    value={format}
                    onValueChange={setFormat}
                    layoutId="poster-format-tabs"
                    ariaLabel={pickText(locale, '选择导出比例', 'Select export aspect ratio')}
                    items={[
                      { value: 'desktop', label: pickText(locale, '桌面 16:9', '16:9') },
                      { value: 'mobile', label: pickText(locale, '手机 9:16', '9:16') },
                    ]}
                  />
                </div>
              </div>

              <div className="poster-control-group">
                <div className="poster-atlas-head">
                  <span className="poster-control-label">
                    {pickText(
                      locale,
                      `印章策展 (${pinnedSeals.length}/8 置顶)`,
                      `Curated Seals (${pinnedSeals.length}/8 pinned)`,
                    )}
                  </span>
                  <button
                    type="button"
                    className="button compact poster-random-btn"
                    onClick={() => setCurateOpen((v) => !v)}
                  >
                    {curateOpen
                      ? pickText(locale, '收起', 'Hide')
                      : pickText(locale, '自选印章', 'Curate')}
                  </button>
                </div>
                {curateOpen ? (
                  <div className="poster-curate-grid">
                    {eligibleSeals.map((seal) => {
                      const pinned = pinnedSet.has(seal.id);
                      return (
                        <button
                          key={seal.id}
                          type="button"
                          className={`poster-curate-chip${pinned ? ' is-pinned' : ''}${seal.unlocked ? '' : ' is-locked'}`}
                          onClick={() => togglePinnedSeal(seal.id)}
                        >
                          <code>{seal.code}</code>
                          <span>{seal.name}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              <div className="poster-control-group poster-atlas-group">
                <div className="poster-atlas-head">
                  <span className="poster-control-label">
                    {pickText(locale, '24 套 EPSG 图幅', '24 EPSG Atlas Plates')}
                  </span>
                  <button
                    type="button"
                    className="button compact poster-random-btn"
                    onClick={handleRandomScene}
                  >
                    {pickText(locale, '随机图幅', 'Random')}
                  </button>
                </div>

                <div
                  className="poster-atlas-list"
                  role="listbox"
                  aria-label={pickText(locale, '选择 EPSG 地图底图', 'Choose EPSG base plate')}
                >
                  {ARCHIVE_ATLAS_24.map((item) => {
                    const active = item.id === scene.id;
                    const recommended = recommendedSet.has(item.id);
                    const exported = exportedSet.has(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        className={`poster-atlas-item${active ? ' is-active' : ''}`}
                        onClick={() => handleSceneSelect(item.id)}
                      >
                        <span className="poster-atlas-no">{item.index}</span>
                        <span className="poster-atlas-info">
                          <span className="poster-atlas-top-row">
                            <strong>{item.epsg}</strong>
                            {recommended ? (
                              <em className="poster-atlas-tag is-rec">
                                {pickText(locale, '推荐', 'Pick')}
                              </em>
                            ) : null}
                            {exported ? (
                              <em className="poster-atlas-tag is-saved">
                                {pickText(locale, '已藏', 'Saved')}
                              </em>
                            ) : null}
                          </span>
                          <span>{locale === 'en' ? item.regionEn : item.landmarkZh}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="poster-export-actions">
                <button
                  type="button"
                  className="button primary poster-export-btn"
                  disabled={exporting}
                  onClick={() => void handleExportPng()}
                >
                  {exporting
                    ? pickText(locale, '正在合成高清图谱…', 'Rendering PNG…')
                    : pickText(
                        locale,
                        `导出高清 PNG (${layout.exportWidth}×${layout.exportHeight})`,
                        `Export PNG (${layout.exportWidth}×${layout.exportHeight})`,
                      )}
                </button>
              </div>
            </aside>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

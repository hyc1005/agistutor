import { Dialog } from '@base-ui/react/dialog';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  ARCHIVE_ATLAS_24,
  ARCHIVE_LAYOUTS,
  ARCHIVE_SKIN_TOKENS,
  DOMAIN_RECOMMENDED_PLATES,
  archivePlateUrl,
  archiveCaption,
  canonicalPlateId,
  findArchiveScene,
  type ArchiveFormat,
  type ArchiveScene,
  type ArchiveSealItem,
  type ArchiveSkin,
} from '../archive-atlas';
import type { CapabilityDomain } from '../curriculum';
import {
  exportArchivePosterPng,
  loadArchivePlate,
  paintArchivePoster,
  type ArchivePosterData,
} from '../archive-poster';
import { pickText, type Locale } from '../i18n';
import { recordPlateExport, setPinnedSeals } from '../progress-store';
import { TactileTabs } from './TactileTabs';

const NICKNAME_STORAGE_KEY = 'agistutor:archive-nickname-v1';
const SCENE_STORAGE_KEY = 'agistutor:archive-scene-v1';

type PlateLoadState = {
  src: string;
  image?: HTMLImageElement;
  failed: boolean;
  loading: boolean;
};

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
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [retryToken, setRetryToken] = useState(0);
  const layout = ARCHIVE_LAYOUTS[format];
  const plateSrc = archivePlateUrl(scene, skin, format);
  const [plate, setPlate] = useState<PlateLoadState>({
    src: plateSrc,
    failed: false,
    loading: true,
  });

  useEffect(() => {
    let active = true;
    const forceReload = retryToken > 0;
    setPlate((prev) => ({
      src: plateSrc,
      image: prev.failed ? undefined : prev.image,
      failed: false,
      loading: true,
    }));
    loadArchivePlate(plateSrc, locale, forceReload).then(
      (loaded) => {
        if (active) setPlate({ src: plateSrc, image: loaded, failed: false, loading: false });
      },
      () => {
        if (active) setPlate({ src: plateSrc, image: undefined, failed: true, loading: false });
      },
    );
    return () => {
      active = false;
    };
  }, [plateSrc, locale, retryToken]);

  const currentImage = plate.src === plateSrc ? plate.image : undefined;
  const drawImage = plate.failed ? undefined : (currentImage ?? plate.image);

  useEffect(() => {
    if (!drawImage || plate.src !== plateSrc) return;
    let active = true;
    const draw = () => {
      if (active && canvasRef.current) {
        paintArchivePoster(canvasRef.current, drawImage, data, skin, format, locale, scene);
      }
    };
    draw();
    if (document.fonts?.status === 'loading') void document.fonts.ready.then(draw);
    return () => {
      active = false;
    };
  }, [drawImage, plate.src, plateSrc, data, skin, format, locale, scene]);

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
  const displayName = data.name.trim() || pickText(locale, '空间探索者', 'Spatial Explorer');
  const tokens = ARCHIVE_SKIN_TOKENS[skin];

  return (
    <div className="poster-stage-frame" ref={stageRef}>
      <div
        className="poster-stage-viewport"
        style={{ width: scaledW, height: scaledH, background: tokens.bg }}
      >
        {drawImage && !plate.failed ? (
          <>
            <canvas
              ref={canvasRef}
              style={{
                width: '100%',
                height: '100%',
                display: 'block',
                opacity: plate.loading ? 0.65 : 1,
                transition: 'opacity 0.16s ease',
              }}
              role="img"
              aria-label={`${scene.epsg} · ${displayName} · ${data.title} · ${data.completionPct}%`}
            />
            {plate.loading ? (
              <span className="poster-stage-loading-pill" role="status">
                {pickText(locale, '加载中…', 'Loading…')}
              </span>
            ) : null}
          </>
        ) : (
          <div className="poster-stage-status" role="status" style={{ color: tokens.ink }}>
            <span>
              {plate.failed
                ? pickText(locale, '底图加载失败', 'Plate unavailable')
                : pickText(locale, '加载中…', 'Loading…')}
            </span>
            {plate.failed ? (
              <button
                type="button"
                className="button compact"
                onClick={() => setRetryToken((n) => n + 1)}
              >
                {pickText(locale, '重试', 'Retry')}
              </button>
            ) : null}
          </div>
        )}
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
    canonicalPlateId(readStoredString(SCENE_STORAGE_KEY, '08-epsg-27700-london')),
  );
  const [exporting, setExporting] = useState(false);
  const [curateOpen, setCurateOpen] = useState(false);

  const scene = useMemo(() => findArchiveScene(sceneId), [sceneId]);
  const layout = ARCHIVE_LAYOUTS[format];
  const recommendedSet = useMemo(
    () => new Set(DOMAIN_RECOMMENDED_PLATES[recommendedDomain]),
    [recommendedDomain],
  );
  const exportedSet = useMemo(
    () => new Set(Array.from(exportedPlates, canonicalPlateId)),
    [exportedPlates],
  );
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
    const canonical = canonicalPlateId(nextId);
    setSceneId(canonical);
    writeStoredString(SCENE_STORAGE_KEY, canonical);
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
      link.download = `agistutor-${scene.id}-${skin}-${format}-${locale}.png`;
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
                {scene.epsg} · {archiveCaption(scene, locale).join(' · ')}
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
              <p className="poster-stage-attribution">
                {pickText(
                  locale,
                  '地理底图来源：AWS Terrain Tiles · © OpenStreetMap contributors · © CARTO · Natural Earth',
                  'Cartographic sources: AWS Terrain Tiles · © OpenStreetMap contributors · © CARTO · Natural Earth',
                )}
              </p>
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
                          <span>{archiveCaption(item, locale).join(' · ')}</span>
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

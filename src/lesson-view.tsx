import type { ReactNode } from 'react';
import SceneMap from './scene-map';
import { sceneCameraOf } from './scene-data';
import type { LegendItem, LessonScene, SceneCamera, SceneLayer } from './scene-types';
import { pickText, useLocale } from './i18n';

type Entry = { label: string; onClick: () => void; disabled?: boolean };

type Props = {
  header?: ReactNode;
  heading: ReactNode;
  scenes: LessonScene[];
  index: number;
  onSelect: (index: number) => void;
  layers: SceneLayer[];
  legend: (index: number) => LegendItem[];
  toggles?: (index: number) => string[] | undefined;
  lineOpacity?: (index: number) => Record<string, number>;
  padding?: number;
  bottomInset?: number;
  attribution: string;
  attributionHref?: string;
  variant: 'campus' | 'custom';
  dataVersion: string;
  caption: string;
  entry?: Entry;
  observationLabel?: string;
  note?: ReactNode;
  preview?: boolean;
  compact?: boolean;
  cameraOverride?: SceneCamera | null;
  /** 地理信息系统原理配套案例：沿用课程页的编辑式版面，不影响 AED 与自定义课程讲解。 */
  presentation?: 'gis-practice';
};

/** Shared teaching page: numbered steps, scene map, notes and the lab entry. */
export function LessonView({
  header, heading, scenes, index, onSelect, layers, legend, toggles, lineOpacity,
  padding = 24, bottomInset = 0, attribution, attributionHref, variant, dataVersion, caption,
  entry, observationLabel, note, preview = false, compact = false, cameraOverride, presentation,
}: Props) {
  const [locale] = useLocale();
  const resolvedObservationLabel = observationLabel ?? pickText(locale, '在图上看什么', 'What to Observe');
  const safeIndex = Math.min(Math.max(index, 0), Math.max(scenes.length - 1, 0));
  const scene = scenes[safeIndex];
  if (!scene) return <>{header}<main className="layout lesson"><p className="scene-placeholder">{pickText(locale, '这门课程还没有讲解步骤。', 'This course has no lesson scenes yet.')}</p></main></>;

  const camera = cameraOverride ?? sceneCameraOf(scene, layers);
  const practice = presentation === 'gis-practice';
  const stepNo = (position: number) => practice ? String(position + 1).padStart(2, '0') : String(position + 1);

  return <>
    {header}
    <main className={`${compact ? 'lesson-preview' : 'layout lesson'}${practice ? ' gis-practice-lesson' : ''}`} data-scene-index={safeIndex}>
      <div className="lesson-heading">{heading}</div>
      <ol className="scene-list" aria-label={pickText(locale, '概念讲解步骤', 'Lesson steps')}>
        {scenes.map((item, position) => <li key={item.id}>
          <button aria-current={safeIndex === position ? 'step' : undefined} onClick={() => onSelect(position)}>
            <span>{stepNo(position)}</span>{item.label}
          </button>
        </li>)}
      </ol>
      <div className="lesson-grid">
        {scene.question && <p className={`scene-question scene-question-mobile${practice ? ' gis-practice-question' : ''}`}><strong>{scene.question}</strong></p>}
        <section className="scene-panel map-sheet" aria-label={pickText(locale, '场景地图', 'Scene map')}>
          {practice
            ? <div className="sheet-caption gis-practice-caption"><strong><span>{stepNo(safeIndex)}</span> {scene.label}</strong><em>{caption}</em></div>
            : <div className="sheet-caption">{caption}</div>}
          <SceneMap
            layers={layers} scene={scene} camera={camera} variant={variant}
            padding={padding} bottomInset={bottomInset} legend={legend(safeIndex)}
            toggles={toggles?.(safeIndex)} lineOpacity={lineOpacity?.(safeIndex)}
            attribution={attribution} attributionHref={attributionHref} dataVersion={dataVersion}
          />
          <div className="scene-controls">
            <button className="button compact" disabled={safeIndex === 0} onClick={() => onSelect(safeIndex - 1)}>{pickText(locale, '← 上一步', '← Previous')}</button>
            <span aria-live="polite">{locale === 'en' ? `Scene ${safeIndex + 1} / ${scenes.length}` : `场景 ${safeIndex + 1} / ${scenes.length}`}</span>
            <button className="button compact" disabled={safeIndex === scenes.length - 1} onClick={() => onSelect(safeIndex + 1)}>{pickText(locale, '下一步 →', 'Next →')}</button>
          </div>
        </section>
        <aside className="scene-notes">
          {practice && scene.question && <p className="gis-practice-question">{scene.question}</p>}
          <h2>{scene.title}</h2>
          <p>{scene.body}</p>
          {scene.question && !practice && <p className="scene-question scene-question-desktop"><strong>{scene.question}</strong></p>}
          {scene.observation && <div className="scene-observation"><h3>{resolvedObservationLabel}</h3><p>{scene.observation}</p></div>}
          {entry && <button className="button primary" disabled={entry.disabled} onClick={entry.onClick}>{entry.label}</button>}
          {note && <div className="scene-note">{note}</div>}
          {preview && <p className="small-note">{pickText(locale, '这是作者预览：不会写入学习进度，也不会启动 RustGIS。', 'Author preview: progress is not saved and RustGIS is not launched.')}</p>}
        </aside>
      </div>
    </main>
  </>;
}

import type { ReactNode } from 'react';
import SceneMap from './scene-map';
import { sceneCameraOf } from './scene-data';
import type { LegendItem, LessonScene, SceneCamera, SceneLayer } from './scene-types';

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
};

/** Shared teaching page: numbered steps, scene map, notes and the lab entry. */
export function LessonView({
  header, heading, scenes, index, onSelect, layers, legend, toggles, lineOpacity,
  padding = 24, bottomInset = 0, attribution, attributionHref, variant, dataVersion, caption,
  entry, observationLabel = '在图上看什么', note, preview = false, compact = false, cameraOverride,
}: Props) {
  const safeIndex = Math.min(Math.max(index, 0), Math.max(scenes.length - 1, 0));
  const scene = scenes[safeIndex];
  if (!scene) return <>{header}<main className="layout lesson"><p className="scene-placeholder">这门课程还没有讲解步骤。</p></main></>;

  const camera = cameraOverride ?? sceneCameraOf(scene, layers);

  return <>
    {header}
    <main className={compact ? 'lesson-preview' : 'layout lesson'} data-scene-index={safeIndex}>
      <div className="lesson-heading">{heading}</div>
      <ol className="scene-list" aria-label="概念讲解步骤">
        {scenes.map((item, position) => <li key={item.id}>
          <button aria-current={safeIndex === position ? 'step' : undefined} onClick={() => onSelect(position)}>
            <span>{position + 1}</span>{item.label}
          </button>
        </li>)}
      </ol>
      <div className="lesson-grid">
        {scene.question && <p className="scene-question scene-question-mobile"><strong>{scene.question}</strong></p>}
        <section className="scene-panel map-sheet" aria-label="场景地图">
          <div className="sheet-caption">{caption}</div>
          <SceneMap
            layers={layers} scene={scene} camera={camera} variant={variant}
            padding={padding} bottomInset={bottomInset} legend={legend(safeIndex)}
            toggles={toggles?.(safeIndex)} lineOpacity={lineOpacity?.(safeIndex)}
            attribution={attribution} attributionHref={attributionHref} dataVersion={dataVersion}
          />
          <div className="scene-controls">
            <button className="button compact" disabled={safeIndex === 0} onClick={() => onSelect(safeIndex - 1)}>← 上一步</button>
            <span aria-live="polite">场景 {safeIndex + 1} / {scenes.length}</span>
            <button className="button compact" disabled={safeIndex === scenes.length - 1} onClick={() => onSelect(safeIndex + 1)}>下一步 →</button>
          </div>
        </section>
        <aside className="scene-notes">
          <h2>{scene.title}</h2>
          <p>{scene.body}</p>
          {scene.question && <p className="scene-question scene-question-desktop"><strong>{scene.question}</strong></p>}
          {scene.observation && <div className="scene-observation"><h3>{observationLabel}</h3><p>{scene.observation}</p></div>}
          {entry && <button className="button primary" disabled={entry.disabled} onClick={entry.onClick}>{entry.label}</button>}
          {note && <div className="scene-note">{note}</div>}
          {preview && <p className="small-note">这是作者预览：不会写入学习进度，也不会启动 RustGIS。</p>}
        </aside>
      </div>
    </main>
  </>;
}

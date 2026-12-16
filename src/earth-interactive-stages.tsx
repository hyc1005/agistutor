import { StaticPlate } from './earth-static';
import { specimen } from './earth-specimen';
import { useStudio } from './ui/diorama-studio';
import { ExhibitFrame } from './ui/ExhibitFrame';
import { landscape, type Landscape } from './earth-landscape';
import { tectonics, waterCycle } from './earth-model';
import { pickText, useLocale } from './i18n';

export type OuterSphereId = 'atmosphere' | 'hydrosphere' | 'biosphere' | 'lithosphere';
export type TectonicSimMode = 'subduction' | 'collision';

export type RockStateId = 'magma' | 'igneous' | 'sediment' | 'sedimentary' | 'metamorphic';
export type RockProcessId = 'cool' | 'weather' | 'lithify' | 'metamorphose' | 'melt';

export interface RockTransition {
  from: RockStateId;
  process: RockProcessId;
  label: string;
  enLabel: string;
  to: RockStateId;
}

export const ROCK_STATE_LABELS: Record<RockStateId, string> = {
  magma: '岩浆',
  igneous: '岩浆岩',
  sediment: '沉积物',
  sedimentary: '沉积岩',
  metamorphic: '变质岩',
};

export const ROCK_STATE_LABELS_EN: Record<RockStateId, string> = {
  magma: 'Magma',
  igneous: 'Igneous',
  sediment: 'Sediment',
  sedimentary: 'Sedimentary',
  metamorphic: 'Metamorphic',
};

export const ROCK_TRANSITIONS: readonly RockTransition[] = [
  { from: 'magma', process: 'cool', label: '冷却结晶', enLabel: 'Crystallize', to: 'igneous' },
  { from: 'igneous', process: 'weather', label: '风化搬运', enLabel: 'Weathering', to: 'sediment' },
  { from: 'igneous', process: 'metamorphose', label: '高温高压变质', enLabel: 'Metamorphose', to: 'metamorphic' },
  { from: 'igneous', process: 'melt', label: '深埋重熔', enLabel: 'Remelt', to: 'magma' },
  { from: 'sediment', process: 'lithify', label: '压实胶结', enLabel: 'Lithify', to: 'sedimentary' },
  { from: 'sedimentary', process: 'metamorphose', label: '高温高压变质', enLabel: 'Metamorphose', to: 'metamorphic' },
  { from: 'sedimentary', process: 'weather', label: '再次风化', enLabel: 'Re-weather', to: 'sediment' },
  { from: 'sedimentary', process: 'melt', label: '深埋重熔', enLabel: 'Remelt', to: 'magma' },
  { from: 'metamorphic', process: 'melt', label: '深埋重熔', enLabel: 'Remelt', to: 'magma' },
  { from: 'metamorphic', process: 'weather', label: '风化搬运', enLabel: 'Weathering', to: 'sediment' },
];

function Terrain(props: Landscape) {
  const [locale] = useLocale();
  const { ref, failed } = useStudio(landscape, props);
  const water = props.mode === 'water';
  const collision = props.mode === 'collision';
  const { himalayaMa, slabDepthKm } = tectonics(props.value);
  const name = water
    ? pickText(locale, '海陆水循环', 'Hydrologic Cycle')
    : collision
      ? pickText(locale, '喜马拉雅造山', 'Himalayan Orogeny')
      : pickText(locale, '安第斯洋陆俯冲', 'Andean Subduction');
  const meta = water
    ? pickText(locale, '流域剖面 · 模拟', 'Watershed Cutaway · Sim')
    : collision
      ? pickText(locale, '陆陆碰撞 · 模拟', 'Continental Collision · Sim')
      : pickText(locale, '汇聚边界 · 模拟', 'Convergent Margin · Sim');

  return (
    <ExhibitFrame
      code={water ? '01' : '04'}
      title={name}
      meta={meta}
      className="geo-exhibit"
      meter={
        !failed ? (
          <div className="geo-meter">
            <strong>
              {water ? waterCycle(props.value).snowlineM.toLocaleString() : collision ? himalayaMa : slabDepthKm}
              <small>{water ? ' m' : collision ? ' Ma' : ' km'}</small>
            </strong>
            <span>
              {water
                ? pickText(locale, '高山雪线', 'Alpine Snowline')
                : collision
                  ? himalayaMa
                    ? pickText(locale, '距今年代', 'Age Before Present')
                    : pickText(locale, '今日', 'Present Day')
                  : pickText(locale, '板片深度', 'Slab Depth')}
            </span>
          </div>
        ) : undefined
      }
    >
      <div className="geo-window geo-window--fill">
        {failed ? (
          <StaticPlate name={props.mode} title={name} />
        ) : (
          <canvas
            ref={ref}
            aria-label={pickText(locale, name + '立体地质剖面', `${name} 3D geological cutaway`)}
            role="img"
            style={{ cursor: water ? 'pointer' : 'default' }}
          />
        )}
      </div>
    </ExhibitFrame>
  );
}

export function OuterSpheresSim({
  activeSphere,
  solarPower,
  onSelectSphere,
}: {
  activeSphere: OuterSphereId;
  solarPower: number;
  onSelectSphere: (id: OuterSphereId) => void;
}) {
  return <Terrain mode="water" value={solarPower} focus={activeSphere} select={onSelectSphere} />;
}

export function SubductionSim({ mode, subductionPct }: { mode: TectonicSimMode; subductionPct: number }) {
  return <Terrain key={mode} mode={mode} value={subductionPct} />;
}

const nodes = Object.keys(ROCK_STATE_LABELS) as RockStateId[];
const arcs = [31, 31, -43, -31, 31, 31, -31, -65, 66, -58];

export function RockCycleStage({
  currentState,
  lastProcess,
  history,
  onApplyTransition,
  onSelectState,
}: {
  currentState: RockStateId;
  lastProcess: RockProcessId | null;
  history: readonly RockStateId[];
  onApplyTransition: (process: RockProcessId, nextState: RockStateId) => void;
  onSelectState: (state: RockStateId) => void;
}) {
  const [locale] = useLocale();
  const stateLabel = (id: RockStateId) => (locale === 'en' ? ROCK_STATE_LABELS_EN[id] : ROCK_STATE_LABELS[id]);
  const previous = history.at(-2);
  const { ref, failed } = useStudio(specimen, { state: currentState, carbonate: previous === 'sedimentary' });
  const visibleHistory =
    history.length > 5
      ? ['…', ...history.slice(-4).map(stateLabel)]
      : history.map(stateLabel);
  const lastTr = ROCK_TRANSITIONS.find((t) => t.process === lastProcess);

  return (
    <ExhibitFrame
      code="03"
      title={stateLabel(currentState)}
      meta={`${lastTr ? pickText(locale, lastTr.label, lastTr.enLabel) : pickText(locale, '岩石循环', 'Rock Cycle')} · ${pickText(locale, '结构示意', '3D Specimen')}`}
      variant="split"
      className="geo-exhibit geo-exhibit--rock"
      footer={
        <div className="geo-rock-controls">
          <div className="geo-flow">
            <svg viewBox="0 0 500 160" preserveAspectRatio="none" aria-label={pickText(locale, '选择下一步地质作用', 'Choose next geological process')}>
              <defs>
                <marker id="geo-arrow" orient="auto" markerWidth="5" markerHeight="5" refX="4" refY="2.5">
                  <path d="M0 0 L5 2.5 L0 5Z" fill="context-stroke" />
                </marker>
              </defs>
              {ROCK_TRANSITIONS.map(({ from, to }, i) => {
                const x = nodes.indexOf(from) * 100 + 50;
                const y = nodes.indexOf(to) * 100 + 50;
                const active = currentState === from;
                const past = history.some((s, j) => s === to && history[j - 1] === from);
                const dy = arcs[i];
                const base = 80 - Math.sign(dy) * 20;
                const curve = `M${x},${base} C${x},${base - dy} ${y},${base - dy} ${y},${base}`;
                const trLabel = pickText(locale, ROCK_TRANSITIONS[i].label, ROCK_TRANSITIONS[i].enLabel);
                return (
                  <g
                    key={i}
                    role={active ? 'button' : undefined}
                    tabIndex={active ? 0 : undefined}
                    aria-label={active ? trLabel : undefined}
                    onClick={() => active && onApplyTransition(ROCK_TRANSITIONS[i].process, to)}
                    onKeyDown={(e) => {
                      if (active && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        onApplyTransition(ROCK_TRANSITIONS[i].process, to);
                      }
                    }}
                  >
                    <path
                      d={curve}
                      fill="none"
                      stroke={active ? 'var(--accent)' : past ? 'var(--ink)' : 'var(--muted)'}
                      strokeWidth={active ? 2.3 : 1.3}
                      opacity={active ? 1 : past ? 0.59 : 0.23}
                      markerEnd="url(#geo-arrow)"
                    />
                    {active && <path d={curve} fill="none" stroke="transparent" strokeWidth="14" />}
                  </g>
                );
              })}
            </svg>
            {nodes.map((id) => {
              const next = ROCK_TRANSITIONS.find((tr) => tr.from === currentState && tr.to === id);
              return (
                <button
                  key={id}
                  type="button"
                  className="button compact"
                  aria-pressed={currentState === id}
                  data-next={Boolean(next)}
                  onClick={() => (next ? onApplyTransition(next.process, id) : onSelectState(id))}
                >
                  {stateLabel(id)}
                </button>
              );
            })}
          </div>
          <div className="geo-history" title={history.map(stateLabel).join(' → ')}>
            {visibleHistory.join(' → ')}
          </div>
        </div>
      }
    >
      <div className="geo-window geo-sample geo-window--fill">
        {failed ? (
          <StaticPlate name={currentState} title={stateLabel(currentState)} />
        ) : (
          <canvas ref={ref} role="img" aria-label={pickText(locale, stateLabel(currentState) + '三维标本', `${stateLabel(currentState)} 3D specimen`)} />
        )}
      </div>
    </ExhibitFrame>
  );
}

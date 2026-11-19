import { lazy, Suspense, useState } from 'react';

const TerrainScene = lazy(() => import('./terrain-scene').catch(() => ({
  default: () => <p role="status">三维视图暂不可用。可继续用高程表与剖面核对坡向。</p>,
})));
const sampleHeights = [[101, 100, 99], [100, 100, 100], [99, 100, 101]];
const rows = ['北侧', '中间', '南侧'];
const columns = ['西', '中', '东'];
export const spacing = 10;
export const sectionColor = '#ab5024';

export default function TerrainLesson({ step }: { step: number }) {
  const [sample, setSample] = useState(0);
  const [row, setRow] = useState(1);
  const heights = rows.map(() => sampleHeights[sample]);
  const section = heights[row];
  const difference = section[1] - section[0];
  const showSlope = step === 3 && difference !== 0;
  const label = difference < 0 ? '向东下降' : difference > 0 ? '向西下降' : '各方向高差均为零，平地没有唯一的下降方向。';
  const points = section.map((height, i) => [72 + i * 112, 125 - (height - 100) * 30]);

  return <div className="terrain-lesson">
    <div className="study-controls" role="group" aria-label="教学地形样本">
      {['地形样本 A', '地形样本 B', '地形样本 C'].map((name, index) => <button
        key={name} className="button compact" type="button" aria-pressed={sample === index}
        onClick={() => setSample(index)}>{name}</button>)}
    </div>
    <div className="visual-explainer">
      <table className="study-table terrain-table">
        <caption>高程（米） · 相邻测点相距 {spacing} 米</caption>
        <thead><tr><th scope="col">测线</th>{columns.map(name => <th key={name} scope="col">{name}</th>)}</tr></thead>
        <tbody>{rows.map((name, index) => <tr className={index === row ? 'study-active' : ''} key={name}>
          <th scope="row"><button className="text-button" type="button" aria-pressed={index === row}
            onClick={() => setRow(index)}>{name}</button></th>
          {heights[index].map((height, column) => <td key={columns[column]}>{height}</td>)}
        </tr>)}</tbody>
      </table>
      <svg className="study-sketch terrain-plan" viewBox="0 0 220 170" role="img"
        aria-label={`平面网格，已选${rows[row]}测线。北在上，东在右。`}>
        <path d="M50 42H158V130H50ZM104 42V130M50 86H158" fill="none" stroke="#9bb0a2" />
        <text x="96" y="28">北 ↑</text><text x="167" y="90">东 →</text><text x="28" y="90">西</text>
        <path d={`M50 ${42 + row * 44}H158`} stroke={sectionColor} strokeWidth="4" />
        {[50, 104, 158].map(x => <circle key={x} cx={x} cy={42 + row * 44} r="4" fill={sectionColor} />)}
        <text x="74" y="153">间距 {spacing} m</text>
        {showSlope && <text x="83" y="76" style={{ fill: sectionColor }}>{difference < 0 ? '下降 →' : '← 下降'}</text>}
      </svg>
    </div>
    {step >= 1 && <div className={step >= 2 ? 'terrain-evidence terrain-evidence-3d' : 'terrain-evidence'}>
    <svg className="study-sketch terrain-profile" viewBox="0 0 360 195" role="img"
      aria-label={`${rows[row]}东西向剖面，高程 ${section.join('、')} 米，相邻间距 ${spacing} 米。`}>
      <path d="M49 65V160H325" fill="none" stroke="#6b8072" />
      <text x="10" y="54">高程 m</text>
      {[101, 100, 99].map(height => <g key={height}>
        <text x="10" y={130 - (height - 100) * 30}>{height}</text>
        <path d={`M49 ${125 - (height - 100) * 30}H325`} stroke="#c9d6cc" strokeDasharray="4 4" />
      </g>)}
      <polyline points={points.map(point => point.join(',')).join(' ')} fill="none" stroke={sectionColor} strokeWidth="4" />
      {points.map(([x, y], index) => <g key={x}><circle cx={x} cy={y} r="5" fill={sectionColor} />
        <text x={x - 7} y="183">{columns[index]}</text></g>)}
      <text x="85" y="33">水平 {spacing} m · 高程变化 {difference > 0 ? '+' : ''}{difference} m</text>
    </svg>
    {step >= 2 && <Suspense fallback={<p role="status">正在生成三维地形…</p>}>
      <TerrainScene heights={heights} row={row} step={step} difference={difference} />
    </Suspense>}
    </div>}
    {step >= 1 && <p className="visual-note" aria-live="polite">{label}{difference !== 0 && ' · 坡度比 1:10，南北方向等高。'}</p>}
  </div>;
}

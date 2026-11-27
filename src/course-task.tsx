import { ConceptGuide, useObservationChoice } from './concept-guide';
import { conceptLessons, networkSteps } from './concept-lessons';
import TerrainLesson from './terrain-lesson';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CENTER, LAYERS, loadCampus, lessonEvidence, parseProject } from './campus';
import { pathsInBuffer } from './lesson-scenes';
import { ease, pointAt, tweenViewBox, useMotionScript, type ViewBox } from './motion';

function Answer({ prompt, options, correct, explanation }: { prompt: string; options: string[]; correct: number; explanation: string }) {
  const group = useId();
  const [choice, setChoice] = useState(-1);
  const [submitted, setSubmitted] = useState(false);
  return <fieldset className="study-answer">
    <legend>{prompt}</legend>
    {options.map((option, index) => <label key={option}><input type="radio" name={group} checked={choice === index} onChange={() => { setChoice(index); setSubmitted(false); }} /> {option}</label>)}
    <button type="button" className="button compact" disabled={choice < 0} onClick={() => setSubmitted(true)}>检查答案</button>
    {submitted && <p role="status">{choice === correct ? '答对了。' : '再试一次。'}{explanation}</p>}
  </fieldset>;
}

const bandLabel = { true: '真彩色 3/2/1', false: '假彩色 4/3/2' };

function BandSwitch({ mode, change }: { mode: ColourMode; change: (value: ColourMode) => void }) {
  return <div className="band-switch" role="group" aria-label="影像波段组合">{(['true', 'false'] as const).map(value =>
    <button className="button compact" key={value} aria-pressed={mode === value} onClick={() => change(value)}>{bandLabel[value]}</button>)}</div>;
}

type ColourMode = 'true' | 'false';

function RemoteTask({ step }: { step: number }) {
  const [mode, setMode] = useObservationChoice<ColourMode>(step, step === 0 ? 'true' : 'false');
  const [zoom, setZoom] = useObservationChoice(step, Math.max(0, step - 1));
  const image = `/data/landsat/landsat7-davis-${mode}-colour-2004.png`;
  const previousMode = useRef<ColourMode>(mode);
  const underlayMode = previousMode.current !== mode ? previousMode.current : null;
  const underlayImage = underlayMode ? `/data/landsat/landsat7-davis-${underlayMode}-colour-2004.png` : null;
  const imgRef = useRef<HTMLImageElement>(null);

  // Circular reveal from the highlighted field when switching true/false colour bands.
  useMotionScript(async ({ tween }) => {
    const img = imgRef.current;
    const changed = previousMode.current !== mode;
    previousMode.current = mode;
    if (!img || !changed) return;
    const origin = zoom === 1 ? '49% 50%' : zoom === 2 ? '50% 50%' : '28.5% 68%';
    img.style.clipPath = `circle(0% at ${origin})`;
    await tween(650, t => {
      img.style.clipPath = `circle(${(ease.out(t) * 150).toFixed(1)}% at ${origin})`;
    });
    img.style.clipPath = '';
  }, [mode]);

  return <div>
    <BandSwitch mode={mode} change={setMode} />
    <Choices labels={['全景', '放大田界', '放大缺失条带']} value={zoom} onChange={setZoom} />
    <div className="visual-explainer">
      <figure className={`crop-frame remote-image remote-zoom-${zoom}`}>
        {underlayImage && <i className="remote-underlay" aria-hidden="true" style={{ backgroundImage: `url(${underlayImage})` }} />}
        <img ref={imgRef} src={image} width="400" height="400" alt={['Davis 同景影像，白框标出一块田', '白框田块及周围田界', '右侧多块农田上连续的扫描缺失条带'][zoom]} />
        <span aria-hidden="true" />
      </figure>
      <div className="visual-note" aria-live="polite">
        <p className="band-key"><strong>{mode === 'true' ? '红光（波段 3） → 红通道' : '近红外（波段 4） → 红通道'}</strong></p>
        <p>{mode === 'true' ? '真彩色把红、绿、蓝光放入对应通道，白框田块呈绿色。' : '植被对近红外反射较强。假彩色把近红外送入红通道，同一块田因此呈红色。'}</p>
        <p>右侧细暗纹穿过多个地块，是扫描缺失。判读时将这些像元标记为缺失。</p>
      </div>
    </div>
    <p>USGS Landsat 7 ETM+ · Davis · 2004-05-01 · 30 米。<a href="/data/landsat/source.json">数据来源与处理说明</a></p>
  </div>;
}

function Choices({ labels, value, onChange }: { labels: string[]; value: number; onChange: (value: number) => void }) {
  return <div className="study-controls" role="group" aria-label="切换观察条件">{labels.map((label, i) =>
    <button key={label} type="button" className="button compact" aria-pressed={value === i} onClick={() => onChange(i)}>{label}</button>
  )}</div>;
}

function Sketch({ title, children }: { title: string; children: ReactNode }) {
  return <svg className="study-sketch" viewBox="0 0 360 245" role="img" aria-label={title}>{children}</svg>;
}

function TaskVisual({ id, step }: { id: string; step: number }) {
  const [mode, setMode] = useObservationChoice(step, id === 'gnss' ? step : Number(step === 3));
  const [lighting, setLighting] = useObservationChoice(step, step >= 1);
  const [priority, setPriority] = useObservationChoice(step, step >= 2);
  // GNSS: grow the new distance circle, then confirm (3,4) and dim (3,-4) in causal order.
  const newestCircle = useRef<SVGCircleElement>(null);
  const gnssRing = useRef<SVGCircleElement>(null);
  const excludedDot = useRef<SVGCircleElement>(null);
  const excludedTag = useRef<SVGTSpanElement>(null);
  useMotionScript(async ({ tween, wait }) => {
    const circle = newestCircle.current;
    if (id !== 'gnss' || !circle) return;
    const radius = Number(circle.dataset.r);
    const ring = gnssRing.current;
    const dropped = excludedDot.current;
    const tag = excludedTag.current;
    circle.setAttribute('r', '0');
    if (ring) { ring.setAttribute('r', '0'); ring.style.opacity = '0'; }
    if (mode === 2) {
      dropped?.setAttribute('fill', '#245a46');
      if (tag) tag.style.opacity = '0';
    }
    await tween(650, t => circle.setAttribute('r', (radius * ease.back(t)).toFixed(1)));
    circle.setAttribute('r', String(radius));
    if (mode === 2) {
      await wait(80);
      if (ring) {
        await tween(450, t => {
          ring.setAttribute('r', (6 + t * 20).toFixed(1));
          ring.style.opacity = String(0.75 * (1 - t));
        });
      }
      dropped?.setAttribute('fill', '#aab8b0');
      if (tag) await tween(260, t => { tag.style.opacity = String(t); });
    }
  }, [id, mode]);

  // Database (AND/OR): scan A → B → C sequentially so students see each record tested.
  const dbScanRing = useRef<SVGCircleElement>(null);
  const dbNodes = useRef<(SVGCircleElement | null)[]>([]);
  const dbRows = useRef<(HTMLTableRowElement | null)[]>([]);
  useMotionScript(async ({ tween }) => {
    if (id !== 'database') return;
    const ring = dbScanRing.current;
    const filtering = lighting || priority;
    const data = [['A', '照明', 3], ['B', '照明', 1], ['C', '座椅', 3]] as const;
    const hits = data.map(([, kind, level]) => {
      const conds = [...(lighting ? [kind === '照明'] : []), ...(priority ? [level === 3] : [])];
      return conds.length > 0 && (mode ? conds.some(Boolean) : conds.every(Boolean));
    });
    if (!filtering || !ring) {
      if (ring) ring.style.opacity = '0';
      return;
    }
    const coords = [[70, 121], [170, 120], [270, 130]];
    data.forEach((_, i) => {
      const node = dbNodes.current[i];
      if (node) { node.setAttribute('r', '8'); node.setAttribute('fill', '#fff'); }
      dbRows.current[i]?.classList.remove('study-active');
    });
    for (let i = 0; i < coords.length; i++) {
      const [cx, cy] = coords[i];
      ring.setAttribute('cx', String(cx));
      ring.setAttribute('cy', String(cy));
      await tween(200, t => {
        ring.setAttribute('r', (8 + t * 14).toFixed(1));
        ring.style.opacity = String(0.8 * (1 - t));
      });
      const hit = hits[i];
      const node = dbNodes.current[i];
      if (node) {
        node.setAttribute('r', hit ? '13' : '8');
        node.setAttribute('fill', hit ? '#245a46' : '#fff');
      }
      if (hit) dbRows.current[i]?.classList.add('study-active');
    }
    ring.style.opacity = '0';
  }, [id, lighting, priority, mode]);
  if (id === 'remote') return <RemoteTask step={step} />;
  if (id === 'survey') return <>
    <figure className="survey-photo"><img src="/data/survey-stations.webp" width="1080" height="720" loading="lazy" alt="校园中左右各一架水准仪，中央水准尺立在同一块石上" /><figcaption>写实教学示意 · 两次设站合并展示</figcaption></figure>
    <Choices labels={['第一站 A → 转点', '第二站 转点 → B']} value={mode} onChange={setMode} />
    <table className="study-table"><caption>两次设站共用同一个转点</caption><thead><tr><th>设站</th><th>后视</th><th>前视</th></tr></thead><tbody>
      <tr className={mode === 0 ? 'study-active' : ''}><th>第一站</th><td>A · 1.500 m{step === 0 && <strong>（已知高程 100.000 m）</strong>}</td><td>转点 · 1.000 m{step === 2 && <strong>（高程 100.500 m）</strong>}</td></tr>
      <tr className={mode === 1 ? 'study-active' : ''}><th>第二站</th><td>转点 · 1.200 m</td><td>B · 1.700 m</td></tr>
    </tbody></table>
    <p className="visual-note" aria-live="polite">{step < 2 && mode === 0 ? 'A 点已知高程为 100.000 m。第一站从 A 读到转点。' : mode === 0
      ? '转点高程 = 100.000 + 1.500 − 1.000 = 100.500 m。'
      : '以转点高程起算，B 点高程 = 100.500 + 1.200 − 1.700 = 100.000 m。'}</p>
    <details className="course-unit-details"><summary>独立练习 · 换一组观测值</summary>
      <p>A 点高程 80.000 m。第一站后视 1.350 m、前视 0.850 m。第二站从同一转点后视 1.100 m、对 B 前视 1.600 m。</p>
      <NumericReview fields={[['新题转点高程（m）', 80.5, '先核对符号。用 A 的 80.000 加后视 1.350，再减前视 0.850。'], ['新题终点高程（m）', 80, '第二站从共用转点的 80.500 m 起算，再加后视 1.100、减前视 1.600。']]} />
      <Answer prompt="有人第二站从 A 点高程重新算起。问题在哪里？" options={['应从同一转点的高程起算', '应把后视与前视互换']} correct={0} explanation="两次设站用同一个转点传递高程。" />
    </details>
  </>;
  if (id === 'gnss') return <>
    <Choices labels={['只用 A 的距离', '只用 A 与 B', '加入 C 的距离']} value={mode} onChange={setMode} />
    <Sketch title={['目标可能在 A 的距离圆上', '两个距离圆相交于 (3,4) 和 (3,−4)', '加入第三个距离后只有 (3,4) 满足条件'][mode]}>
      <path d="M60 23H307M60 49H307M60 75H307M60 101H307M60 127H307M60 179H307M60 205H307M86 15V228M112 15V228M164 15V228M190 15V228M216 15V228M242 15V228M268 15V228M294 15V228" stroke="#dce4da" />
      <path d="M60 153H307M138 15V228" stroke="#aab8b0" />
      <circle ref={mode === 0 ? newestCircle : undefined} data-r="65" cx="138" cy="153" r="65" className="study-circle" />
      {mode >= 1 && <circle ref={mode === 1 ? newestCircle : undefined} data-r="65" cx="216" cy="153" r="65" className="study-circle alt" />}
      {mode === 2 && <><circle ref={newestCircle} data-r="52" cx="177" cy="49" r="52" className="study-circle third" /><circle cx="177" cy="49" r="3" /><text x="185" y="48">C (3,8)</text></>}
      <circle cx="138" cy="153" r="3" /><text x="108" y="172">A</text>
      <circle cx="216" cy="153" r="3" /><text x="222" y="171">B</text>
      {mode >= 1 && <>
        <circle ref={gnssRing} className="motion-ring" cx="177" cy="101" r="0" />
        <circle cx="177" cy="101" r="5" fill="#245a46" /><text x="187" y="101">(3,4)</text>
        <circle ref={excludedDot} cx="177" cy="205" r="5" fill={mode === 2 ? '#aab8b0' : '#245a46'} />
        <text x="187" y="209">(3,−4){mode === 2 && <tspan ref={excludedTag}> 已排除</tspan>}</text>
      </>}
    </Sketch>
    <p className="visual-note" aria-live="polite">{[
      '只知道 A 到目标的距离 5，整个圆周都是可能位置。',
      '同时满足 A、B 两个距离的点有两个，对应图中两个圆的交点。',
      '上方交点到 C 的距离是 4，下方是 12。第三个距离圆只经过上方交点。',
    ][mode]}</p>
    <details className="course-unit-details"><summary>独立练习 · 将基线移到新坐标</summary>
      <p>已知 A(2,2)、B(8,2)，目标距两点均为 5。候选点为 P(5,6) 与 Q(5,−2)。加入 C(8,10)，观测距离为 5。</p>
      <Answer prompt="哪个候选点满足 C 的距离？" options={['P(5,6)', 'Q(5,−2)']} correct={0} explanation="P 与 C 的横纵坐标差为 3 和 4。Q 与 C 的纵坐标差已经超过 5。" />
      <NumericReview fields={[[ 'P 到 C 的距离', 5, '计算 √(3² + 4²)。' ]]} />
      <p>这是平面距离模型。实际 GNSS 还要解算三维坐标与接收机钟差。</p>
    </details>
  </>;
  if (id === 'database') {
    const rows = [['A', '照明', 3], ['B', '照明', 1], ['C', '座椅', 3]] as const;
    const filtering = lighting || priority;
    const matches = rows.map(([, kind, level]) => {
      const conditions = [...(lighting ? [kind === '照明'] : []), ...(priority ? [level === 3] : [])];
      return conditions.length > 0 && (mode ? conditions.some(Boolean) : conditions.every(Boolean));
    });
    return <>
      {step === 1 && <Choices labels={['只看类别', '只看优先级']} value={Number(!lighting && priority)}
        onChange={value => { setLighting(value === 0); setPriority(value === 1); }} />}
      <fieldset className="study-controls"><legend>启用筛选条件</legend>
        <label><input type="checkbox" checked={lighting} onChange={event => setLighting(event.target.checked)} /> 类别为照明</label>
        <label><input type="checkbox" checked={priority} onChange={event => setPriority(event.target.checked)} /> 优先级为 3</label>
      </fieldset>
      <Choices labels={['AND 同时满足', 'OR 满足其一']} value={mode} onChange={setMode} />
      <div className="visual-explainer">
      <Sketch title={filtering ? `设施位置示意，已选 ${rows.filter((_, i) => matches[i]).map(([id]) => id).join('、') || '无'}` : '设施位置示意，尚未筛选'}>
        <path d="M26 167 Q96 65 181 124 T340 84" fill="none" stroke="#b6c5b5" strokeWidth="10" />
        <circle ref={dbScanRing} className="motion-ring" cx="70" cy="121" r="0" style={{ opacity: 0 }} />
        {rows.map(([id], index) => <g key={id}>
          <circle ref={el => { dbNodes.current[index] = el; }} cx={70 + index * 100} cy={[121, 120, 130][index]} r={matches[index] ? 13 : 8}
            fill={matches[index] ? '#245a46' : '#fff'} stroke="#245a46" strokeWidth="2" />
          <text x={64 + index * 100} y="167">{id}</text>
        </g>)}
      </Sketch>
      <table className="study-table"><thead><tr><th>ID</th><th>类别</th><th>优先级</th><th>筛选结果</th></tr></thead><tbody>{rows.map(([key, kind, level], i) =>
        <tr key={key} ref={el => { dbRows.current[i] = el; }} className={matches[i] ? 'study-active' : ''}><th>{key}</th><td>{kind}</td><td>{level}</td><td>{!filtering ? '待筛选' : matches[i] ? '命中' : '排除'}{lighting && priority
          ? ` · ${kind === '照明' && level === 3 ? '两项满足' : kind === '照明' ? '仅类别满足' : '仅优先级满足'}` : ''}</td></tr>
      )}</tbody></table>
      </div>
      <p role="status">{filtering ? '结果 ID：' + (rows.filter((_, i) => matches[i]).map(([key]) => key).join('、') || '无') : '尚未启用筛选条件'}</p>
    </>;
  }
  if (id === 'development') return <QueryDesign step={step} />;
  if (id === 'web3d') return <TerrainLesson step={step} />;
  if (id === 'software') return <ProjectReview step={step} />;
  return null;
}

function QueryDesign({ step }: { step: number }) {
  const initialFilter = step === 1 ? '饮水点' : '照明';
  const [filter, setFilter] = useObservationChoice(step, initialFilter);
  const [result, setResult] = useObservationChoice<string | null>(step, initialFilter);
  const [failed, setFailed] = useObservationChoice(step, step === 2);
  const [focused, setFocused] = useObservationChoice(step, '');

  const rows = [{ id: 'A', name: '照明', x: 95, y: 105 }, { id: 'B', name: '照明', x: 170, y: 146 }, { id: 'C', name: '座椅', x: 265, y: 90 }];
  const matches = rows.filter(row => row.name === result);
  function run() { setFailed(false); setFocused(''); setResult(filter); }
  return <section className="study-state">
    <div className="study-controls">
      <label>设施类别 <select value={filter} onChange={event => setFilter(event.target.value)}><option>照明</option><option>座椅</option><option>饮水点</option></select></label>
      <button className="button compact" disabled={failed} onClick={run}>查询设施</button>
      <button className="button compact" onClick={() => { setFailed(true); setFocused(''); setResult(null); }}>模拟加载失败</button>
    </div>
    {failed ? <p role="alert">设施数据暂时无法载入。 <button className="button compact" onClick={run}>重试</button></p>
      : result === null ? <p>选择类别并运行查询。</p> : matches.length === 0 ? <p role="status">没有匹配记录，请修改类别后再查询。</p> : <>
        <p role="status">匹配 {matches.length} 个设施。选择一条记录，在示意图上定位。</p>
        <div className="study-controls">{matches.map(row => <button key={row.id} className="button compact" aria-pressed={focused === row.id} onClick={() => setFocused(row.id)}>{row.id} · {row.name}</button>)}</div>
      </>}
    <Sketch title={focused ? '设施位置示意，已突出 ' + focused : '教学设施位置示意'}>
      <path d="M35 183L95 105L170 146L265 90L328 123" fill="none" stroke="#a2ada0" strokeWidth="3" />
      {!failed && matches.map(row => <g key={row.id} data-facility-id={row.id} data-focused={focused === row.id}><circle cx={row.x} cy={row.y} r={focused === row.id ? 10 : 6} fill={focused === row.id ? '#ba682e' : '#245a46'} /><text x={row.x + 13} y={row.y}>{row.id}</text></g>)}
    </Sketch>
    <p className="visual-note">命中时，地图和列表对应同一设施 ID。零结果时可以换条件，加载失败后可以重试。</p>
  </section>;
}

function ProjectReview({ step }: { step: number }) {
  const [review, setReview] = useState(() => lessonEvidence(null));
  const [source, setSource] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const request = useRef(0);
  const inspect = useCallback(async (file: string, label: string) => {
    const token = ++request.current;
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/data/' + file);
      if (!response.ok) throw new Error();
      const project = parseProject(await response.text());
      if (token !== request.current) return;
      if (!project) throw new Error();
      setReview(lessonEvidence(project));
      setSource(label);
      setError('');
    } catch {
      if (token === request.current) setError('无法读取这个工程。请使用 RustGIS 导出的有效工程文件。');
    } finally {
      if (token === request.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    void inspect(step === 2 ? 'aed-review-exercise.rgis' : 'aed-review-complete.rgis',
      step === 2 ? '待复核工程' : '完整对照工程');
    return () => { request.current++; };
  }, [inspect, step]);
  const flowDot = useRef<SVGGElement>(null);
  const flowRing = useRef<SVGCircleElement>(null);
  const clipTrail = useRef<SVGPathElement>(null);
  const missingCross = useRef<SVGGElement>(null);
  useMotionScript(async ({ tween, wait }) => {
    if (loading || error) return;
    const dot = flowDot.current, ring = flowRing.current, trail = clipTrail.current, cross = missingCross.current;
    if (!dot || !ring) return;
    const move = async (x0: number, y0: number, x1: number, y1: number, ms: number) => {
      dot.style.opacity = '1';
      await tween(ms, t => {
        const k = ease.inOut(t);
        dot.setAttribute('transform', `translate(${(x0 + (x1 - x0) * k).toFixed(1)} ${(y0 + (y1 - y0) * k).toFixed(1)})`);
      });
    };
    const pulseAt = async (cx: number, cy: number, color: string) => {
      ring.setAttribute('cx', String(cx)); ring.setAttribute('cy', String(cy));
      ring.style.stroke = color;
      await tween(420, t => {
        ring.setAttribute('r', (12 + t * 22).toFixed(1));
        ring.style.opacity = String(0.75 * (1 - t));
      });
      ring.style.opacity = '0';
    };
    if (cross) { cross.style.opacity = '0'; cross.setAttribute('transform', 'translate(238 115) scale(0)'); }
    if (trail && review.clip) {
      const len = trail.getTotalLength?.() || 1;
      trail.style.strokeDasharray = String(len);
      trail.style.strokeDashoffset = String(len);
    }
    // Stage 1: AED point -> 300 m Buffer
    await move(65, 115, 153, 115, 520);
    await pulseAt(175, 115, '#457359');
    // Stage 2: Campus trails enter buffer
    await move(175, 75, 175, 93, 280);
    await wait(80);
    // Stage 3: Buffer -> Clipped trail (or stall with missing-output marker)
    if (review.clip) {
      await move(197, 115, 278, 115, 520);
      dot.style.opacity = '0';
      if (trail) {
        const len = trail.getTotalLength?.() || 1;
        await tween(480, t => { trail.style.strokeDashoffset = String(len * (1 - ease.out(t))); });
      }
      await pulseAt(302, 115, '#245a46');
    } else {
      await move(197, 115, 238, 115, 420);
      dot.style.opacity = '0';
      if (cross) {
        cross.style.opacity = '1';
        await tween(360, t => {
          cross.setAttribute('transform', `translate(238 115) scale(${Math.max(0, ease.back(t)).toFixed(2)})`);
        });
      }
      await pulseAt(238, 115, '#a34930');
    }
  }, [loading, error, review.clip, source]);
  return <>
    <div className="study-controls">
      {[{ file: 'aed-review-exercise.rgis', label: '待复核工程' }, { file: 'aed-review-complete.rgis', label: '完整对照工程' }].map(({ file, label }) =>
        <button key={file} className="button compact" aria-pressed={source === label} onClick={() => void inspect(file, label)}>{label}</button>)}
    </div>
    <p role="status">{loading ? '正在读取工程…' : error ? '请选择另一份工程' : `复核来源 · ${source}`}</p>
    {!loading && !error && <Sketch title={review.clip ? '教学 AED 生成缓冲区，缓冲区与步道生成裁剪步道' : '教学 AED 生成缓冲区，裁剪步道待生成'}>
      <path d="M65 115H162M189 115H286M175 75V93" stroke="#7b9781" strokeWidth="3" />
      <text x="133" y="67">校园步道</text>
      <circle cx="55" cy="115" r="10" fill="#a34930" /><circle cx="175" cy="115" r="22" fill="#d1e5d3" stroke="#457359" />
      <path ref={clipTrail} d="M278 128L302 102L325 120" fill="none" stroke={review.clip ? '#245a46' : '#aeb9b0'} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle ref={flowRing} className="motion-ring" cx="175" cy="115" r="0" style={{ opacity: 0 }} />
      <g ref={flowDot} className="motion-walker" transform="translate(65 115)" style={{ opacity: 0 }}><circle r="9" /><circle r="4.5" /></g>
      {!review.clip && <g ref={missingCross} className="motion-missing" transform="translate(238 115)">
        <circle r="9" fill="#fdf2ef" stroke="#a34930" strokeWidth="1.8" />
        <path d="M-4 -4L4 4M4 -4L-4 4" stroke="#a34930" strokeWidth="2.2" strokeLinecap="round" />
      </g>}
      <text x="28" y="158">教学 AED</text><text x="127" y="158">300 米缓冲区</text>
      <text x="267" y="158">{review.clip ? '裁剪步道' : '待生成步道'}</text>
    </Sketch>}
    {error && <p role="alert">{error}</p>}
    {!loading && !error && <table className="study-table">
      <caption>操作记录与输出图层</caption>
      <thead><tr><th scope="col">核查项</th><th scope="col">工程证据</th></tr></thead>
      <tbody>
        <tr><th scope="row">Buffer · {LAYERS.aed}</th><td>{review.buffer ? `300 米 → ${review.buffer}` : '缺少符合要求的 300 米缓冲输出'}</td></tr>
        <tr><th scope="row">Clip · {LAYERS.paths}</th><td>{review.clipOutput ? `边界 ${review.buffer} → ${review.clipOutput}` : '缺少使用该缓冲边界生成的裁剪步道'}</td></tr>
      </tbody>
    </table>}
    <p className="visual-note">复核交付时，查看数据来源、300 米缓冲参数和裁剪输出。沿步道的可达范围还要结合路网连接与通行条件。</p>
  </>;
}

function NumericReview({ fields }: { fields: [string, number, string][] }) {
  const [values, setValues] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  return <div className="study-answer">
    {fields.map(([label], index) => <label key={label}>{label} <input type="number" step="any"
      value={values[index] ?? ''} onChange={event => {
        const next = [...values]; next[index] = event.target.value; setValues(next); setChecked(false);
      }} /></label>)}
    <button className="button compact" disabled={!fields.every((_, i) => values[i]?.trim())} onClick={() => setChecked(true)}>核对计算</button>
    {checked && <ul aria-live="polite">{fields.map(([label, target, hint], i) =>
      <li key={label}>{label} · {Math.abs(Number(values[i]) - target) < 0.0005 ? '正确' : hint}</li>)}</ul>}
  </div>;
}

// Each route is a list of roads: a sketch polyline plus its real walking distance.
// Pixel lengths are not to scale (C→D bends), so the odometer interpolates per road.
export type Road = { points: number[][]; metres: number };
export const openRoute = { d: 'M80 180H240V60', roads: [{ points: [[80, 180], [240, 180]], metres: 40 }, { points: [[240, 180], [240, 60]], metres: 30 }] };
export const detourRoute = { d: 'M80 180V60L119 39L170 31L240 60', roads: [{ points: [[80, 180], [80, 60]], metres: 30 }, { points: [[80, 60], [119, 39], [170, 31], [240, 60]], metres: 60 }] };

const roadPixels = ({ points }: Road) => points.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - points[i][0], y - points[i][1]), 0);

/** Metres walked after travelling `fraction` of the drawn route. */
export function metresAlong(roads: Road[], fraction: number) {
  const px = roads.map(roadPixels);
  let left = Math.max(0, Math.min(1, fraction)) * px.reduce((a, b) => a + b, 0);
  let metres = 0;
  roads.forEach((road, i) => { const used = Math.min(left, px[i]); metres += road.metres * used / px[i]; left -= used; });
  return metres;
}

function NetworkPractice({ step }: { step: number }) {
  const [closed, setClosed] = useObservationChoice(step, step >= 1);
  const showRoute = step !== 1 || !closed;
  const route = closed ? detourRoute : openRoute;
  const total = route.roads.reduce((sum, road) => sum + road.metres, 0);
  const routePath = useRef<SVGPathElement>(null);
  const walker = useRef<SVGGElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  const odometer = useRef<SVGTextElement>(null);
  const closure = useRef<SVGPathElement>(null);

  // Draw the route, send a walker along it, then pulse the arrival.
  // Only flash the closed segment when showing the closure step (no 900ms delay before detour).
  useMotionScript(async ({ tween, wait }) => {
    const path = routePath.current, dot = walker.current, pulse = ring.current, text = odometer.current, cut = closure.current;
    if (cut && closed && !showRoute) {
      await tween(750, t => { cut.style.opacity = String(0.35 + 0.65 * Math.abs(Math.cos(t * Math.PI * 2))); });
    }
    if (cut) cut.style.opacity = '1';
    if (!path || !dot || !text) return;
    const length = path.getTotalLength?.() || 1;
    path.style.strokeDasharray = String(length); path.style.strokeDashoffset = String(length);
    dot.style.opacity = '0'; pulse?.setAttribute('r', '0');
    text.textContent = `已走 0 / ${total} m`;
    await tween(650, t => { path.style.strokeDashoffset = String(length * (1 - ease.inOut(t))); });
    dot.style.opacity = '1';
    await tween(1800, t => {
      const f = ease.inOut(t), { x, y } = pointAt(path, f);
      dot.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      text.textContent = `已走 ${Math.round(metresAlong(route.roads, f))} / ${total} m`;
    });
    await wait(80);
    if (pulse) await tween(700, t => { pulse.setAttribute('r', String(8 + t * 26)); pulse.style.opacity = String(0.7 * (1 - t)); });
  }, [closed, showRoute]);

  return <section className="study-state">
    <p>A 到 D 的直线距离为 50 米。B、C 是两个可经过的路口，图中数字表示实际通行距离。C 到 D 的道路有弯折。</p>
    <label><input type="checkbox" checked={closed} onChange={event => setClosed(event.target.checked)} /> 关闭 B 到 D</label>
    <Sketch title={closed ? 'B 到 D 已关闭，可走 A 到 C 到 D' : '两条路线，经过 B 或经过 C'}>
      <path d="M80 180H240M80 180V60M80 60L119 39L170 31L240 60" fill="none" stroke="#5c7061" strokeWidth="3" />
      <path ref={closure} d="M240 180V60" fill="none" stroke={closed ? '#9b4837' : '#5c7061'} strokeWidth="3" strokeDasharray={closed ? '6 5' : undefined} />
      {showRoute && <path ref={routePath} key={route.d} d={route.d} fill="none" stroke="#22784c" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />}
      <path d="M80 180L240 60" fill="none" stroke="#909a94" strokeDasharray="3 6" />
      <text x="63" y="202">A</text><text x="244" y="202">B</text><text x="63" y="58">C</text><text x="249" y="58">D</text>
      <text x="133" y="203">40 m</text><text x="35" y="125">30 m</text><text x="147" y="24">60 m</text>
      <text x="251" y="127">{closed ? '关闭' : '30 m'}</text>
      {showRoute && <>
        <circle ref={ring} className="motion-ring" cx="240" cy="60" r="0" />
        <g ref={walker} className="motion-walker" transform="translate(80 180)" style={{ opacity: 0 }}><circle r="11" /><circle r="5" /></g>
        <text ref={odometer} className="motion-odometer" x="250" y="230">已走 0 / {total} m</text>
      </>}
    </Sketch>
    <details key={closed ? 'route-closed' : 'route-open'}><summary>查看可走路线</summary><p>{closed ? 'A → C → D（30 + 60 米）' : 'A → B → D（40 + 30 米），或 A → C → D（30 + 60 米）'}</p></details>
    <details className="course-unit-details"><summary>独立练习 · 计算最短距离</summary>
      <NumericReview key={String(closed)} fields={[[ '当前最短步行距离（米）', closed ? 90 : 70, '只使用开放道路，把每一段的长度相加。' ]]} />
    </details>
  </section>;
}

export function ClipReview({ step }: { step: number }) {
  const [sample, setSample] = useState<ReturnType<typeof pathsInBuffer>['features'][number] | null>(null);
  const [failed, setFailed] = useState(false);
  const [showResult, setShowResult] = useObservationChoice(step, step >= 2);
  const [zoom, setZoom] = useObservationChoice(step, step === 2);
  const [showBuffer, setShowBuffer] = useObservationChoice(step, step >= 1);
  const svgRef = useRef<SVGSVGElement>(null);
  const clippedRef = useRef<SVGPolylineElement>(null);
  const cutRingRef = useRef<SVGCircleElement>(null);
  const currentBox = useRef<ViewBox>([0, 0, 360, 245]);

  useEffect(() => {
    let active = true;
    loadCampus().then(campus => {
      const segment = pathsInBuffer(campus).features.find(item => {
        const [start, end] = item.geometry.coordinates;
        const [a, b] = item.properties.original;
        return Math.hypot(start[0] - a[0], start[1] - a[1]) > 1e-8 || Math.hypot(end[0] - b[0], end[1] - b[1]) > 1e-8;
      });
      if (!active) return;
      if (segment) setSample(segment);
      else setFailed(true);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);

  const xScale = 111195 * Math.cos(CENTER[1] * Math.PI / 180);
  const metres = ([x, y]: number[]) => [(x - CENTER[0]) * xScale, (y - CENTER[1]) * 111195];
  const original = sample ? sample.properties.original.map(metres) : [];
  const scale = sample ? Math.min(0.23, 315 / Math.max(1, ...original.map(([x]) => Math.abs(x))) / 2, 190 / Math.max(1, ...original.map(([, y]) => Math.abs(y))) / 2) : 0.2;
  const result = sample ? sample.geometry.coordinates.map(metres) : [];
  const cut = sample ? result.find(([x, y], index) => Math.hypot(x - original[index][0], y - original[index][1]) > 1e-6)! : [0, 0];
  const [cutX, cutY] = [180 + cut[0] * scale, 120 - cut[1] * scale];
  const fullBox: ViewBox = [0, 0, 360, 245];
  const cutBox: ViewBox = [cutX - 24, cutY - 16.33, 48, 32.66];

  // Smooth SVG viewBox camera zoom onto the cut point (replaces the separate zoomed SVG).
  useMotionScript(async ({ token, clock }) => {
    const svg = svgRef.current;
    if (!sample || !svg) return;
    const target = zoom ? cutBox : fullBox;
    const parsed = (svg.getAttribute('viewBox') ?? '').split(/\s+/).map(Number);
    const from: ViewBox = parsed.length === 4 && parsed.every(Number.isFinite) ? parsed as ViewBox : currentBox.current;
    if (from.every((v, i) => Math.abs(v - target[i]) < 0.01)) {
      svg.setAttribute('viewBox', target.map(v => v.toFixed(2)).join(' '));
      currentBox.current = target;
      return;
    }
    await tweenViewBox(svg, from, target, 720, token, clock);
    if (!token.cancelled) currentBox.current = target;
  }, [Boolean(sample), zoom]);

  // Draw the clipped green trail and pulse the cut point when clipping is shown.
  useMotionScript(async ({ tween }) => {
    if (!sample || !showResult) return;
    const line = clippedRef.current, ring = cutRingRef.current;
    if (line) {
      // With non-scaling-stroke, dash units are screen pixels; scale length on zoom and clear after draw.
      const len = (line.getTotalLength?.() || 1) * (zoom ? 8 : 1);
      line.style.strokeDasharray = String(len);
      line.style.strokeDashoffset = String(len);
      await tween(620, t => { line.style.strokeDashoffset = String(len * (1 - ease.out(t))); });
      line.style.strokeDasharray = '';
      line.style.strokeDashoffset = '';
    }
    if (ring) {
      const baseR = zoom ? 1.2 : 5;
      const spread = zoom ? 4.5 : 18;
      await tween(520, t => {
        ring.setAttribute('r', (baseR + t * spread).toFixed(2));
        ring.style.opacity = String(0.8 * (1 - t));
      });
      ring.style.opacity = '0';
    }
  }, [Boolean(sample), showResult, zoom]);

  if (!sample) return <p>{failed ? '无法载入跨边界步道，请刷新重试。' : '正在加载核查步道…'}</p>;
  const polyline = (points: number[][]) => points.map(([x, y]) => `${180 + x * scale},${120 - y * scale}`).join(' ');
  const label = zoom
    ? '裁剪切点的局部放大图'
    : showResult ? '绿色部分保留，灰线延伸出边界' : '原始步道线段与缓冲边界';
  return <section className="study-state">
    <p>{sample.properties.name || '校园步道'} · 灰线为原始线段，红点为教学 AED。</p>
    <div className="clip-controls">
      <Choices labels={['裁剪前', '裁剪后']} value={Number(showResult)} onChange={value => { setShowResult(value === 1); setShowBuffer(true); }} />
      <Choices labels={['全景视野', '放大步道与边界交接处']} value={Number(zoom)} onChange={value => { setZoom(value === 1); setShowBuffer(true); }} />
    </div>
    <svg ref={svgRef} className="study-sketch" viewBox="0 0 360 245" data-camera={zoom ? 'cut' : 'full'} role="img" aria-label={label}>
      {showBuffer && <circle cx="180" cy="120" r={300 * scale} fill="#e6eee4" stroke="#4b7560" strokeWidth="1.8" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />}
      <circle cx="180" cy="120" r="3" fill="#a34930" />
      <polyline points={polyline(original)} fill="none" stroke="#737b77" strokeWidth="4" vectorEffect="non-scaling-stroke" />
      {showResult && <>
        <polyline ref={clippedRef} points={polyline(result)} fill="none" stroke="#24704b" strokeWidth="6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        <circle ref={cutRingRef} className="motion-ring" cx={cutX} cy={cutY} r="0" vectorEffect="non-scaling-stroke" style={{ stroke: '#a34930', opacity: 0 }} />
        <circle cx={cutX} cy={cutY} r={zoom ? 1.1 : 5} fill="#fff" stroke="#a34930" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </>}
    </svg>
    <p className="visual-note" aria-live="polite">{showResult
      ? '绿色线段位于 300 米直线缓冲范围内。沿路步行的距离还要看步道如何连接、从哪里进入，以及各段是否开放通行。'
      : showBuffer ? '灰线跨过缓冲边界。切换到裁剪后，看看这条步道在哪儿被切断。' : '先沿灰线观察原始步道的位置。'}</p>
  </section>;
}

const playbackLessons = new Set(['gnss', 'database', 'software']);

export function CourseTask({ id, practice }: { id: string; practice?: string }) {
  const lesson = conceptLessons[id];
  if (!lesson) return null;
  return <article><h2>{lesson.question}</h2>
    <ConceptGuide steps={lesson.steps} practice={practice} playback={playbackLessons.has(id)}>{step => <TaskVisual id={id} step={step} />}</ConceptGuide>
    {id === 'web3d' && <section className="network-lesson">
      <h2>道路关闭后怎样绕行？</h2>
      <ConceptGuide steps={networkSteps} playback>{step => <NetworkPractice step={step} />}</ConceptGuide>
    </section>}
  </article>;
}

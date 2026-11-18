import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { AED_PROJECT_KEY, CENTER, loadCampus, lessonEvidence, parseProject } from './campus';
import { pathsInBuffer } from './lesson-scenes';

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

const inspectionFile = '/data/author-exercises/riverside-inspection/inspection-sites.geojson';
type InspectionSite = { id: string; properties: { name: string; issue: string; priority: number } };
function InspectionTask() {
  const [sites, setSites] = useState<InspectionSite[]>([]);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [transfer, setTransfer] = useState(false);
  const changeCondition = () => { setTransfer(!transfer); setSelected([]); setChecked(false); };
  useEffect(() => {
    const controller = new AbortController();
    fetch(inspectionFile, { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error();
      return response.json() as Promise<{ features: InspectionSite[] }>;
    }).then(data => setSites(data.features)).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [attempt]);
  const expected = sites.filter(site => (transfer ? site.properties.priority >= 2 && site.properties.issue !== '无异常' : site.properties.priority === 3 && site.properties.issue === '护栏松动'));
  const exact = expected.length === selected.length && expected.every(site => selected.includes(site.id));
  return <section className="study-state">
    <h3>用巡检数据验证</h3>
    <button className="button compact" aria-pressed={transfer} onClick={changeCondition}>换一道筛选题</button>
    <p>{transfer ? "筛选 priority >= 2 AND issue != '无异常'，提交设施 ID。" : '从巡检 GeoJSON 中选出优先级为 3 且问题是护栏松动的记录，提交设施 ID。'}</p>
    {error ? <p role="alert">巡检数据加载失败。<button type="button" className="button compact" onClick={() => { setError(false); setAttempt(value => value + 1); }}>重试</button></p> :
      !sites.length ? <p role="status">正在加载巡检数据…</p> :
      <fieldset className="study-answer"><legend>需要优先处理的设施</legend>
        {sites.map(({ id, properties }) => <label key={id}><input type="checkbox" checked={selected.includes(id)} onChange={event => {
          setSelected(event.target.checked ? [...selected, id] : selected.filter(value => value !== id));
          setChecked(false);
        }} /> {id} · {properties.name} · {properties.issue} · 优先级 {properties.priority}</label>)}
        <button type="button" className="button compact" onClick={() => setChecked(true)}>核对设施 ID</button>
        {checked && <p role="status">{exact ? '对象核对通过。两项条件均满足。' : selected.length === expected.length ? '数量正确，但设施 ID 不匹配。逐条核对优先级与问题。' : '选中的对象数量不匹配。逐条核对两项条件。'}</p>}
      </fieldset>}
    {transfer && checked && exact && <p>东侧休息区（site-3）的优先级为 1，问题字段为「无异常」。两项条件都未满足。</p>}
    <p><a href={inspectionFile} download>下载巡检 GeoJSON</a> · <a href="#/database/lab">在 RustGIS 中复现原题（电脑）→</a></p>
  </section>;
}

const imageRegions = [
  { id: 'A', x: 28.5, y: 68 },
  { id: 'B', x: 88, y: 59.5 },
  { id: 'C', x: 19, y: 27 },
];
function ImageMarking({ mode, children }: { mode: 'true' | 'false'; children: ReactNode }) {
  const [task, setTask] = useState<'field' | 'gap'>('field');
  const [fields, setFields] = useState({ true: '', false: '' });
  const [gap, setGap] = useState('');
  const [checked, setChecked] = useState(false);
  useEffect(() => setChecked(false), [mode]);
  const current = task === 'field' ? fields[mode] : gap;
  function mark(region: string) {
    if (task === 'field') setFields({ ...fields, [mode]: region });
    else setGap(region);
    setChecked(false);
  }
  return <>
    <div className="study-controls" role="group" aria-label="影像标记任务">
      <button className="button compact" aria-pressed={task === 'field'} onClick={() => { setTask('field'); setChecked(false); }}>标记同一田块</button>
      <button className="button compact" aria-pressed={task === 'gap'} onClick={() => { setTask('gap'); setChecked(false); }}>标记缺失条带</button>
    </div>
    <div className="visual-explainer">
    <figure className="crop-frame">
      <img src={'/data/landsat/landsat7-davis-' + mode + '-colour-2004.png'} width="400" height="400"
        alt="Davis 农田与城区，图上提供三个可用键盘选择的字母位置" />
      <span aria-hidden="true" />
      {imageRegions.map(region => <button key={region.id} type="button" className="image-region"
        style={{left: region.x + '%', top: region.y + '%'}} aria-label={'标记区域 ' + region.id}
        aria-pressed={current === region.id} onClick={() => mark(region.id)}>{region.id}</button>)}
    </figure>
    <div className="visual-note">{children}</div>
    </div>
    <p>{task === 'field' ? '在真彩色、假彩色各标记一次白框田块。' : '选择一个落在影像缺失条带上的位置。'}
      {' '}{task === 'field' ? `真彩色 ${fields.true || '待选'} · 假彩色 ${fields.false || '待选'}` : gap || '待选'}</p>
    <button className="button compact" disabled={task === 'field' ? !fields.true || !fields.false : !gap}
      onClick={() => setChecked(true)}>核对影像标记</button>
    {checked && <p role="status">{task === 'field'
      ? fields.true === 'A' && fields.false === 'A' ? '正确。两幅图的田块位置一致。' : '请在两幅影像中重新追踪白框。'
      : gap === 'B' ? '正确。B 处的暗条带横穿不同地物，属于扫描缺失。' : '请寻找连续穿过不同地物的细暗线。'}</p>}
  </>;
}

function RemoteTask() {
  const [mode, setMode] = useState<'true' | 'false'>('true');
  return <article><h2>同一块田，为什么换了颜色？</h2>
    <p>找到白框里的田块，切换两种组合，观察它的颜色。再沿右边缘找一条穿过不同地物的黑色斜纹。</p>
    <div className="band-switch" role="group" aria-label="影像波段组合">{(['true', 'false'] as const).map(value =>
      <button className="button compact" key={value} aria-pressed={mode === value} onClick={() => setMode(value)}>{value === 'true' ? '真彩色 3/2/1' : '假彩色 4/3/2'}</button>)}</div>
    <ImageMarking mode={mode}>
      <div aria-live="polite">
        <p className="band-key"><strong>{mode === 'true' ? '红光（波段 3） → 红通道' : '近红外（波段 4） → 红通道'}</strong></p>
        <p>{mode === 'true'
          ? '红、绿、蓝光分别接入屏幕的红、绿、蓝通道，白框里的田块呈绿色。'
          : '植被的近红外反射较强。把近红外接入屏幕的红通道后，白框里的同一块田呈红色。'}</p>
      </div>
      <p>右侧重复的黑色斜纹是扫描缺失。判读地物时应标为缺失并跳过。</p>
    </ImageMarking>
    <p>USGS Landsat 7 ETM+ · Davis · 2004-05-01 · 30 米。<a href="/data/landsat/source.json">数据来源与处理说明</a></p>
    <details><summary>可选电脑实操 · 在空白工作台换波段</summary><p>下载 TIFF，打开空白工作台，把文件拖入地图。选中图层，在 Style → Band Combination 中分别指定 Red、Green、Blue。先设为 3、2、1，再改为 4、3、2。每次在左侧图例核对三个 Band 编号。</p><a href="/data/landsat/davis-multiband-2004.tif" download>下载四波段 TIFF</a> · <a href="/rustgis/index.html?embed&amp;lang=en&amp;webgl" target="_blank" rel="noreferrer">打开空白工作台</a></details>
  </article>;
}

const exercises: Record<string, [string,string,string]> = {
  survey: ['计算两站高程','A 点高程是 100.000 m。切换两次设站，看看如何通过同一转点把高程传到 B。','转点 = 100.000 + 1.500 − 1.000 = 100.500 m。B = 100.500 + 1.200 − 1.700 = 100.000 m。中央尺落在同一块石上，连接两站。'],
  gnss: ['用第三个距离确定位置','A(0,0)、B(6,0) 到目标的距离均为 5。加入 C(3,8) 到目标的距离 4，看看第三个圆排除了哪个交点。','前两个圆交于 (3,4) 和 (3,−4)。它们到 C 的距离分别是 4 和 12，因此选 (3,4)。真实定位还要求解接收机时钟误差。'],
  database: ['AND 与 OR 怎样改变巡检名单？', '用「类别为照明」和「优先级为 3」筛选同一张设施表。', ''],
  development: ['设计设施查询流程','为校园设施查询写出输入字段、筛选条件、结果呈现方式，并分别设计零结果和数据未加载时的提示。','核对：字段能支持条件，列表与地图指向相同对象。零结果允许修改筛选，加载失败提供重试。可用一条命中和一条未命中的记录验证。'],
  software: ['复查校园分析成果','打开校园 AED 案例，依次核对缓冲输入、半径、裁剪输入和输出。回到此处说明输出能回答什么。','教学 AED 点生成 300 米缓冲区，以它裁剪校园步道，得到直线距离范围内的步道路段。步行可达时间还需要路网和通行条件。'],
  web3d: ['辨认坡向','教学平面坡上，从西向东每走 10 米高程降低 1 米，南北方向高程不变。最陡下降朝哪里？若整块地等高呢？','下降方向朝东，高差与水平距离之比为 1/10。等高平地没有唯一的最陡下降方向。']
};
function Choices({ labels, value, onChange }: { labels: string[]; value: number; onChange: (value: number) => void }) {
  return <div className="study-controls" role="group" aria-label="切换观察条件">{labels.map((label, i) =>
    <button key={label} type="button" className="button compact" aria-pressed={value === i} onClick={() => onChange(i)}>{label}</button>
  )}</div>;
}

function Sketch({ title, children }: { title: string; children: ReactNode }) {
  return <svg className="study-sketch" viewBox="0 0 360 245" role="img" aria-label={title}>{children}</svg>;
}

function TaskVisual({ id }: { id: string }) {
  const [mode, setMode] = useState(0);
  const [lighting, setLighting] = useState(true);
  const [priority, setPriority] = useState(true);
  if (id === 'survey') return <>
    <Choices labels={['第一站 A → 转点', '第二站 转点 → B']} value={mode} onChange={setMode} />
    <table className="study-table"><caption>两次设站共用同一个转点</caption><thead><tr><th>设站</th><th>后视</th><th>前视</th></tr></thead><tbody>
      <tr className={mode === 0 ? 'study-active' : ''}><th>第一站</th><td>A · 1.500 m</td><td>转点 · 1.000 m</td></tr>
      <tr className={mode === 1 ? 'study-active' : ''}><th>第二站</th><td>转点 · 1.200 m</td><td>B · 1.700 m</td></tr>
    </tbody></table>
    <p className="visual-note" aria-live="polite">{mode === 0
      ? '转点高程 = 100.000 + 1.500 − 1.000 = 100.500 m。'
      : '以转点高程起算，B 点高程 = 100.500 + 1.200 − 1.700 = 100.000 m。'}</p>
    <details className="course-unit-details"><summary>独立练习 · 换一组观测值</summary>
      <p>A 点高程 80.000 m。第一站后视 1.350 m、前视 0.850 m。第二站从同一转点后视 1.100 m、对 B 前视 1.600 m。</p>
      <NumericReview fields={[['新题转点高程（m）', 80.5, '用 80.000 加后视、减前视。'], ['新题终点高程（m）', 80, '第二站起算高程是转点的 80.500 m。']]} />
      <Answer prompt="有人第二站从 A 点高程重新算起。问题在哪里？" options={['应从同一转点的高程起算', '应把后视与前视互换']} correct={0} explanation="两次设站用同一个转点传递高程。" />
    </details>
  </>;
  if (id === 'gnss') return <>
    <Choices labels={['只用 A 与 B', '加入 C 的距离']} value={mode} onChange={setMode} />
    <Sketch title={mode ? '加入第三个距离后只有 (3,4) 满足条件' : '两个距离圆相交于 (3,4) 和 (3,−4)'}>
      <path d="M60 23H307M60 49H307M60 75H307M60 101H307M60 127H307M60 179H307M60 205H307M86 15V228M112 15V228M164 15V228M190 15V228M216 15V228M242 15V228M268 15V228M294 15V228" stroke="#dce4da" />
      <path d="M60 153H307M138 15V228" stroke="#aab8b0" />
      <circle cx="138" cy="153" r="65" className="study-circle" />
      <circle cx="216" cy="153" r="65" className="study-circle alt" />
      {mode === 1 && <><circle cx="177" cy="49" r="52" className="study-circle third" /><circle cx="177" cy="49" r="3" /><text x="185" y="48">C (3,8)</text></>}
      <circle cx="138" cy="153" r="3" /><text x="108" y="172">A</text>
      <circle cx="216" cy="153" r="3" /><text x="222" y="171">B</text>
      <circle cx="177" cy="101" r="5" fill="#245a46" /><text x="187" y="101">(3,4)</text>
      <circle cx="177" cy="205" r="5" fill={mode ? '#aab8b0' : '#245a46'} /><text x="187" y="209">(3,−4){mode ? ' 已排除' : ''}</text>
    </Sketch>
    <p className="visual-note" aria-live="polite">{mode
      ? '上方交点到 C 的距离是 4，下方是 12。第三个距离圆只经过上方交点。'
      : '同时满足 A、B 两个距离的点有两个，对应图中两个圆的交点。'}</p>
    <details className="course-unit-details"><summary>独立练习 · 将基线移到新坐标</summary>
      <p>已知 A(2,2)、B(8,2)，目标距两点均为 5。候选点为 P(5,6) 与 Q(5,−2)。加入 C(8,10)，观测距离为 5。</p>
      <Answer prompt="哪个候选点满足 C 的距离？" options={['P(5,6)', 'Q(5,−2)']} correct={0} explanation="P 与 C 的横纵坐标差为 3 和 4。Q 与 C 的纵坐标差已经超过 5。" />
      <NumericReview fields={[[ 'P 到 C 的距离', 5, '计算 √(3² + 4²)。' ]]} />
      <p>这是平面距离模型。实际 GNSS 还要解算三维坐标与接收机钟差。</p>
    </details>
  </>;
  if (id === 'database') {
    const rows = [['A', '照明', 3], ['B', '照明', 1], ['C', '座椅', 3]] as const;
    const matches = rows.map(([, kind, level]) => {
      const conditions = [...(lighting ? [kind === '照明'] : []), ...(priority ? [level === 3] : [])];
      return !conditions.length || (mode ? conditions.some(Boolean) : conditions.every(Boolean));
    });
    return <>
      <fieldset className="study-controls"><legend>启用筛选条件</legend>
        <label><input type="checkbox" checked={lighting} onChange={event => setLighting(event.target.checked)} /> 类别为照明</label>
        <label><input type="checkbox" checked={priority} onChange={event => setPriority(event.target.checked)} /> 优先级为 3</label>
      </fieldset>
      <Choices labels={['AND 同时满足', 'OR 满足其一']} value={mode} onChange={setMode} />
      <table className="study-table"><thead><tr><th>ID</th><th>类别</th><th>优先级</th><th>筛选结果</th></tr></thead><tbody>{rows.map(([key, kind, level], i) =>
        <tr key={key} className={matches[i] ? 'study-active' : ''}><th>{key}</th><td>{kind}</td><td>{level}</td><td>{matches[i] ? '命中' : '排除'}{lighting && priority
          ? ` · ${kind === '照明' && level === 3 ? '两项满足' : kind === '照明' ? '仅类别满足' : '仅优先级满足'}` : ''}</td></tr>
      )}</tbody></table>
      <p role="status">结果 ID：{rows.filter((_, i) => matches[i]).map(([key]) => key).join('、') || '无'}</p>
      <details className="course-unit-details">
        <summary>独立练习 · 筛选真实巡检记录</summary>
        <InspectionTask />
      </details>
    </>;
  }
  if (id === 'development') return <QueryDesign />;
  if (id === 'web3d') {
    const heights = [[101, 100, 99], [100, 100, 100], [99, 100, 101]][mode];
    return <>
      <Choices labels={['向东下降', '水平地面', '向西下降']} value={mode} onChange={setMode} />
      <table className="study-table"><caption>高程（米） · 相邻测点相距 10 米</caption>
        <thead><tr><th>方向</th><th>西</th><th>中</th><th>东</th></tr></thead>
        <tbody>{['北侧', '中间', '南侧'].map(label => <tr key={label}><th>{label}</th>{heights.map((height, index) => <td key={index}>{height}</td>)}</tr>)}</tbody>
      </table>
      <Answer key={mode} prompt="从中央测点看，哪句话同时说对了方向与证据？"
        options={['向东，每 10 米下降 1 米', '等高，坡向不唯一', '向西，每 10 米下降 1 米']} correct={mode}
        explanation="比较相邻格点的高差与 10 米间距，再检查南北方向是否有变化。" />
      <NetworkPractice />
    </>;
  }
  if (id === 'software') return <ProjectReview />;
  return null;
}

function QueryDesign() {
  const [filter, setFilter] = useState('照明');
  const [result, setResult] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [focused, setFocused] = useState('');
  const rows = [{ id: 'A', name: '照明', x: 95, y: 105 }, { id: 'B', name: '照明', x: 170, y: 146 }, { id: 'C', name: '座椅', x: 265, y: 90 }];
  const matches = rows.filter(row => row.name === result);
  function run() { setFailed(false); setFocused(''); setResult(filter); }
  return <section className="study-state">
    <div className="study-controls">
      <label>设施类别 <select value={filter} onChange={event => setFilter(event.target.value)}><option>照明</option><option>座椅</option><option>饮水点</option></select></label>
      <button className="button compact" onClick={run}>查询设施</button>
      <button className="button compact" onClick={() => { setFailed(true); setFocused(''); }}>模拟加载失败</button>
    </div>
    {failed ? <p>设施数据暂时无法载入。 <button className="button compact" onClick={run}>重试</button></p>
      : result === null ? <p>选择类别并运行查询。</p> : matches.length === 0 ? <p role="status">没有匹配记录，请修改类别后再查询。</p> : <>
        <p role="status">匹配 {matches.length} 个设施。选择一条记录，在示意图上定位。</p>
        <div className="study-controls">{matches.map(row => <button key={row.id} className="button compact" aria-pressed={focused === row.id} onClick={() => setFocused(row.id)}>{row.id} · {row.name}</button>)}</div>
        <Sketch title={focused ? '设施位置示意，已突出 ' + focused : '教学设施位置示意'}>
          <path d="M35 183L95 105L170 146L265 90L328 123" fill="none" stroke="#a2ada0" strokeWidth="3" />
          {matches.map(row => <g key={row.id}><circle cx={row.x} cy={row.y} r={focused === row.id ? 10 : 6} fill={focused === row.id ? '#ba682e' : '#245a46'} /><text x={row.x + 13} y={row.y}>{row.id}</text></g>)}
        </Sketch>
      </>}
    <p className="visual-note">命中时，地图和列表对应同一设施 ID。零结果时可以换条件，加载失败后可以重试。</p>
  </section>;
}

function ProjectReview() {
  const [review, setReview] = useState(() => {
    try { return lessonEvidence(parseProject(localStorage.getItem(AED_PROJECT_KEY) ?? '')); }
    catch { return lessonEvidence(null); }
  });
  const [source, setSource] = useState('此浏览器中的校园 AED 工程');
  const [error, setError] = useState('');
  const request = useRef(0);
  async function inspect(read: () => Promise<string>, label: string) {
    const token = ++request.current;
    try {
      const project = parseProject(await read());
      if (token !== request.current) return;
      if (!project) throw new Error();
      setReview(lessonEvidence(project));
      setSource(label);
      setError('');
    } catch {
      if (token === request.current) setError('无法读取这个工程。请使用 RustGIS 导出的有效工程文件。');
    }
  }
  return <>
    <p>先检查待复核工程，找出交付中缺少的成果，再与完整工程对照。</p>
    <div className="study-controls">
      {[{ file: 'aed-review-exercise.rgis', label: '待复核工程' }, { file: 'aed-review-complete.rgis', label: '完整对照工程' }].map(({ file, label }) =>
        <div key={file}><button className="button compact" onClick={() => void inspect(async () => {
          const response = await fetch('/data/' + file);
          if (!response.ok) throw new Error();
          return response.text();
        }, label)}>{label}</button> <a href={'/data/' + file} download>下载工程</a>{' · '}
          <a href={'/rustgis/index.html?lang=zh&webgl&project=' + encodeURIComponent(new URL('/data/' + file, location.origin).href)}
            target="_blank" rel="noreferrer">在 RustGIS 打开</a></div>)}
    </div>
    <p>校园数据 © OpenStreetMap 贡献者。AED 点为教学假设。需要查看图层或参数时，可直接在 RustGIS 中打开对应工程。</p>
    <p>复核来源 · {source}</p>
    <label className="study-controls">读取同学导出的 RustGIS 工程
      <input type="file" onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) void inspect(() => file.text(), file.name);
      }} />
    </label>
    {error && <p role="alert">{error}</p>}
    <ul className="study-checklist">
      <li>缓冲输入与单位：{review.buffer ? '已核实教学 AED、300 米与输出图层' : '当前工程缺少通过检查的 300 米缓冲区'}</li>
      <li>裁剪边界与输出：{review.clip ? '已核实校园步道由该缓冲区裁剪，并生成线图层' : '当前工程缺少通过检查的裁剪结果'}</li>
    </ul>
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

function NetworkPractice() {
  const [closed, setClosed] = useState(false);
  return <section className="study-state">
    <h3>道路关闭后怎样绕行？</h3>
    <p>A 到 D 的直线距离为 50 米。B、C 是两个可经过的路口，图中数字表示实际通行距离。C 到 D 的道路有弯折。</p>
    <label><input type="checkbox" checked={closed} onChange={event => setClosed(event.target.checked)} /> 关闭 B 到 D</label>
    <Sketch title={closed ? 'B 到 D 已关闭，可走 A 到 C 到 D' : '两条路线，经过 B 或经过 C'}>
      <path d="M80 180H240M80 180V60M80 60L119 39L170 31L240 60" fill="none" stroke="#5c7061" strokeWidth="3" />
      <path d="M240 180V60" fill="none" stroke={closed ? '#9b4837' : '#5c7061'} strokeWidth="3" strokeDasharray={closed ? '6 5' : undefined} />
      <path d="M80 180L240 60" fill="none" stroke="#909a94" strokeDasharray="3 6" />
      <text x="63" y="202">A</text><text x="244" y="202">B</text><text x="63" y="58">C</text><text x="249" y="58">D</text>
      <text x="133" y="203">40 m</text><text x="35" y="125">30 m</text><text x="147" y="24">60 m</text>
      <text x="251" y="127">{closed ? '关闭' : '30 m'}</text>
    </Sketch>
    <p>可走路线 · {closed ? 'A → C → D（30 + 60 米）' : 'A → B → D（40 + 30 米），或 A → C → D（30 + 60 米）'}</p>
    <NumericReview key={String(closed)} fields={[[ '当前最短步行距离（米）', closed ? 90 : 70, '只使用开放道路，把每一段的长度相加。' ]]} />
  </section>;
}

export function ClipReview() {
  const [sample, setSample] = useState<ReturnType<typeof pathsInBuffer>['features'][number] | null>(null);
  const [failed, setFailed] = useState(false);
  const [showResult, setShowResult] = useState(false);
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
  if (!sample) return <p>{failed ? '无法载入跨边界步道，请刷新重试。' : '正在加载核查步道…'}</p>;
  const xScale = 111195 * Math.cos(CENTER[1] * Math.PI / 180);
  const metres = ([x, y]: number[]) => [(x-CENTER[0])*xScale, (y-CENTER[1])*111195];
  const original = sample.properties.original.map(metres);
  const scale = Math.min(0.23, 315 / Math.max(1, ...original.map(([x]) => Math.abs(x))) / 2, 190 / Math.max(1, ...original.map(([, y]) => Math.abs(y))) / 2);
  const polyline = (points: number[][]) => points.map(([x,y]) => `${180 + x*scale},${120 - y*scale}`).join(' ');
  return <section className="study-state">
    <h2>核查一段跨边界的校园步道</h2>
    <p>{sample.properties.name || '校园步道'} · 灰线为原始线段，虚线为以教学 AED 为中心的 300 米边界。</p>
    <Choices labels={['裁剪前', '裁剪后']} value={Number(showResult)} onChange={value => setShowResult(value === 1)} />
    <Sketch title={showResult ? '绿色部分保留，灰线延伸出边界' : '原始步道线段与缓冲边界'}>
      <circle cx="180" cy="120" r={300*scale} fill="#e6eee4" stroke="#4b7560" strokeDasharray="5 5" />
      <circle cx="180" cy="120" r="3" fill="#a34930" />
      <polyline points={polyline(original)} fill="none" stroke="#737b77" strokeWidth="4" />
      {showResult && <polyline points={polyline(sample.geometry.coordinates.map(metres))} fill="none" stroke="#24704b" strokeWidth="6" />}
    </Sketch>
    <p className="visual-note" aria-live="polite">{showResult
      ? '绿色线段位于 300 米直线缓冲范围内。沿路步行的距离还要看步道如何连接、从哪里进入。'
      : '灰线跨过缓冲边界。切换到裁剪后，看看这条步道在哪儿被切断。'}</p>
  </section>;
}

export function CourseTask({id}: {id:string}) {
  if (id === 'remote') return <RemoteTask />;
  const task = exercises[id];
  if (!task) return null;
  return <article><h2>{task[0]}</h2>
    {id === 'survey' && <figure className="survey-photo"><img src="/data/survey-stations.webp" width="1080" height="720" loading="lazy" alt="校园中左右各一架水准仪，中央水准尺立在同一块石上" /><figcaption>写实教学示意 · 两次设站合并展示<br/>A → 第一测站 → 共用转点 → 第二测站 → B</figcaption></figure>}
    <p>{task[1]}</p><TaskVisual id={id} />{id === 'software' && <a href="#/learn">进入校园 AED 案例</a>}
    {task[2] && !['survey', 'gnss'].includes(id) && <details><summary>查看参考要点</summary><p>{task[2]}</p></details>}</article>;
}

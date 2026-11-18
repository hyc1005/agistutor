import { useEffect, useId, useState, type ReactNode } from 'react';
import { AED_PROJECT_KEY, lessonEvidence, parseProject } from './campus';

export function Answer({ prompt, options, correct, explanation }: { prompt: string; options: string[]; correct: number; explanation: string }) {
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
  useEffect(() => {
    const controller = new AbortController();
    fetch(inspectionFile, { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error();
      return response.json() as Promise<{ features: InspectionSite[] }>;
    }).then(data => setSites(data.features)).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [attempt]);
  const expected = sites.filter(site => site.properties.priority === 3 && site.properties.issue === '护栏松动');
  const exact = expected.length === selected.length && expected.every(site => selected.includes(site.id));
  return <section className="study-state">
    <h3>用巡检数据验证</h3><p>从本课提供的巡检 GeoJSON 中选出优先级为 3 且问题是护栏松动的记录，提交设施 ID。</p>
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
    <p><a href={inspectionFile} download>下载巡检 GeoJSON</a> · <a href="#/database/lab">在 RustGIS 中复现查询（电脑）→</a></p>
  </section>;
}

function RemoteTask() {
  const [mode, setMode] = useState<'true' | 'false'>('true');
  return <article><h2>同一块田，为什么换了颜色？</h2>
    <p>找到白框里的田块，切换两种组合，观察它的颜色。再沿右边缘找一条穿过不同地物的黑色斜纹。</p>
    <Answer prompt="先预测。把近红外送入红通道后，健康植被更可能呈什么颜色？" options={['红色', '蓝色', '黑色']} correct={0} explanation="健康植被的近红外反射较强，切到假彩色后可核对白框内田块。" />
    <div className="band-switch">{(['true', 'false'] as const).map(value =>
      <button className="button compact" key={value} aria-pressed={mode === value} onClick={() => setMode(value)}>{value === 'true' ? '真彩色 3/2/1' : '假彩色 4/3/2'}</button>)}</div>
    <p className="band-key"><strong>屏幕通道</strong> · {mode === 'true' ? 'R 红 3 / G 绿 2 / B 蓝 1' : 'R 近红外 4 / G 红 3 / B 绿 2'}</p><figure className="crop-frame"><img src={'/data/landsat/landsat7-davis-' + mode + '-colour-2004.png'} width="400" height="400" alt={mode === 'true' ? '真彩色农田，白框标记同一观测位置' : '假彩色农田，白框内的田块呈鲜红色'} /><span aria-hidden="true" /></figure>
    <Answer prompt="假彩色的红通道接入哪个波段？" options={['波段 2 绿光', '波段 3 红光', '波段 4 近红外']} correct={2} explanation="核对图上方的 R 通道标签。" />
    <Answer prompt="切换之后，原来白框里的田块在哪里？" options={['仍在原白框位置', '移动到右侧斜纹', '移动到图幅边缘']} correct={0} explanation="两幅图使用同一场景与裁切范围，改变的是显示波段。" />
    <Answer prompt="在哪里能看到重复出现、横穿不同地物的暗色缺口？" options={['白框内的田块', '图幅右侧斜向排列的条带', '图例中的色块']} correct={1} explanation="沿图幅右边缘观察。换一种波段组合后，缺口仍在同一位置。" />
    <Answer prompt="找出影像右侧跨越地物的黑色斜纹。判读时怎样处理？" options={['画成道路', '标为缺失并跳过', '当作水域']} correct={1} explanation="扫描缺失条带没有有效像元，需保留缺失标记。" />
    <details><summary>核对我的解释</summary><table><caption>波段到屏幕通道</caption><thead><tr><th>组合</th><th>红 R</th><th>绿 G</th><th>蓝 B</th></tr></thead><tbody><tr><th>真彩色</th><td>3 红</td><td>2 绿</td><td>1 蓝</td></tr><tr><th>假彩色</th><td>4 近红外</td><td>3 红</td><td>2 绿</td></tr></tbody></table>
    <p>植被对近红外的反射较强。把波段 4 放入红通道，田块便显红。位置和拍摄时间相同。右侧重复的黑色斜纹是扫描缺失，里面没有可供判读的像元。</p></details>
    <p>USGS Landsat 7 ETM+ · Davis · 2004-05-01 · 30 米。<a href="/data/landsat/source.json">数据来源与处理说明</a></p>
    <details><summary>可选电脑实操 · 在空白工作台换波段</summary><p>下载 TIFF，打开空白工作台，把文件拖入地图。选中图层，在 Style → Band Combination 中分别指定 Red、Green、Blue。先设为 3、2、1，再改为 4、3、2。每次在左侧图例核对三个 Band 编号。</p><a href="/data/landsat/davis-multiband-2004.tif" download>下载四波段 TIFF</a> · <a href="/rustgis/index.html?embed&amp;lang=en&amp;webgl" target="_blank" rel="noreferrer">打开空白工作台</a></details>
  </article>;
}

const exercises: Record<string, [string,string,string]> = {
  survey: ['计算两站高程','已知 A 高程 100.000 m。第一站后视 A 1.500 m，前视转点 1.000 m。第二站后视同一转点 1.200 m，前视 B 1.700 m。转点和 B 各是多少米？','转点 = 100.000 + 1.500 − 1.000 = 100.500 m。B = 100.500 + 1.200 − 1.700 = 100.000 m。中央尺落在同一块石上，连接两站。'],
  gnss: ['用第三个距离确定位置','平面教学示例中，A(0,0)、B(6,0) 到目标的距离均为 5。目标可能在哪里？加入 C(3,8)，距目标 4，能排除哪一点？','前两个圆交于 (3,4) 和 (3,−4)。它们到 C 的距离分别是 4 和 12，因此选 (3,4)。真实定位还要求解接收机时钟误差。'],
  database: ['筛选巡检设施','教学设施表有 A（照明，3）、B（照明，1）、C（座椅，3）。筛选类别为照明且优先级为 3 的设施，列出 ID 并解释排除理由。','只选 A。B 的优先级不符，C 的类别不符。若误用 OR，三条都会入选。'],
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
  const gnssGroup = useId();
  const [candidate, setCandidate] = useState('');
  const [turn, setTurn] = useState('');
  const [end, setEnd] = useState('');
  const [heightChecked, setHeightChecked] = useState(false);
  const [explore, setExplore] = useState(false);
  const [lighting, setLighting] = useState(true);
  const [priority, setPriority] = useState(true);
  if (id === 'survey') return <>
    <Choices labels={['第一站 A → 转点', '第二站 转点 → B']} value={mode} onChange={setMode} />
    <table className="study-table"><caption>两次设站共用同一个转点</caption><thead><tr><th>设站</th><th>后视</th><th>前视</th></tr></thead><tbody>
      <tr className={mode === 0 ? 'study-active' : ''}><th>第一站</th><td>A · 1.500 m</td><td>转点 · 1.000 m</td></tr>
      <tr className={mode === 1 ? 'study-active' : ''}><th>第二站</th><td>转点 · 1.200 m</td><td>B · 1.700 m</td></tr>
    </tbody></table>
    <div className="study-controls">
      <label>转点高程（m） <input type="number" step="0.001" value={turn} onChange={event => { setTurn(event.target.value); setHeightChecked(false); }} /></label>
      <label>B 点高程（m） <input type="number" step="0.001" value={end} onChange={event => { setEnd(event.target.value); setHeightChecked(false); }} /></label>
      <button type="button" className="button compact" disabled={!turn || !end} onClick={() => setHeightChecked(true)}>核对高程</button>
    </div>
    {heightChecked && <p role="status">转点：{Number(turn) === 100.5 ? '正确' : '核对第一站后视减前视'}。B 点：{Number(end) === 100 ? '正确' : '从转点高程继续计算'}。</p>}
  </>;
  if (id === 'gnss') return <>
    <fieldset className="study-answer"><legend>先选一个候选点，再用 C 核对</legend>
      {['(3,4)', '(3,−4)'].map(point => <label key={point}><input type="radio" name={gnssGroup} checked={candidate === point} onChange={() => { setCandidate(point); setMode(0); }} /> {point}</label>)}
      <button type="button" className="button compact" disabled={!candidate} onClick={() => setMode(mode ? 0 : 1)}>{mode ? '只用 A 与 B' : '加入 C 的距离'}</button>
      {mode === 1 && <p role="status">{candidate === '(3,4)' ? '该点到 C 的距离是 4，满足约束。' : '该点到 C 的距离是 12，应排除。'}</p>}
    </fieldset>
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
  </>;
  if (id === 'database') {
    const rows = [['A', '照明', 3], ['B', '照明', 1], ['C', '座椅', 3]] as const;
    const matches = rows.map(([, kind, level]) => {
      const conditions = [...(lighting ? [kind === '照明'] : []), ...(priority ? [level === 3] : [])];
      return !conditions.length || (mode ? conditions.some(Boolean) : conditions.every(Boolean));
    });
    return <>
      <Answer prompt="先预测。两个条件用 AND 连接时，哪一个 ID 会命中？" options={['只选 B', '只选 A', 'A、B、C']} correct={1} explanation="B 的优先级不符，C 的类别不符。用下方筛选器验证，并比较 OR 的结果。" />
      <button type="button" className="button compact" aria-expanded={explore} onClick={() => setExplore(!explore)}>{explore ? '收起筛选器' : '运行 AND／OR 筛选'}</button>
      {explore && <><fieldset className="study-controls"><legend>启用筛选条件</legend>
        <label><input type="checkbox" checked={lighting} onChange={event => setLighting(event.target.checked)} /> 类别为照明</label>
        <label><input type="checkbox" checked={priority} onChange={event => setPriority(event.target.checked)} /> 优先级为 3</label>
      </fieldset>
      <Choices labels={['AND 同时满足', 'OR 满足其一']} value={mode} onChange={setMode} />
      <table className="study-table"><thead><tr><th>ID</th><th>类别</th><th>优先级</th><th>筛选结果</th></tr></thead><tbody>{rows.map(([key, kind, level], i) =>
        <tr key={key} className={matches[i] ? 'study-active' : ''}><th>{key}</th><td>{kind}</td><td>{level}</td><td>{matches[i] ? '命中' : '排除'}</td></tr>
      )}</tbody></table>
      <p role="status">结果 ID：{rows.filter((_, i) => matches[i]).map(([key]) => key).join('、') || '无'}</p>
      <Answer prompt="使用 AND 时，为什么排除 B？" options={['它不是照明', '它的优先级不是 3', '它没有设施 ID']} correct={1} explanation="AND 要求每个条件均满足。" />
      </>}
      <InspectionTask />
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
    {(failed || result !== null) && <Answer key={failed ? 'failed' : matches.length === 0 ? 'empty' : 'hit'} prompt="当前状态应提供什么下一步？"
      options={['帮助用户在地图上定位命中对象', '允许修改类别再查询', '提示加载失败并提供重试']}
      correct={failed ? 2 : matches.length ? 0 : 1} explanation="有结果、零结果和加载失败，各自需要明确的提示与行动。" />}
  </section>;
}

export function WrittenReview({ prompt, criteria }: { prompt: string; criteria: string }) {
  const [note, setNote] = useState('');
  const [reviewed, setReviewed] = useState(false);
  return <div className="study-answer">
    <label>{prompt}<textarea rows={3} value={note} onChange={event => { setNote(event.target.value); setReviewed(false); }} /></label>
    <button className="button compact" disabled={!note.trim()} onClick={() => setReviewed(true)}>对照自查要点</button>
    {reviewed && <><p role="status">{criteria}</p><a download="agistutor-review.txt" href={'data:text/plain;charset=utf-8,' + encodeURIComponent(note)}>下载我的说明</a></>}
  </div>;
}

function ProjectReview() {
  const [review, setReview] = useState(() => {
    try { return lessonEvidence(parseProject(localStorage.getItem(AED_PROJECT_KEY) ?? '')); }
    catch { return lessonEvidence(null); }
  });
  const [source, setSource] = useState('此浏览器中的校园 AED 工程');
  const [error, setError] = useState('');
  async function inspect(file: File) {
    try {
      const project = parseProject(await file.text());
      if (!project) throw new Error();
      setReview(lessonEvidence(project));
      setSource(file.name);
      setError('');
    } catch {
      setError('无法读取这个工程。请使用 RustGIS 导出的有效工程文件。');
    }
  }
  return <>
    <p>复核来源 · {source}</p>
    <label className="study-controls">读取同学导出的 RustGIS 工程
      <input type="file" onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) void inspect(file);
      }} />
    </label>
    {error && <p role="alert">{error}</p>}
    <ul className="study-checklist">
      <li>缓冲输入与单位：{review.buffer ? '已核实教学 AED、300 米与输出图层' : '当前工程缺少通过检查的 300 米缓冲区'}</li>
      <li>裁剪边界与输出：{review.clip ? '已核实校园步道由该缓冲区裁剪，并生成线图层' : '当前工程缺少通过检查的裁剪结果'}</li>
    </ul>
    <WrittenReview prompt="交付说明。记录数据来源、操作参数与结论适用范围。"
      criteria="写明教学 AED 与校园步道来源，说明以 300 米直线距离裁剪，并说明步行可达性仍需路网与通行条件。" />
  </>;
}

export function CourseTask({id}: {id:string}) {
  if (id === 'remote') return <RemoteTask />;
  const task = exercises[id];
  if (!task) return null;
  return <article><h2>{task[0]}</h2>
    {id === 'survey' && <figure className="survey-photo"><img src="/data/survey-stations.webp" width="1080" height="720" loading="lazy" alt="校园中左右各一架水准仪，中央水准尺立在同一块石上" /><figcaption>写实教学示意 · 两次设站合并展示<br/>A → 第一测站 → 共用转点 → 第二测站 → B</figcaption></figure>}
    <p>{task[1]}</p><TaskVisual id={id} />{id === 'software' && <a href="#/learn">进入校园 AED 案例</a>}
    <details><summary>查看参考要点</summary><p>{task[2]}</p></details></article>;
}

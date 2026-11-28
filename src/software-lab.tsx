import { useRef, useState } from 'react';
import Lab from './Lab';
import { AED_CARTOGRAPHY_PROJECT_KEY, AED_PROJECT_KEY, ATTRIBUTION, parseProject, type RustProject } from './campus';
import { assetUrl } from './base-url';

const task = {
  title: '沿操作记录复核校园 AED 工程',
  body: '查看工程中的输入图层、缓冲区和裁剪步道。用 History 中的 Buffer 与 Clip 记录核对半径、单位和裁剪边界，并指出缺少的输出。',
  steps: ['在左侧图层列表核对 Training AED 和 Campus Paths。', '查看 Buffer 的输入、300 米与输出图层。', '查看 Clip 用哪一层作为裁剪边界，再在地图上定位输出步道。'],
};

export default function SoftwareLab() {
  const [project, setProject] = useState<RustProject | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const latest = useRef(0);
  async function open(read: () => Promise<string>) {
    const request = ++latest.current;
    setLoading(true);
    setError('');
    try {
      const next = parseProject(await read());
      if (!next) throw new Error();
      if (request !== latest.current) return;
      localStorage.removeItem('agistutor:software-review:project');
      setStep(0);
      setProject(next);
    } catch {
      if (request === latest.current) setError('无法读取这份工程，请选择有效的 RustGIS 工程。');
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }
  if (project) return <Lab step={step} onAdvance={setStep} onReview={() => { location.hash = '#/curriculum/software'; }} custom={{
    task, initialProject: project, projectKey: 'agistutor:software-review:project', attribution: ATTRIBUTION,
    stageCount: 1, title: '工程复核完成', reviewLabel: ['返回概念讲解', 'Back to the lesson'],
    reset: () => { setProject(null); setStep(0); },
  }} />;
  return <main className="layout practice-notice">
    <a href="#/curriculum/software">← 返回概念讲解</a>
    <h1>选择要复核的校园 AED 工程</h1>
    <div className="study-controls">
      {['待复核工程', '完整对照工程'].map((label, index) => <button key={label} type="button" className="button" onClick={() => void open(async () => {
        const response = await fetch(assetUrl(index === 0 ? '/data/aed-review-exercise.rgis' : '/data/aed-review-complete.rgis'));
        if (!response.ok) throw new Error();
        return response.text();
      })}>{label}</button>)}
      <button type="button" className="button" onClick={() => void open(async () =>
        localStorage.getItem(AED_CARTOGRAPHY_PROJECT_KEY) ?? localStorage.getItem(AED_PROJECT_KEY) ?? '')}>打开本机 AED 成果</button>
    </div>
    <label>打开同学交付的工程 <input type="file" accept=".rgis" onChange={event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = '';
      if (file) void open(() => file.text());
    }} /></label>
    {loading && <p role="status">正在读取工程…</p>}
    {error && <p role="alert">{error}</p>}
  </main>;
}

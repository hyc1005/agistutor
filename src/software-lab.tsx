import { useRef, useState } from 'react';
import Lab from './Lab';
import { AED_CARTOGRAPHY_PROJECT_KEY, AED_PROJECT_KEY, ATTRIBUTION, parseProject, type RustProject } from './campus';
import { assetUrl } from './base-url';
import { pickText, useLocale } from './i18n';

const taskZh = {
  title: '沿操作记录复核校园 AED 工程',
  body: '查看工程中的输入图层、缓冲区和裁剪步道。用 History 中的 Buffer 与 Clip 记录核对半径、单位和裁剪边界，并指出缺少的输出。',
  steps: ['在左侧图层列表核对 Training AED 和 Campus Paths。', '查看 Buffer 的输入、300 米与输出图层。', '查看 Clip 用哪一层作为裁剪边界，再在地图上定位输出步道。'],
};

const taskEn = {
  title: 'Audit the Campus AED Project via History',
  body: 'Inspect input layers, the buffer polygon, and clipped paths. Verify radius, units, and clip boundary in History and identify any missing outputs.',
  steps: ['Confirm Training AED and Campus Paths in the layer list.', 'Check Buffer input, 300 m distance, and output layer.', 'Verify the Clip boundary layer and locate the clipped paths on the map.'],
};

export default function SoftwareLab() {
  const [locale] = useLocale();
  const [project, setProject] = useState<RustProject | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const latest = useRef(0);
  const task = locale === 'en' ? taskEn : taskZh;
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
      if (request === latest.current) setError(pickText(locale, '无法读取这份工程，请选择有效的 RustGIS 工程。', 'Could not read this project. Please select a valid RustGIS .rgis file.'));
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }
  if (project) return <Lab step={step} onAdvance={setStep} onReview={() => { location.hash = '#/curriculum/software'; }} custom={{
    task, initialProject: project, projectKey: 'agistutor:software-review:project', attribution: ATTRIBUTION,
    stageCount: 1, title: pickText(locale, '工程复核完成', 'Project Audit Complete'), reviewLabel: ['返回概念讲解', 'Back to the lesson'],
    reset: () => { setProject(null); setStep(0); },
  }} />;
  return <main className="layout practice-notice">
    <a href="#/curriculum/software">{pickText(locale, '← 返回概念讲解', '← Back to Concept Lesson')}</a>
    <h1>{pickText(locale, '选择要复核的校园 AED 工程', 'Choose a Campus AED Project to Audit')}</h1>
    <div className="study-controls">
      {[
        { zh: '待复核工程', en: 'Project to Audit' },
        { zh: '完整对照工程', en: 'Complete Reference' },
      ].map((item, index) => <button key={item.zh} type="button" className="button" onClick={() => void open(async () => {
        const response = await fetch(assetUrl(index === 0 ? '/data/aed-review-exercise.rgis' : '/data/aed-review-complete.rgis'));
        if (!response.ok) throw new Error();
        return response.text();
      })}>{pickText(locale, item.zh, item.en)}</button>)}
      <button type="button" className="button" onClick={() => void open(async () =>
        localStorage.getItem(AED_CARTOGRAPHY_PROJECT_KEY) ?? localStorage.getItem(AED_PROJECT_KEY) ?? '')}>
        {pickText(locale, '打开本机 AED 成果', 'Open Local AED Project')}
      </button>
    </div>
    <label>{pickText(locale, '打开同学交付的工程', 'Open a .rgis project file')} <input type="file" accept=".rgis" onChange={event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = '';
      if (file) void open(() => file.text());
    }} /></label>
    {loading && <p role="status">{pickText(locale, '正在读取工程…', 'Loading project…')}</p>}
    {error && <p role="alert">{error}</p>}
  </main>;
}

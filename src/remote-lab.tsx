import { getAgentContext, updateAgentContext, type LabSummary } from './agent-context';
import { useEffect, useRef, useState } from 'react';
import { assetUrl } from './base-url';
import { pickText, useLocale } from './i18n';

const tasksZh = [
  { title: '定位影像并设置真彩色', body: '导入 Davis 四波段 TIFF，缩放到该图层。在左侧图例确认 Red: Band 3、Green: Band 2、Blue: Band 1。找到影像左侧偏下，斜向道路附近的狭长田块。' },
  { title: '保持视野并切换假彩色', body: '把 Red、Green、Blue 依次设为 4、3、2，核对左侧图例。沿同一条路找回田块，比较颜色和田界。' },
  { title: '追踪扫描缺失条带', body: '在右侧找到一条横穿多块田的斜向缺失条带，再切回 3、2、1，核对条带仍在原地。' },
];

const tasksEn = [
  { title: 'Locate the scene and set True Color', body: 'Import the Davis 4-band TIFF and zoom to layer. Confirm Red: Band 3, Green: Band 2, Blue: Band 1 in the legend, then locate the narrow field near the diagonal road at lower-left.' },
  { title: 'Keep view and switch to False Color', body: 'Set Red, Green, Blue to Bands 4, 3, 2 and check the legend. Find the exact same field along the road and compare color and parcel edges.' },
  { title: 'Trace the SLC-off scan gaps', body: 'Locate a diagonal missing-data stripe crossing multiple parcels on the right, then switch back to 3-2-1 to confirm the gap stays fixed.' },
];

function isSiteDark(): boolean {
  try {
    return document.documentElement.dataset.theme === 'dark' || localStorage.getItem('agistutor:theme') === 'dark';
  } catch {
    return false;
  }
}

export default function RemoteLab() {
  const [locale] = useLocale();
  const [step, setStep] = useState(0);
  const [dark] = useState(isSiteDark);
  const frame = useRef<HTMLIFrameElement>(null);
  const tasks = locale === 'en' ? tasksEn : tasksZh;
  const task = tasks[step];
  const [status, setStatus] = useState<LabSummary['status']>('loading');
  useEffect(() => {
    const lab: LabSummary = {
      title: task?.title ?? '遥感影像对照', task: task?.body,
      step: Math.min(step + 1, tasks.length), total: tasks.length,
      status: task ? status : 'complete', result: '仅有任务说明，未读取实际波段或影像',
    };
    updateAgentContext({lab});
    return () => {
      if (getAgentContext().lab === lab) updateAgentContext({lab:undefined});
    };
  }, [step, status, task, tasks.length]);

  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.rustgis === 'loading') setStatus('loading');
      if (event.data?.rustgis === 'loadError') setStatus('error');
      if (event.data?.rustgis === 'ready') {
        setStatus('ready');
        frame.current?.contentWindow?.postMessage({ rustgis: 'run', id: 'theme', command: 'ui.theme', params: { dark } }, location.origin);
      }
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [dark]);

  return <main className="remote-workspace" data-theme={dark ? 'dark' : 'light'}>
    <iframe ref={frame} src={assetUrl('/rustgis/index.html?embed&lang=en&webgl')} title={pickText(locale, 'RustGIS 遥感工作台', 'RustGIS Remote Sensing Workspace')} />
    <aside className="remote-guide">
      <a href="#/curriculum/remote">{pickText(locale, '← 返回概念讲解', '← Back to Concept Lesson')}</a>
      <details open>
        <summary>{pickText(locale, '任务指导', 'Lab Guide')}</summary>
        {task ? <>
          <h1>{task.title}</h1><p>{task.body}</p>
          <details><summary>{pickText(locale, '查看 RustGIS 操作步骤', 'Show RustGIS Steps')}</summary>
            <ol>
              <li>{pickText(locale, '下载 TIFF，从 Home → Add Data 导入。', 'Download the TIFF and load it via Home → Add Data.')}</li>
              <li>{pickText(locale, '选择影像图层，在 Style 中点击 Zoom To Layer。', 'Select the raster layer and click Zoom To Layer in Style.')}</li>
              <li>{pickText(locale, '打开 Band Combination，分别设置 Red、Green、Blue，再核对左侧图例。', 'Open Band Combination, set Red/Green/Blue channels, and verify the legend.')}</li>
            </ol>
            <p>{pickText(locale, '请逐项选择文件对应的波段编号。', 'Select the band numbers matching each channel.')}</p>
          </details>
          <p><a href={assetUrl('/data/landsat/davis-multiband-2004.tif')} download>{pickText(locale, '下载四波段 TIFF', 'Download 4-Band TIFF')}</a></p>
          <button type="button" className="button primary" onClick={() => setStep(step + 1)}>{pickText(locale, '已对照地图和图例', 'Verified Map & Legend')}</button>
        </> : <><h1>{pickText(locale, '已完成影像对照', 'Imagery Comparison Complete')}</h1><p>{pickText(locale, '你已确认两种 RGB 组合及缺失条带的位置。', 'You verified both RGB band combinations and the SLC-off scan gaps.')}</p>
          <button type="button" className="button" onClick={() => setStep(0)}>{pickText(locale, '重新查看任务', 'Review Steps Again')}</button></>}
        {step > 0 && step < tasks.length && <button type="button" className="button" onClick={() => setStep(step - 1)}>{pickText(locale, '上一步', 'Previous')}</button>}
      </details>
    </aside>
  </main>;
}

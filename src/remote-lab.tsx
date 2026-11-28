import { useEffect, useRef, useState } from 'react';
import { assetUrl } from './base-url';

const tasks = [
  { title: '定位影像并设置真彩色', body: '导入 Davis 四波段 TIFF，缩放到该图层。在左侧图例确认 Red: Band 3、Green: Band 2、Blue: Band 1。找到影像左侧偏下，斜向道路附近的狭长田块。' },
  { title: '保持视野并切换假彩色', body: '把 Red、Green、Blue 依次设为 4、3、2，核对左侧图例。沿同一条路找回田块，比较颜色和田界。' },
  { title: '追踪扫描缺失条带', body: '在右侧找到一条横穿多块田的斜向缺失条带，再切回 3、2、1，核对条带仍在原地。' },
];

function isSiteDark(): boolean {
  try {
    return document.documentElement.dataset.theme === 'dark' || localStorage.getItem('agistutor:theme') === 'dark';
  } catch {
    return false;
  }
}

export default function RemoteLab() {
  const [step, setStep] = useState(0);
  const [dark] = useState(isSiteDark);
  const frame = useRef<HTMLIFrameElement>(null);
  const task = tasks[step];

  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.rustgis === 'ready') {
        frame.current?.contentWindow?.postMessage({ rustgis: 'run', id: 'theme', command: 'ui.theme', params: { dark } }, location.origin);
      }
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [dark]);

  return <main className="remote-workspace" data-theme={dark ? 'dark' : 'light'}>
    <iframe ref={frame} src={assetUrl('/rustgis/index.html?embed&lang=en&webgl')} title="RustGIS 遥感工作台" />
    <aside className="remote-guide">
      <a href="#/curriculum/remote">← 返回概念讲解</a>
      <details open>
        <summary>任务指导</summary>
        {task ? <>
          <h1>{task.title}</h1><p>{task.body}</p>
          <details><summary>查看 RustGIS 操作步骤</summary>
            <ol><li>下载 TIFF，从 Home → Add Data 导入。</li><li>选择影像图层，在 Style 中点击 Zoom To Layer。</li>
              <li>打开 Band Combination，分别设置 Red、Green、Blue，再核对左侧图例。</li></ol>
            <p>请逐项选择文件对应的波段编号。</p>
          </details>
          <p><a href={assetUrl('/data/landsat/davis-multiband-2004.tif')} download>下载四波段 TIFF</a></p>
          <button type="button" className="button primary" onClick={() => setStep(step + 1)}>已对照地图和图例</button>
        </> : <><h1>已完成影像对照</h1><p>你已确认两种 RGB 组合及缺失条带的位置。</p>
          <button type="button" className="button" onClick={() => setStep(0)}>重新查看任务</button></>}
        {step > 0 && step < tasks.length && <button type="button" className="button" onClick={() => setStep(step - 1)}>上一步</button>}
      </details>
    </aside>
  </main>;
}

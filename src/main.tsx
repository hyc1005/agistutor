import { lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ATTRIBUTION, loadCampus, type Campus } from './campus';
import { CampusPreview } from './CampusPreview';
import Lab, { requestLabFullscreen } from './Lab';
import './style.css';

const ConceptMap = lazy(() => import('./ConceptMap'));
const CustomCourses = lazy(() => import('./CustomCourses'));
const PROGRESS_KEY = 'agistutor:uc-davis-central-v1:progress';
type Page = 'home' | 'learn' | 'lab';
type Progress = { page: 'learn' | 'lab'; scene: number; step: number };
const initialProgress: Progress = { page: 'learn', scene: 0, step: 0 };
const scenes = [
  { label: '定位', title: '确认本练习位置', body: '地图显示美国加州戴维斯分校的中央教学区。假设这里放了一台自动体外除颤器（AED）。', question: '距它直线 300 米内有哪些步道？', look: '缩小看数据覆盖了多大一片区域，再放大看建筑和步道。数据范围外没有绘制校园要素。' },
  { label: '图层', title: '认出点、线、面', body: '红点是教学假设的 AED 位置，灰线是步道，灰绿色的面是建筑轮廓。它们分属三个图层，能各自显示或隐藏。', look: '取消勾选「面 · 建筑」，观察步道和 AED 是否还在，再把建筑显示出来。实操时，RustGIS 左侧图层列表的方框也这样用。' },
  { label: '缓冲区', title: 'Buffer：把 300 米画成一个面', body: '输入是 AED 点，距离设为 300 米。Buffer 会生成一个面，边界上的位置离这个点约 300 米，面内的位置在这个直线距离以内。', look: '看红点外侧的虚线。它围出的面就是缓冲区，下一步要用这个面裁剪步道。' },
  { label: '裁剪', title: 'Clip：留下圆内的步道', body: '输入是步道线，裁剪边界是刚才生成的缓冲区。Clip 会生成一个新图层。一条步道如果穿过边界，只有圆内的那一段进入结果。', look: '绿线是裁剪结果，淡灰线是原步道。要判断走 300 米能否到达，还需要沿相连的步道量距离。' },
];

function currentPage(): Page {
  return location.hash === '#/learn' ? 'learn' : location.hash === '#/lab' ? 'lab' : 'home';
}

function readProgress(): Progress | null {
  try {
    const data = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? 'null');
    if ((data?.page === 'learn' || data?.page === 'lab') && Number.isInteger(data.scene) && data.scene >= 0 && data.scene <= 3 && Number.isInteger(data.step) && data.step >= 0 && data.step <= 4) return data;
  } catch { /* An unreadable record starts a new lesson. */ }
  return null;
}

function Brand() {
  return <a href="#/" className="brand" aria-label="AGISTutor 学习首页">
    <svg width="31" height="31" viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="10" fill="currentColor"/><path d="m7.5 16 10.5-5.8L28.5 16 18 22 7.5 16Zm0 4.8L18 26.7l10.5-5.9" fill="none" stroke="white" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
    <span>AGIS<span>Tutor</span></span>
  </a>;
}

function Header({ page }: { page: Page | 'courses' }) {
  return <header className="site-header">
    <div className="header-inner"><Brand /><nav aria-label="主要导航"><a href="#/" aria-current={page === 'home' ? 'page' : undefined}>学习首页</a><a href="#/learn" aria-current={page === 'learn' ? 'page' : undefined}>样课</a><a href="#/courses" aria-current={page === 'courses' ? 'page' : undefined}>自定义课程</a></nav><span className="header-label">GIS 互动导学</span></div>
  </header>;
}

function Home({ campus, progress, start }: { campus: Campus | null; progress: Progress | null; start: () => void }) {
  const done = progress?.step === 4;
  const status = done ? '已完成' : progress ? '学习中' : '未开始';
  return <main className="layout home">
    <div className="intro"><h1>学习首页</h1><p>地图与空间分析入门</p></div>
    <section className="hero" aria-label="开始或继续学习">
      <div className="hero-content">
        <span className="eyebrow">第 01 课 · {status}</span>
        <h2>校园 AED 覆盖分析</h2>
        <p>{progress ? done ? '重看讲解，或回顾在 RustGIS 中裁出的步道。' : progress.page === 'lab' ? '接着完成上次的 RustGIS 实验。' : `从「${scenes[progress.scene].label}」接着学。` : '在 UC Davis 校园地图上找出距教学 AED 直线 300 米内的步道。'}</p>
        <button className="button primary hero-button" onClick={start}>{done ? '回顾样课' : progress ? '继续学习' : '开始第一课'} <span aria-hidden="true">→</span></button>
      </div>
      <div className="hero-art">
        {campus && <Suspense fallback={<><CampusPreview campus={campus} /><a className="map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">{ATTRIBUTION}</a></>}><ConceptMap campus={campus} scene={0} thumbnail /></Suspense>}
      </div>
    </section>
    <section className="curriculum">
      <div className="section-title"><h2>课程目录</h2></div>
      <a href="#/learn" className="course-row">
        <span className="course-number">01</span><div><strong>校园 AED 覆盖分析</strong><p>图层 · 缓冲区 · 裁剪</p></div><span className="status-chip">{status}</span><span className="course-arrow" aria-hidden="true">→</span>
      </a>
    </section>
  </main>;
}

function Desktop() {
  const [page, setPage] = useState<Page>(currentPage);
  const [progress, setProgress] = useState<Progress | null>(readProgress);
  const [campus, setCampus] = useState<Campus | null>(null);
  const [dataError, setDataError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [labMounted, setLabMounted] = useState(() => currentPage() === 'lab');
  const [replay, setReplay] = useState(0);
  const { scene, step } = progress ?? initialProgress;

  useEffect(() => {
    let active = true;
    loadCampus().then(data => { if (active) setCampus(data); }, () => { if (active) setDataError('校园地图暂时无法载入。'); });
    return () => { active = false; };
  }, [loadAttempt]);

  useEffect(() => {
    const update = () => setPage(currentPage());
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);

  useEffect(() => {
    if (page !== 'lab' && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    if (page === 'home') return;
    if (page === 'lab') setLabMounted(true);
    setProgress(previous => ({ ...(previous ?? initialProgress), page }));
  }, [page]);

  useEffect(() => {
    if (progress) {
      try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)); }
      catch { /* Learning can continue in the current tab. */ }
    }
  }, [progress]);

  function go(next: Page, fullscreen = false) {
    location.hash = next === 'home' ? '/' : `/${next}`;
    setPage(next);
    if (fullscreen) requestLabFullscreen();
  }

  function showScene(index: number) {
    setProgress(previous => ({ ...(previous ?? initialProgress), page: 'learn', scene: index }));
  }

  return <>
    {page !== 'lab' && <Header page={page} />}
    {page === 'home' && <Home campus={campus} progress={progress} start={() => go(progress?.page ?? 'learn', progress?.page === 'lab')} />}
    {page === 'learn' && <main className="layout lesson">
      <div className="lesson-heading"><a className="back" href="#/">← 学习首页</a><h1>校园 AED 覆盖分析</h1></div>
      <ol className="scene-list" aria-label="概念讲解步骤">{scenes.map((item, index) => <li key={item.label}><button aria-current={scene === index ? 'step' : undefined} onClick={() => showScene(index)}><span>{index + 1}</span>{item.label}</button></li>)}</ol>
      <div className="lesson-grid">
        <section className="scene-panel" aria-label="校园地图演示">
          {campus ? <Suspense fallback={<div className="scene-placeholder">正在加载校园地图…</div>}><ConceptMap campus={campus} scene={scene} replay={replay} /></Suspense> : <div className="scene-placeholder">{dataError || '正在加载校园地图…'} {dataError && <button className="button" onClick={() => { setDataError(''); setLoadAttempt(loadAttempt + 1); }}>重试</button>}</div>}
          <div className="scene-controls">
            <button className="button compact" disabled={scene === 0} onClick={() => showScene(scene - 1)}>← 上一步</button>
            <span aria-live="polite">场景 {scene + 1} / 4</span>
            <button className="button compact" onClick={() => { showScene(0); setReplay(replay + 1); }}>回到第一幕</button>
            <button className="button compact" disabled={scene === 3} onClick={() => showScene(scene + 1)}>下一步 →</button>
          </div>
        </section>
        <aside className="scene-notes">
          <h2>{scenes[scene].title}</h2><p>{scenes[scene].body}</p>
          {scenes[scene].question && <p className="scene-question"><strong>{scenes[scene].question}</strong></p>}
          <div className="scene-observation"><h3>{scene === 1 ? '动手试试' : '在图上看什么'}</h3><p>{scenes[scene].look}</p></div>
          <button className="button primary" disabled={!campus} onClick={() => go('lab', true)}>{labMounted || step > 0 ? '返回实验' : '进入全屏实验'} <span aria-hidden="true">↗</span></button>
        </aside>
      </div>
    </main>}
    {labMounted && campus && <div hidden={page !== 'lab'}><Lab campus={campus} step={step} onAdvance={next => setProgress(previous => ({ ...(previous ?? initialProgress), page: 'lab', step: next }))} onReview={() => { showScene(Math.min(step + 1, 3)); go('learn'); }} /></div>}
    {page === 'lab' && !campus && <main className="scene-placeholder"><p>{dataError || '正在加载校园数据…'}</p>{dataError && <button className="button" onClick={() => { setDataError(''); setLoadAttempt(loadAttempt + 1); }}>重试</button>}</main>}
  </>;
}

function App() {
  const query = '(max-width: 767px) and (pointer: coarse)';
  const phoneAgent = /iPhone|iPod|Android.*Mobile|Windows Phone/i.test(navigator.userAgent);
  const [phone, setPhone] = useState(phoneAgent || matchMedia(query).matches);
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => setHash(location.hash);
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => setPhone(phoneAgent || media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [phoneAgent]);
  if (phone) return <main className="phone"><Brand /><h1>请在电脑上打开 AGISTutor</h1><p>样课需要在 RustGIS 工作台里操作地图。</p></main>;
  const custom = /^#\/course\/([\w-]+)$/.exec(hash);
  if (hash === '#/courses' || custom) return <Suspense fallback={<main className="scene-placeholder">正在加载课程目录…</main>}>
    <CustomCourses id={custom?.[1]} header={<Header page="courses" />} />
  </Suspense>;
  return <Desktop />;
}

createRoot(document.getElementById('root')!).render(<App />);

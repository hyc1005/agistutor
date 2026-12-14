import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { earthChapters } from './earth-content';
import { Experiment } from './earth-experiments';
import { pickText, useLocale } from './i18n';
import { recordCourseStep, subscribeCurriculumProgress, getCurriculumProgressSnapshot } from './progress-store';

export function EarthWorkbench({ seismic }: { seismic: ReactNode }) {
  const [locale] = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const progress = useSyncExternalStore(subscribeCurriculumProgress, getCurriculumProgressSnapshot);
  const visited = progress.courses.earth?.visitedSteps ?? [];
  const heading = useRef<HTMLHeadingElement>(null);
  const chapter = earthChapters[index];
  const text = chapter[locale];
  const count = earthChapters.length;
  const selected = answers[index];
  const correct = selected === text.answer;
  const code = (i: number) => String(i+1).padStart(2,'0');
  useEffect(()=>{ recordCourseStep('earth', index, count); },[index,count]);
  function go(next: number) {
    setIndex(next);
    heading.current?.focus({preventScroll:true});
    heading.current?.scrollIntoView({block:'start'});
  }
  return <div className="geo-course">
    <nav className="geo-nav" aria-label={t('课程目录','Chapters')}>
      <strong>{t('章节目录','Chapters')} <span>{visited.length} / {count}</span></strong>
      {earthChapters.map((item,i)=><button key={item.id} aria-current={index===i?'step':undefined} onClick={()=>go(i)}>
        <span>{visited.includes(i) && i!==index ? '✓' : code(i)}</span>{item[locale].title}
      </button>)}
    </nav>
    <div className="geo-body">
      <h2 ref={heading} tabIndex={-1}><span>{code(index)} / {count}</span>{text.title}</h2>
      <p className="geo-question">{text.question}</p>
      <div className={`geo-grid geo-showcase geo-${chapter.id}`}>
        <article>{text.topics.map(([title,body])=><section key={title}><h3>{title}</h3><p>{body}</p></section>)}</article>
        <section className="geo-lab" key={chapter.id}>
          <h3><span>{chapter.id==='rocks' ? t('图册','Atlas') : t('实验','Lab')} {code(index)}</span>{text.lab}</h3>
          <p>{text.instructions}</p>
          <Experiment id={chapter.id} seismic={seismic} />
        </section>
      </div>
      <section className="geo-quiz">
        <h3><span>{t('自测','Quiz')}</span>{text.prompt}</h3>
        <div className="geo-options">{text.choices.map((choice,i)=>
          <button key={i} aria-pressed={selected===i} onClick={()=>setAnswers({...answers,[index]:i})}>
            {String.fromCharCode(65+i)}　{choice}
          </button>)}</div>
        {selected!==undefined && <p role="status" className={correct?'right':'retry'}>
          <strong>{correct?t('回答正确。','Correct. '):t('再试一次。','Try again. ')}</strong>{text.feedback}
        </p>}
      </section>
      <footer>
        <button className="button compact" disabled={index===0} onClick={()=>go(index-1)}>{t('← 上一章','← Previous')}</button>
        {index<count-1 ? <button className="button primary compact" onClick={()=>go(index+1)}>{t('下一章','Next')} · {earthChapters[index+1][locale].title} →</button>
          : visited.length<count ? <button className="button primary compact" onClick={()=>go(earthChapters.findIndex((_,i)=>!visited.includes(i)))}>{t('继续未读章节','Read missing chapters')}</button>
          : <a className="button primary compact" href="#/">{t('已读完 11 章 · 返回课程路线','All chapters read · Curriculum')}</a>}
      </footer>
    </div>
  </div>;
}

import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { earthChapters } from './earth-content';
import { Experiment } from './earth-experiments';
import { CanvasTarget } from './earth-canvas';
import { pickText, useLocale } from './i18n';
import { subscribeCurriculumProgress, getCurriculumProgressSnapshot } from './progress-store';
import { CourseChapterDeck, type CourseChapter } from './ui/CourseChapterDeck';
import { ExercismQuiz } from './ui/ExercismQuiz';

export function EarthWorkbench({ seismic }: { seismic: ReactNode }) {
  const [locale] = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [index, setIndex] = useState(0);
  const [canvas, setCanvas] = useState<HTMLDivElement | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const progress = useSyncExternalStore(subscribeCurriculumProgress, getCurriculumProgressSnapshot);
  const visited = progress.courses.earth?.visitedSteps ?? [];
  const current = earthChapters[index];
  const text = current[locale];
  const chapters: CourseChapter[] = earthChapters.map((item,i) => ({
    id: item.id,
    code: String(i+1).padStart(2,'0'),
    title: item[locale].title,
    splitVariant: 'grid',
    canvas: () => <div className="earth-stage" ref={setCanvas}/>,
    readout: () => <div className="geo-lab">
      <p className="geo-question">{item[locale].question}</p>
      <h3>{item[locale].lab}</h3>
      <p>{item[locale].instructions}</p>
      <CanvasTarget.Provider value={canvas}>
        <Experiment id={item.id} seismic={seismic} />
      </CanvasTarget.Provider>
    </div>,
  }));

  return <div className="geo-course">
    <CourseChapterDeck courseId="earth" chapters={chapters} visitedSteps={visited}
      onChapterChange={setIndex} practiceHref="#/" practiceLabel={t('返回课程路线','Curriculum')} />
    <article className="earth-topics">
      {text.topics.map(([title,body])=><section key={title}><h3>{title}</h3><p>{body}</p></section>)}
    </article>
    <section className="geo-quiz">
      <h3>{t('章节自测','Self-check')} · {text.title}</h3>
      <ExercismQuiz key={current.id} answers={answers}
        items={[{id:current.id, prompt:text.prompt, explain:text.feedback, answer:String(text.answer),
          choices:text.choices.map((label,i)=>({id:String(i),label}))}]}
        onAnswer={(id,choice)=>setAnswers({...answers,[id]:choice})}
        onReset={()=>setAnswers(prev=>{
          const next={...prev};
          delete next[current.id];
          return next;
        })} />
    </section>
  </div>;
}

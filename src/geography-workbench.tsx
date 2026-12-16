import { useState } from 'react';
import { CourseChapterDeck, type CourseChapter } from './ui/CourseChapterDeck';
import { ExhibitFrame } from './ui/ExhibitFrame';
import { ExercismQuiz } from './ui/ExercismQuiz';
import './styles/stage-earth.css';
import './styles/geography.css';

type Sample = readonly [label: string, first: number, second: number, result: number];

export type Investigation = {
  title: string;
  question: string;
  conclusion: string;
  concept: string;
  principle: string;
  formula: string;
  measures: readonly [string, string, string];
  samples: readonly [Sample, Sample, Sample];
  quiz: { prompt: string; options: readonly [string, string, string]; correct: number; explain: string };
};

// Independent zero-based scales per metric. Labels remain HTML at narrow widths.
function Comparison({ lesson, selected }: { lesson: Investigation; selected: number }) {
  return <div className="geo-comparison">
    {lesson.measures.map((measure, column) => {
      const values = lesson.samples.map(([, a, b, result]) => [a, b, result][column]);
      const max = Math.max(...values);
      return <div key={measure} className="geo-series">
        <strong>{measure}</strong>
        {lesson.samples.map(([name], row) => (
          <div className="geo-sample" key={name} data-selected={selected === row}>
            <span>{name}</span>
            <svg viewBox="0 0 300 18" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 9H300" stroke="var(--line)" />
              {[0, 75, 150, 225, 300].map(x =>
                <path key={x} d={'M' + x + ' 3v12'} stroke="var(--line)" />)}
              <rect y="5" width={292 * values[row] / max} height="8" rx="3" fill="currentColor" />
            </svg>
            <b>{values[row]}</b>
          </div>
        ))}
      </div>;
    })}
  </div>;
}

export function GeographyWorkbench({ courseId, lessons }: {
  courseId: string;
  lessons: readonly Investigation[];
}) {
  const [active, setActive] = useState(0);
  const [choices, setChoices] = useState<Record<number, number>>({});
  const [visited, setVisited] = useState<Record<number, number[]>>({});
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const code = (index: number) => String(index + 1).padStart(2, '0');
  const items = lessons.map(({ title, quiz }, i) => ({
    id: code(i), chapterTag: code(i) + ' · ' + title,
    prompt: quiz.prompt, explain: quiz.explain, answer: String(quiz.correct),
    choices: quiz.options.map((label, j) => ({ id: String(j), label })),
    onReviewChapter: () => setActive(i),
  }));

  const chapters: CourseChapter[] = lessons.map((lesson, i) => {
    const selected = choices[i] ?? 0;
    const sample = lesson.samples[selected];
    const seen = visited[i] ?? [0];
    return {
      id: courseId + '-' + code(i), code: code(i), title: lesson.title,
      mission: {
        prompt: '依次选择三组样本，比较' + lesson.measures[2].split('（')[0] + '的变化。',
        done: seen.length === lesson.samples.length,
        doneLabel: '已完成 · ' + lesson.conclusion,
      },
      canvas: () => (
        <ExhibitFrame code={code(i)} title={lesson.concept} variant="gallery" meta="示例数据 · 对照"
          footer={<div className="geo-key">实色为当前样本 · 各指标从零起算，按行组独立定标</div>}>
          <Comparison lesson={lesson} selected={selected} />
        </ExhibitFrame>
      ),
      readout: () => <>
        <p className="earth-question">{lesson.question}</p>
        <div className="earth-prose-head">
          <h3>{lesson.conclusion}</h3><span className="earth-prose-tag">{lesson.title}</span>
        </div>
        <p className="earth-conclusion">{lesson.principle}</p>
        <div className="earth-facts-inline">
          {lesson.measures.map((label, j) =>
            <div key={label}><span>{label}</span><strong>{sample[j + 1]}</strong></div>)}
        </div>
        <div className="earth-side-controls">
          <div className="earth-side-buttons" role="group" aria-label="选择样本">
            {lesson.samples.map(([name], j) =>
              <button key={name} type="button" className="button compact" aria-pressed={selected === j}
                onClick={() => {
                  setChoices(prev => ({ ...prev, [i]: j }));
                  setVisited(prev => ({ ...prev, [i]: [...new Set([...(prev[i] ?? [0]), j])] }));
                }}>{name}</button>)}
          </div>
          <p className="geo-formula">{lesson.formula}</p>
        </div>
      </>,
    };
  });
  chapters.push({
    id: courseId + '-quiz', code: code(lessons.length), title: '随堂测验',
    render: () => <ExercismQuiz items={items} answers={answers}
      onAnswer={(id, answer) => setAnswers(prev => ({ ...prev, [id]: answer }))}
      onReset={() => setAnswers({})} />,
  });
  return <CourseChapterDeck courseId={courseId} chapters={chapters}
    activeIndex={active} onChapterChange={setActive} />;
}

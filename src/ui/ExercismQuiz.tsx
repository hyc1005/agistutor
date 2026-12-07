import { useState } from 'react';

export type QuizChoice = {
  id: string;
  label: string;
};

export type QuizQuestion = {
  id: string;
  prompt: string;
  choices: readonly QuizChoice[];
  answer: string;
  explain: string;
};

const KEYCAPS = ['A', 'B', 'C', 'D', 'E'] as const;

export function ExercismQuiz({
  items,
  answers,
  onAnswer,
  onReset,
  practiceHref,
  practiceLabel = '进入 RustGIS 实操 →',
}: {
  items: readonly QuizQuestion[];
  answers: Record<string, string>;
  onAnswer: (questionId: string, choiceId: string) => void;
  onReset: () => void;
  practiceHref?: string;
  practiceLabel?: string;
}) {
  const [index, setIndex] = useState(0);
  const [showSummary, setShowSummary] = useState(false);

  const answeredCount = items.filter((q) => answers[q.id] !== undefined).length;
  const correctCount = items.filter((q) => answers[q.id] === q.answer).length;
  const current = items[index] ?? items[0];
  const picked = answers[current.id];
  const isCorrect = picked === current.answer;
  const isLast = index === items.length - 1;

  if (showSummary && answeredCount === items.length) {
    return (
      <div className="ex-quiz">
        <div className="ex-quiz-rail">
          <span className="ex-quiz-counter">自测完成</span>
          <div className="ex-quiz-dots" role="group" aria-label="点击题号回看">
            {items.map((item, idx) => {
              const ok = answers[item.id] === item.answer;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`ex-quiz-dot ${ok ? 'is-correct' : 'is-wrong'}`}
                  title={`回看第 ${idx + 1} 题`}
                  onClick={() => {
                    setIndex(idx);
                    setShowSummary(false);
                  }}
                >
                  {ok ? '✓' : '×'}
                </button>
              );
            })}
          </div>
        </div>

        <div className="ex-quiz-summary" aria-live="polite">
          <div className="ex-quiz-score">{correctCount} / {items.length}</div>
          <h3 className="ex-quiz-summary-title">
            {correctCount === items.length ? '全部答对' : `答对 ${correctCount} 题，点上方红叉可回看解析`}
          </h3>
          <p className="ex-quiz-summary-desc">
            概念检验已完成。点击下方按钮可以进入桌面端 RustGIS 实操，或者重置再练一遍。
          </p>
          <div className="ex-quiz-summary-actions">
            <button
              type="button"
              className="button compact"
              onClick={() => {
                onReset();
                setIndex(0);
                setShowSummary(false);
              }}
            >
              重新作答
            </button>
            {practiceHref && (
              <a className="button primary compact" href={practiceHref}>
                {practiceLabel}
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="ex-quiz">
      <div className="ex-quiz-rail">
        <span className="ex-quiz-counter" aria-live="polite">
          题目 {index + 1} / {items.length}
        </span>
        <div className="ex-quiz-dots" role="group" aria-label="切换题目">
          {items.map((item, idx) => {
            const ans = answers[item.id];
            const state = ans === undefined ? '' : ans === item.answer ? 'is-correct' : 'is-wrong';
            return (
              <button
                key={item.id}
                type="button"
                className={`ex-quiz-dot ${state}${idx === index ? ' is-current' : ''}`}
                aria-current={idx === index ? 'step' : undefined}
                aria-label={`第 ${idx + 1} 题`}
                onClick={() => setIndex(idx)}
              >
                {ans === undefined ? idx + 1 : ans === item.answer ? '✓' : '×'}
              </button>
            );
          })}
        </div>
      </div>

      <p className="ex-quiz-prompt">{current.prompt}</p>

      <div className="ex-quiz-options" role="group" aria-label={current.prompt}>
        {current.choices.map((choice, cIdx) => {
          const isPicked = picked === choice.id;
          const cls =
            picked === undefined
              ? ''
              : choice.id === current.answer
                ? 'is-correct'
                : isPicked
                  ? 'is-wrong'
                  : '';
          return (
            <button
              key={choice.id}
              type="button"
              className={`ex-quiz-option ${cls}`}
              aria-pressed={isPicked}
              onClick={() => onAnswer(current.id, choice.id)}
            >
              <span className="ex-quiz-keycap" aria-hidden="true">{KEYCAPS[cIdx] ?? cIdx + 1}</span>
              <span>{choice.label}</span>
            </button>
          );
        })}
      </div>

      {picked !== undefined && (
        <div className={`ex-quiz-feedback ${isCorrect ? 'is-correct' : 'is-wrong'}`} aria-live="polite">
          <p>
            <strong>{isCorrect ? '回答正确。' : '不太对。'}</strong>
            {current.explain}
          </p>
          {!isLast ? (
            <button type="button" className="button primary compact" onClick={() => setIndex(index + 1)}>
              下一题 →
            </button>
          ) : answeredCount === items.length ? (
            <button type="button" className="button primary compact" onClick={() => setShowSummary(true)}>
              查看成绩 →
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}

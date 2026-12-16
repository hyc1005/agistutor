import { useState } from 'react';
import { pickText, useLocale } from '../i18n';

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
  /** Optional linked chapter label shown above the prompt for chapter continuity. */
  chapterTag?: string;
  /** Optional callback to jump directly back to the linked chapter canvas. */
  onReviewChapter?: () => void;
};

const KEYCAPS = ['A', 'B', 'C', 'D', 'E'] as const;

export function ExercismQuiz({
  items,
  answers,
  onAnswer,
  onReset,
  practiceHref,
  practiceLabel,
}: {
  items: readonly QuizQuestion[];
  answers: Record<string, string>;
  onAnswer: (questionId: string, choiceId: string) => void;
  onReset: () => void;
  practiceHref?: string;
  practiceLabel?: string;
}) {
  const [locale] = useLocale();
  const [index, setIndex] = useState(0);
  const [showSummary, setShowSummary] = useState(false);
  const resolvedPracticeLabel = practiceLabel ?? pickText(locale, '进入 RustGIS 实操 →', 'Open RustGIS Lab →');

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
          <div className="ex-quiz-segments" role="group" aria-label={pickText(locale, '点击题号回看', 'Review question')}>
            {items.map((item, idx) => {
              const ok = answers[item.id] === item.answer;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`ex-quiz-seg ${ok ? 'is-correct' : 'is-wrong'}`}
                  title={pickText(locale, `回看第 ${idx + 1} 题（${ok ? '正确' : '错误'}）`, `Review question ${idx + 1} (${ok ? 'correct' : 'wrong'})`)}
                  aria-label={pickText(locale, `回看第 ${idx + 1} 题（${ok ? '正确' : '错误'}）`, `Review question ${idx + 1} (${ok ? 'correct' : 'wrong'})`)}
                  onClick={() => {
                    setIndex(idx);
                    setShowSummary(false);
                  }}
                >
                  <span className="ex-quiz-seg-mark" aria-hidden="true">{ok ? '✓' : '×'}</span>
                </button>
              );
            })}
          </div>
          <span className="ex-quiz-counter">{pickText(locale, '已完成', 'Done')}</span>
        </div>

        <div className="ex-quiz-summary" aria-live="polite">
          <div className="ex-quiz-score">{correctCount} / {items.length}</div>
          <h3 className="ex-quiz-summary-title">
            {correctCount === items.length
              ? pickText(locale, '全部答对', 'All correct')
              : pickText(locale, `答对 ${correctCount} 题，点上方 × 回看解析`, `${correctCount} correct — click × above to review`)}
          </h3>
          <p className="ex-quiz-summary-desc">
            {pickText(locale, '可以直接进入 RustGIS 实操，或重置再做一遍。', 'Continue to the RustGIS desktop lab, or reset to try again.')}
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
              {pickText(locale, '重新作答', 'Retry')}
            </button>
            {practiceHref && (
              <a className="button primary compact" href={practiceHref}>
                {resolvedPracticeLabel}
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
        <div className="ex-quiz-segments" role="group" aria-label={pickText(locale, '切换题目', 'Switch question')}>
          {items.map((item, idx) => {
            const ans = answers[item.id];
            const state = ans === undefined ? '' : ans === item.answer ? 'is-correct' : 'is-wrong';
            const statusText = ans === undefined
              ? pickText(locale, '未作答', 'unanswered')
              : ans === item.answer
                ? pickText(locale, '正确', 'correct')
                : pickText(locale, '错误', 'wrong');
            return (
              <button
                key={item.id}
                type="button"
                className={`ex-quiz-seg ${state}${idx === index ? ' is-current' : ''}`}
                aria-current={idx === index ? 'step' : undefined}
                title={pickText(locale, `第 ${idx + 1} 题（${statusText}）`, `Question ${idx + 1} (${statusText})`)}
                aria-label={pickText(locale, `第 ${idx + 1} 题（${statusText}）`, `Question ${idx + 1} (${statusText})`)}
                onClick={() => setIndex(idx)}
              >
                {ans !== undefined && (
                  <span className="ex-quiz-seg-mark" aria-hidden="true">
                    {ans === item.answer ? '✓' : '×'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <span className="ex-quiz-counter" aria-live="polite">
          {String(index + 1).padStart(2, '0')} / {String(items.length).padStart(2, '0')}
        </span>
      </div>

      {current.chapterTag && (
        <div className="ex-quiz-chapter-row">
          {current.onReviewChapter ? (
            <button
              type="button"
              className="ex-quiz-chapter-link"
              onClick={current.onReviewChapter}
            >
              <span>回看 {current.chapterTag}</span>
              <span aria-hidden="true">↗</span>
            </button>
          ) : (
            <span className="ex-quiz-chapter-tag">{current.chapterTag}</span>
          )}
        </div>
      )}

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
            <strong>{isCorrect ? pickText(locale, '正确。', 'Correct. ') : pickText(locale, '不对。', 'Not quite. ')}</strong>
            {current.explain}
          </p>
          {!isLast ? (
            <button type="button" className="button primary compact" onClick={() => setIndex(index + 1)}>
              {pickText(locale, '下一题 →', 'Next →')}
            </button>
          ) : answeredCount === items.length ? (
            <button type="button" className="button primary compact" onClick={() => setShowSummary(true)}>
              {pickText(locale, '查看成绩 →', 'See score →')}
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}

import type { ReactNode } from 'react';
import { pickText, useLocale } from '../i18n';
import { useMotionClock, useMotionClockState } from '../motion';
import { UiTooltip } from './Tooltip';

/**
 * Unified teaching stage container for all interactive GIS courses.
 * Standardizes the drafting-grid backdrop, top kicker/controls header,
 * optional MotionClock playback controls, and bottom dock so new courses
 * only implement their domain visualization.
 */
export function StageShell({
  kicker,
  controls,
  dock,
  showClockControls = false,
  className = '',
  children,
}: {
  kicker: ReactNode;
  controls?: ReactNode;
  dock?: ReactNode;
  showClockControls?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const clock = useMotionClock();
  const { paused } = useMotionClockState(clock);
  const [locale] = useLocale();

  return (
    <div className={`visual-stage ${className}`.trim()}>
      <div className="stage-header">
        <span className="stage-kicker">{kicker}</span>
        {(controls || showClockControls) && (
          <div className="stage-header-actions">
            {controls}
            {showClockControls && (
              <div className="stage-clock-controls" role="group" aria-label={pickText(locale, '动画播放控制', 'Animation playback controls')}>
                <UiTooltip label={paused ? pickText(locale, '继续播放动画', 'Resume animation') : pickText(locale, '暂停动画', 'Pause animation')}>
                  <button
                    type="button"
                    className="button compact stage-clock-btn"
                    aria-label={paused ? pickText(locale, '继续播放动画', 'Resume animation') : pickText(locale, '暂停动画', 'Pause animation')}
                    aria-pressed={paused}
                    onClick={() => (paused ? clock.resume() : clock.pause())}
                  >
                    {paused ? '▶' : '⏸'}
                  </button>
                </UiTooltip>
                <UiTooltip label={pickText(locale, '重播本步动画', 'Replay this step')}>
                  <button
                    type="button"
                    className="button compact stage-clock-btn"
                    aria-label={pickText(locale, '重播本步动画', 'Replay this step')}
                    onClick={() => clock.replay()}
                  >
                    ↻
                  </button>
                </UiTooltip>
              </div>
            )}
          </div>
        )}
      </div>
      {children}
      {dock && <div className="stage-dock">{dock}</div>}
    </div>
  );
}

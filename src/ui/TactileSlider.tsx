import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import '../styles/tactile-slider.css';

export type TactileSliderProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  valueText?: string;
  ariaLabel?: string;
  onChange: (next: number) => void;
};

function snapToStep(raw: number, min: number, max: number, step: number): number {
  const clamped = Math.max(min, Math.min(max, raw));
  const snapped = min + Math.round((clamped - min) / step) * step;
  const bounded = Math.max(min, Math.min(max, snapped));
  // Avoid floating-point tails like 0.30000000000000004
  const decimals = step < 1 ? Math.min(4, Math.ceil(-Math.log10(step))) : 0;
  return decimals > 0 ? Number(bounded.toFixed(decimals)) : Math.round(bounded);
}

/**
 * Precision Scrub-Bar Slider:
 * - Zero circular thumb; uses a GPU-composited scaleX fill + 2px vertical vernier hairline.
 * - Full-track pointer capture for smooth continuous dragging anywhere on the bar.
 * - Full WAI-ARIA slider keyboard semantics (Arrow, PageUp/Down, Home/End).
 */
export function TactileSlider({
  label,
  value,
  min,
  max,
  step = 1,
  valueText,
  ariaLabel,
  onChange,
}: TactileSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const span = max - min || 1;
  const ratio = Math.max(0, Math.min(1, (value - min) / span));
  const showZeroMark = min < 0 && max > 0;
  const zeroPct = showZeroMark ? ((0 - min) / span) * 100 : 0;

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const t = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const next = snapToStep(min + t * span, min, max, step);
      if (next !== value) onChange(next);
    },
    [min, max, span, step, value, onChange],
  );

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragging(false);
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const coarse = step * (e.shiftKey ? 5 : 1);
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = value + coarse;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = value - coarse;
    else if (e.key === 'PageUp') next = value + step * 5;
    else if (e.key === 'PageDown') next = value - step * 5;
    else if (e.key === 'Home') next = min;
    else if (e.key === 'End') next = max;

    if (next !== null) {
      e.preventDefault();
      const snapped = snapToStep(next, min, max, step);
      if (snapped !== value) onChange(snapped);
    }
  };

  const readout = valueText ?? String(value);

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel ?? label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={readout}
      className={`tactile-slider${dragging ? ' is-dragging' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
    >
      <div
        className="tactile-slider-fill"
        style={{ transform: `scaleX(${ratio})` }}
        aria-hidden="true"
      />
      {showZeroMark && (
        <span
          className="tactile-slider-zero"
          style={{ left: `${zeroPct}%` }}
          aria-hidden="true"
        />
      )}
      {ratio > 0.005 && ratio < 0.995 && (
        <span
          className="tactile-slider-edge"
          style={{ left: `${(ratio * 100).toFixed(2)}%` }}
          aria-hidden="true"
        />
      )}
      <span className="tactile-slider-label">{label}</span>
      <strong className="tactile-slider-value">{readout}</strong>
    </div>
  );
}

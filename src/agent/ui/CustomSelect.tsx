import { Keyline } from './Keyline';
import { useEffect, useId, useRef, useState } from 'react';

export interface CustomSelectOption<T extends string = string> {
  value: T;
  label: string;
  meta?: string;
}

export function CustomSelect<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  id,
  className = '',
  disabled = false,
  placement = 'down',
}: {
  value: T;
  options: readonly CustomSelectOption<T>[];
  onChange: (next: T) => void;
  ariaLabel?: string;
  id?: string;
  className?: string;
  disabled?: boolean;
  placement?: 'down' | 'up';
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, options.findIndex((o) => o.value === value)),
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selected = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    setActiveIndex(Math.max(0, options.findIndex((o) => o.value === value)));

    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, options, value]);

  function handleTriggerKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        setActiveIndex((idx) => (idx + 1) % options.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        setActiveIndex((idx) => (idx - 1 + options.length) % options.length);
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (open && options[activeIndex]) {
        onChange(options[activeIndex].value);
        setOpen(false);
      } else {
        setOpen((prev) => !prev);
      }
    }
  }

  return (
    <div ref={rootRef} className={`agent-select${open ? ' is-open' : ''}${placement === 'up' ? ' is-up' : ''}${disabled ? ' is-disabled' : ''}${className ? ` ${className}` : ''}`}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        className="agent-select-trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => { if (!disabled) setOpen((prev) => !prev); }}
        onKeyDown={(e) => { if (!disabled) handleTriggerKeyDown(e); }}
      >
        <span className="agent-select-value">{selected?.label ?? ''}</span>
        <span className="agent-select-caret" aria-hidden="true">
          <Keyline name="chevron-down" size={14} />
        </span>
      </button>

      {open && (
        <div id={listboxId} role="listbox" className="agent-select-menu agent-scroll">
          {options.map((opt, index) => {
            const isSelected = opt.value === value;
            const isHighlighted = index === activeIndex;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={`agent-select-option${isSelected ? ' is-selected' : ''}${isHighlighted ? ' is-highlighted' : ''}`}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                <span className="agent-select-option-main">
                  <span className="agent-select-option-label">{opt.label}</span>
                  {opt.meta && <span className="agent-select-option-meta">{opt.meta}</span>}
                </span>
                {isSelected && (
                  <span className="agent-select-check" aria-hidden="true">
                    <Keyline name="check" size={15} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

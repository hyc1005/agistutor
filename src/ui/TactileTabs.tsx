import { Tabs } from '@base-ui/react/tabs';
import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';

export type TactileTabItem<T extends string> = {
  value: T;
  label: ReactNode;
};

export function TactileTabs<T extends string>({
  value,
  onValueChange,
  items,
  layoutId,
  ariaLabel,
  className = '',
}: {
  value: T;
  onValueChange: (next: T) => void;
  items: TactileTabItem<T>[];
  layoutId: string;
  ariaLabel?: string;
  className?: string;
}) {
  const reduced = useReducedMotion();

  return (
    <Tabs.Root value={value} onValueChange={next => onValueChange(next as T)}>
      <Tabs.List aria-label={ariaLabel} className={`ui-tabs-list ${className}`.trim()}>
        {items.map(item => {
          const active = item.value === value;
          return (
            <Tabs.Tab key={item.value} value={item.value} className="ui-tabs-trigger">
              {active && (
                <motion.span
                  layoutId={layoutId}
                  className="ui-tabs-indicator"
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 460, damping: 36, mass: 0.8 }
                  }
                />
              )}
              {item.label}
            </Tabs.Tab>
          );
        })}
      </Tabs.List>
    </Tabs.Root>
  );
}

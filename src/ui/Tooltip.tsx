import { Tooltip } from '@base-ui/react/tooltip';
import type { ReactElement, ReactNode } from 'react';

export function UiTooltipProvider({ children }: { children: ReactNode }) {
  return <Tooltip.Provider delay={350} closeDelay={80}>{children}</Tooltip.Provider>;
}

export function UiTooltip({
  label,
  side = 'bottom',
  sideOffset = 8,
  children,
}: {
  label: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  sideOffset?: number;
  children: ReactElement;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal>
        <Tooltip.Positioner side={side} sideOffset={sideOffset} className="ui-tooltip-positioner">
          <Tooltip.Popup className="ui-tooltip-popup">{label}</Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

import type { ReactNode } from 'react';
import { TactileSlider } from '../../../ui/TactileSlider';

export const styles = ['A　科学出版', 'B　现代交互', 'C　精细制图'];
export const actions = [
  [null, null, null],
  ['查看数据', '查看权重', null],
  ['对比曲线', null, '查看原点'],
] as const;

export type Action = NonNullable<(typeof actions)[number][number]> | '放大原图';
export type Detail = { index: number; action: Action };

export type Mode = {
  variants: number[];
  detail: Detail | null;
  available: (typeof actions)[number];
  open: (target: Detail | null) => void;
  embedded?: boolean;
};

export function Plates({
  variants,
  detail,
  available,
  open,
  embedded,
  children,
}: Mode & { children: (i: number) => ReactNode }) {
  return (
    <div className="vl-plates" data-many={variants.length > 1}>
      {variants.map((i) => {
        const action = available[i];
        return (
          <figure key={i} className={'vl-plate vl-' + i}>
            {!embedded && (
              <figcaption>
                <strong>{styles[i]}</strong>
                {detail ? (
                  <button type="button" onClick={() => open(null)}>
                    返回原图
                  </button>
                ) : (
                  <span>
                    {action && (
                      <button
                        type="button"
                        data-action={action}
                        onClick={() => open({ index: i, action })}
                      >
                        {action}
                      </button>
                    )}
                    <button
                      type="button"
                      data-action="放大原图"
                      onClick={() => open({ index: i, action: '放大原图' })}
                    >
                      放大原图
                    </button>
                  </span>
                )}
              </figcaption>
            )}
            {children(i)}
          </figure>
        );
      })}
    </div>
  );
}

export function Slider({
  name,
  value,
  min,
  max,
  step = 1,
  change,
}: {
  name: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  change: (n: number) => void;
}) {
  return <TactileSlider label={name} {...{ min, max, step, value }} onChange={change} />;
}

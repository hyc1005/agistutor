import { useLayoutEffect, useRef, useState, type SVGProps } from 'react';

/** Let a wide column add distance between samples instead of stretching the chart vertically. */
export function usePlotWidth(minWidth: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(minWidth);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.max(minWidth, Math.round(entry.contentRect.width * 0.88)));
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [minWidth]);
  return { ref, width };
}

/** Keep labels at reading size while the coordinate system scales with the column. */
export function PlotSvg(props: SVGProps<SVGSVGElement>) {
  const ref = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const svg = ref.current!;
    const update = () => {
      const scale = svg.getScreenCTM()?.a;
      if (scale && scale > 0) {
        svg.style.setProperty('--plot-label', `${13.2 / scale}px`);
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(svg);
    return () => observer.disconnect();
  }, [props.viewBox]);
  return <svg {...props} ref={ref} />;
}

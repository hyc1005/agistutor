import {useLayoutEffect, useRef, useState} from 'react';
import {finishMs, nextOffset, previewMarkdown} from './stream-text.ts';

// Keep the clock independent of transport updates, even for bursts faster than a frame.
export function useStreamText(content:string, streaming:boolean) {
  const [visible,setVisible] = useState(() => streaming ? 0 : content.length);
  const clock = useRef({content, live:streaming, offset:visible, frame:0, previous:0, deadline:0});
  const busy = clock.current.live && (streaming || visible < content.length);
  useLayoutEffect(() => {
    const state = clock.current;
    if (!busy) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    function flush() {
      if (!motion.matches && !document.hidden) return;
      cancelAnimationFrame(state.frame);
      state.frame = 0;
      state.offset = state.content.length;
      setVisible(state.offset);
    }
    motion.addEventListener('change',flush);
    document.addEventListener('visibilitychange',flush);
    return () => {
      cancelAnimationFrame(state.frame);
      state.frame = 0;
      motion.removeEventListener('change',flush);
      document.removeEventListener('visibilitychange',flush);
    };
  }, [busy]);

  useLayoutEffect(() => {
    const state = clock.current;
    if (!state.live) return;
    const corrected = !content.startsWith(state.content);
    state.content = content;
    if (!streaming && !state.deadline) state.deadline = performance.now()+finishMs;
    if (corrected || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cancelAnimationFrame(state.frame);
      state.frame = 0;
      state.offset = content.length;
      setVisible(state.offset);
      return;
    }
    function tick(now:number) {
      state.frame = 0;
      const elapsed = now-state.previous;
      if (elapsed >= 32 || (state.deadline && now >= state.deadline)) {
        const dt = Math.min(48, elapsed);
        const left = state.deadline ? state.deadline-now+dt : undefined;
        state.offset = nextOffset(state.content,state.offset,dt,left);
        state.previous = now;
        setVisible(state.offset);
      }
      if (state.offset < state.content.length) state.frame = requestAnimationFrame(tick);
    }
    if (!state.frame && state.offset < content.length) state.frame = requestAnimationFrame(tick);
  }, [content,streaming]);

  return {busy, text:busy ? previewMarkdown(content.slice(0,visible)) : content};
}

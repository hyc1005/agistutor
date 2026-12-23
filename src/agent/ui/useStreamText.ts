import {useLayoutEffect, useRef, useState} from 'react';
import {finishMs, nextOffset, previewMarkdown} from './stream-text.ts';
import {useReplyPreferences} from './reply-prefs';

// Keep the clock independent of transport updates, even for bursts faster than a frame.
export function useStreamText(content:string, streaming:boolean, overrideSpeed?:number) {
  const prefs = useReplyPreferences();
  const targetSpeed = overrideSpeed ?? prefs.speed;
  const motionEnabled = prefs.motion;
  const [visible,setVisible] = useState(() => streaming ? 0 : content.length);
  const clock = useRef({
    content,
    live:streaming,
    offset:visible,
    frame:0,
    previous:0,
    deadline:0,
    speed:targetSpeed,
    motion:motionEnabled,
  });
  clock.current.speed = targetSpeed;
  clock.current.motion = motionEnabled;
  const busy = clock.current.live && (streaming || visible < content.length);
  useLayoutEffect(() => {
    const state = clock.current;
    if (!busy) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    function flush() {
      if (state.motion && !motion.matches && !document.hidden) return;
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
    if (corrected || !state.motion || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cancelAnimationFrame(state.frame);
      state.frame = 0;
      state.offset = content.length;
      setVisible(state.offset);
      return;
    }
    function tick(now:number) {
      state.frame = 0;
      const elapsed = now-state.previous;
      const interval = Math.max(24, Math.min(120, Math.round(1000 / Math.max(10, state.speed))));
      if (elapsed >= interval || (state.deadline && now >= state.deadline)) {
        const dt = Math.min(Math.max(48, interval), elapsed);
        const left = state.deadline ? state.deadline-now+dt : undefined;
        state.offset = nextOffset(state.content,state.offset,dt,left,state.speed);
        state.previous = now;
        setVisible(state.offset);
      }
      if (state.offset < state.content.length) state.frame = requestAnimationFrame(tick);
    }
    if (!state.frame && state.offset < content.length) state.frame = requestAnimationFrame(tick);
  }, [content,streaming,motionEnabled,targetSpeed]);

  return {busy, text:busy ? previewMarkdown(content.slice(0,visible)) : content};
}

import {useCallback, useRef, useState, type UIEvent} from 'react';

// Follow only the chat viewport. Never scroll the lesson or map behind it.
export function useReplyScroll() {
  const ref = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const [showLatest,setShowLatest] = useState(false);

  function followLatest(value:boolean) {
    if (following.current === value) return;
    following.current = value;
    setShowLatest(!value);
  }
  const scrollToLatest = useCallback(() => {
    const el = ref.current;
    if (following.current && el) el.scrollTop = el.scrollHeight;
  },[]);
  function onScroll({currentTarget:el}:UIEvent<HTMLDivElement>) {
    const gap = el.scrollHeight-el.clientHeight-el.scrollTop;
    if (gap <= 2) followLatest(true);
    else if (gap > 12) followLatest(false);
  }
  function jumpToLatest() {
    followLatest(true);
    scrollToLatest();
  }
  return {logProps:{ref,onScroll}, showLatest, followLatest, scrollToLatest, jumpToLatest};
}

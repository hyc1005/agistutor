import { useState } from 'react';

export function isHandheldPractice() {
  const navigatorWithHints = navigator as Navigator & { userAgentData?: { mobile: boolean } };
  return navigatorWithHints.userAgentData?.mobile === true ||
    /Android|iPhone|iPad|iPod|Windows Phone/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function DesktopPracticeNotice({ review }: { review: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const link = location.href;
  return <main className="layout practice-notice">
    <h1>本节实操需要使用电脑</h1>
    <p>请在电脑浏览器中打开本页。</p>
    <div className="study-controls">
      <a className="button" href={review}>返回概念讲解</a>
      <button type="button" className="button primary" onClick={async () => {
        try { await navigator.clipboard.writeText(link); setState('copied'); }
        catch { setState('manual'); }
      }}>复制实操链接</button>
    </div>
    {state === 'copied' && <p role="status">实操链接已复制。</p>}
    {state === 'manual' && <label>请手动复制实操链接 <input readOnly value={link} onFocus={event => event.currentTarget.select()} /></label>}
  </main>;
}

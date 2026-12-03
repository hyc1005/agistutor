import { useState } from 'react';
import { pickText, useLocale } from './i18n';

export function isHandheldPractice() {
  const navigatorWithHints = navigator as Navigator & { userAgentData?: { mobile: boolean } };
  return navigatorWithHints.userAgentData?.mobile === true ||
    /Android|iPhone|iPad|iPod|Windows Phone/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function DesktopPracticeNotice({ review }: { review: string }) {
  const [locale] = useLocale();
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const link = location.href;
  return <main className="layout practice-notice">
    <h1>{pickText(locale, '本节实操需要使用电脑', 'Desktop Browser Required for This Lab')}</h1>
    <p>{pickText(locale, '请在电脑浏览器中打开本页。', 'Please open this lab in a desktop browser to run RustGIS hands-on tools.')}</p>
    <div className="study-controls">
      <a className="button" href={review}>{pickText(locale, '返回概念讲解', 'Back to Concept Lesson')}</a>
      <button type="button" className="button primary" onClick={async () => {
        try { await navigator.clipboard.writeText(link); setState('copied'); }
        catch { setState('manual'); }
      }}>{pickText(locale, '复制实操链接', 'Copy Lab Link')}</button>
    </div>
    {state === 'copied' && <p role="status">{pickText(locale, '实操链接已复制。', 'Lab link copied.')}</p>}
    {state === 'manual' && <label>{pickText(locale, '请手动复制实操链接', 'Copy the lab link manually')} <input readOnly value={link} onFocus={event => event.currentTarget.select()} /></label>}
  </main>;
}

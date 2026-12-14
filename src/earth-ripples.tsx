import { useState } from 'react';
import { pickText, useLocale } from './i18n';
import './styles/earth-course.css';

export function RippleLab() {
  const [locale] = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  const [reverse, setReverse] = useState(false);
  const gentle = t('缓坡 · 迎流', 'Gentle · upstream');
  const steep = t('陡坡 · 背流', 'Steep · downstream');
  return <>
    <svg className="geo-figure" viewBox="0 0 480 218" role="img" aria-label={t('水流与沙床波痕剖面', 'Current ripples in cross section')}>
      <rect width="480" height="218" fill="#124951"/>
      <g transform={reverse ? 'translate(480 0) scale(-1 1)' : undefined}>
        {[0,1,2,3,4].map(i => <path key={i} d="M-30 48 Q64 52 125 37 T280 40 T530 41" transform={`translate(0 ${i*15})`} stroke="#92efdc" strokeOpacity=".3" fill="none"/>)}
        {[-138,22,182,342].map(x => <g key={x} transform={`translate(${x} 0)`}>
          <path d="M0 163 Q45 163 119 106 L160 163 V220 H0Z" fill="#eeb76c"/>
          {[0,1,2,3,4,5].map(i=><path key={i} d="M0 163 Q45 163 119 106 L160 163" transform={`translate(0 ${i*11})`} stroke="#9e552e" strokeOpacity=".55" strokeWidth="2" fill="none"/>)}
          <path d="M0 163 Q45 163 119 106 L160 163" fill="none" stroke="#ffdfa0" strokeWidth="3"/>
          {[0,1,2,3,4].map(i=><circle key={i} cx={124+i*8} cy={98+i*i*3} r="2.5" fill="#ffe1ad"/>)}
        </g>)}
        <path d="M160 24H320l-11 -6m11 6 -11 6" fill="none" stroke="white" strokeWidth="2"/>
      </g>
      <g textAnchor="middle" fontSize="15" fill="white" fontWeight="600">
        <text x={reverse?254:226} y="115">{gentle}</text><text x={reverse?110:370} y="91">{steep}</text>
      </g>
    </svg>
    <div className="geo-options">
      <button aria-pressed={reverse} onClick={()=>setReverse(true)}>← {t('向左流','Left')}</button>
      <button aria-pressed={!reverse} onClick={()=>setReverse(false)}>{t('向右流','Right')} →</button>
    </div>
    <output>{reverse ? t('沙粒沿左侧陡坡滑落，下游在左。','Sand falls left. Downstream is left.') : t('沙粒沿右侧陡坡滑落，下游在右。','Sand falls right. Downstream is right.')}</output>
  </>;
}

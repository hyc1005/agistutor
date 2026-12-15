import { ValleyLab, RockGallery } from './earth-field';
import { FossilLab, SedimentLab } from './earth-evidence';
import { lazy, Suspense, type ReactNode } from 'react';
import { pickText, useLocale } from './i18n';
import { Simulation } from './earth-simulations';
import { WaterLab } from './earth-water';

const Interior = lazy(() => import('./earth-interior'));
export function Experiment({ id, seismic }: { id: string; seismic: ReactNode }) {
  const [locale] = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);
  switch (id) {
    case 'water':
    case 'aquifer': return <WaterLab well={id==='aquifer'} />;
    case 'fossils': return <FossilLab />;
    case 'interior': return <>
      <Suspense fallback={<p>{t('正在载入地球剖面…','Loading cutaway…')}</p>}><Interior /></Suspense>
      <details><summary>{t('查看 P 波与 S 波速度剖面','Compare P and S wave speeds')}</summary>{seismic}</details>
    </>;
    case 'valley': return <ValleyLab />;
    case 'sediment': return <SedimentLab />;
    case 'rocks': return <RockGallery />;
    default: return <Simulation id={id} />;
  }
}

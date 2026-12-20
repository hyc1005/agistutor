import { specimens } from './earth-specimens';
import type { RockStateId } from './earth-interactive-stages';
import { SpecimenPreview } from './ui/SpecimenPreview';

type IgneousMode = 'basalt' | 'gabbro';

export function EarthRockPreview({
  rockState, igneousMode, setIgneousMode, carbonateProtolith, setCarbonateProtolith,
}: {
  rockState: RockStateId;
  igneousMode: IgneousMode;
  setIgneousMode: (mode: IgneousMode) => void;
  carbonateProtolith: boolean;
  setCarbonateProtolith: (carbonate: boolean) => void;
}) {
  if (rockState === 'magma' || rockState === 'sediment') return null;
  return (
    <div className="earth-rock-preview">
      {rockState === 'igneous' ? (
        <div className="earth-rock-lineage">
          <div className="earth-rock-subtabs" role="group" aria-label="对比喷出岩与侵入岩">
            <button type="button" className="button compact" aria-pressed={igneousMode === 'basalt'} onClick={() => setIgneousMode('basalt')}>
              喷出快冷 · 玄武岩
            </button>
            <button type="button" className="button compact" aria-pressed={igneousMode === 'gabbro'} onClick={() => setIgneousMode('gabbro')}>
              深部缓冷 · 辉长岩
            </button>
          </div>
          <SpecimenPreview {...specimens[igneousMode]} />
        </div>
      ) : rockState === 'sedimentary' ? (
        <div className="earth-rock-lineage">
          <div className="earth-rock-subtabs" role="group" aria-label="区分碎屑沉积岩与碳酸盐岩">
            <button type="button" className="button compact" aria-pressed={!carbonateProtolith} onClick={() => setCarbonateProtolith(false)}>
              碎屑成岩 · 砂岩
            </button>
            <button type="button" className="button compact" aria-pressed={carbonateProtolith} onClick={() => setCarbonateProtolith(true)}>
              浅海碳酸盐 · 石灰岩
            </button>
          </div>
          <SpecimenPreview {...(carbonateProtolith ? specimens.limestone : specimens.sandstone)} />
        </div>
      ) : rockState === 'metamorphic' && carbonateProtolith ? (
        <SpecimenPreview {...specimens.marble} />
      ) : (
        <SpecimenPreview {...specimens.gneiss} />
      )}
    </div>
  );
}

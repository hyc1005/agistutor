import { EarthCanvas } from './earth-canvas';
import { useState } from 'react';
import { EarthCutaway3D, type EarthLayerId } from './earth-3d';
import { useLocale } from './i18n';
import './styles/stage-earth.css';

type BiText = { zh: string; en: string };
const EARTH_LAYERS: readonly {
  id: EarthLayerId;
  kind: 'layer' | 'boundary';
  name: BiText;
  summary: BiText;
  depth: BiText;
  state: BiText;
}[] = [
  {
    id: 'crust',
    kind: 'layer',
    name: { zh: '地表与地壳', en: 'Surface & Crust' },
    summary: {
      zh: '最外侧的固态岩石圈层，大陆地壳通常比大洋地壳厚。',
      en: 'The solid outer crust is thicker on continents than beneath oceans.',
    },
    depth: { zh: '厚约 5–70 km', en: '5–70 km thick' },
    state: { zh: '固态岩石表层', en: 'Solid silicate shell' },
  },
  {
    id: 'mantle',
    kind: 'layer',
    name: { zh: '地幔', en: 'Mantle' },
    summary: {
      zh: '占地球体积约 84%，高温固态硅酸盐缓慢对流驱动板块运动。',
      en: 'About 84% of Earth’s volume; slow solid-state convection drives plate tectonics.',
    },
    depth: { zh: '深约 33–2,900 km', en: '33–2,900 km depth' },
    state: { zh: '高温固态（缓慢对流）', en: 'Hot solid (slow convection)' },
  },
  {
    id: 'outer-core',
    kind: 'layer',
    name: { zh: '外核', en: 'Outer Core' },
    summary: {
      zh: '地震横波在此完全消失，液态铁镍对流产生地球主磁场。',
      en: 'Seismic S-waves vanish here; convecting liquid iron-nickel generates Earth’s magnetic field.',
    },
    depth: { zh: '深约 2,900–5,150 km', en: '2,900–5,150 km depth' },
    state: { zh: '液态铁镍', en: 'Liquid iron-nickel' },
  },
  {
    id: 'inner-core',
    kind: 'layer',
    name: { zh: '内核', en: 'Inner Core' },
    summary: {
      zh: '虽达约 5,000 °C 以上，但超高压仍把铁镍压成致密固态球体。',
      en: 'Despite extreme heat (>5,000 °C), immense pressure keeps iron-nickel solid.',
    },
    depth: { zh: '深约 5,150–6,371 km', en: '5,150–6,371 km depth' },
    state: { zh: '超高压固态铁镍', en: 'Solid iron-nickel' },
  },
  {
    id: 'moho',
    kind: 'boundary',
    name: { zh: '莫霍面', en: 'Moho' },
    summary: {
      zh: 'P 波与 S 波波速同时突增，标志从低密度地壳进入致密地幔。',
      en: 'Both P- and S-wave speeds jump abruptly from crust into denser mantle.',
    },
    depth: { zh: '大陆下约 33 km（示例）', en: '~33 km continental example' },
    state: { zh: '地壳 / 地幔分界面', en: 'Crust / Mantle boundary' },
  },
  {
    id: 'gutenberg',
    kind: 'boundary',
    name: { zh: '古登堡面', en: 'Gutenberg' },
    summary: {
      zh: 'S 波突然消失、P 波骤降，是外核呈液态的最直接地震学证据。',
      en: 'S-waves disappear and P-waves drop sharply—direct proof of a liquid outer core.',
    },
    depth: { zh: '深约 2,900 km', en: '~2,900 km depth' },
    state: { zh: '地幔 / 外核分界面', en: 'Mantle / Outer Core boundary' },
  },
];


export default function Interior() {
  const [locale] = useLocale();
  const [layer, setLayer] = useState(EARTH_LAYERS[0]);
  return <>
    <EarthCanvas><EarthCutaway3D activeLayer={layer.id} /></EarthCanvas>
    <div className="geo-options">{EARTH_LAYERS.map(item =>
      <button key={item.id} aria-pressed={item === layer} onClick={() => setLayer(item)}>{item.name[locale]}</button>)}</div>
    <output>{layer.depth[locale]} · {layer.state[locale]}</output>
    <p>{layer.summary[locale]}</p>
  </>;
}

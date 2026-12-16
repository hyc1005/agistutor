import { assetUrl } from './base-url';
import { pickText, useLocale } from './i18n';

export function StaticPlate({ name, title }: { name: string; title: string }) {
  const [locale] = useLocale();
  return (
    <figure className="geo-static">
      <img src={assetUrl('data/earth-plates/' + name + '.webp')} alt={title} />
      <figcaption>
        {title} · {pickText(locale, '静态参考图（当前设备未启用 WebGL）', 'Static Reference Plate (WebGL unavailable)')}
      </figcaption>
    </figure>
  );
}

import { assetUrl } from './base-url';
import type { Era } from './earth-geologic-time';

// Keep decoded previews alive across era overviews (up to 6 periods) and adjacent prefetch.
const previews = new Map<string, Promise<HTMLImageElement>>();
const MAX_PREVIEWS = 10;

export function previewSrc(era: Era, size: 768 | 1152 = 768) {
  return era.image.replace(/\.[^.]+$/, '-' + size + '.webp');
}

export function loadImage(src: string, priority: 'high' | 'low' = 'high') {
  const image = new Image();
  image.fetchPriority = priority;
  image.src = assetUrl(src);
  return image.decode().then(() => image);
}

export function preview(era: Era, priority: 'high' | 'low' = 'high') {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const size = dpr >= 2 ? 1152 : 768;
  const src = previewSrc(era, size);
  let pending = previews.get(src);
  if (!pending) {
    pending = loadImage(src, priority)
      .catch(() => loadImage(era.image, priority))
      .catch(error => {
        if (previews.get(src) === pending) previews.delete(src);
        throw error;
      });
  }
  previews.delete(src);
  previews.set(src, pending);
  if (previews.size > MAX_PREVIEWS) previews.delete(previews.keys().next().value!);
  return pending;
}

export function prefetch(era?: Era) {
  if (era) void preview(era, 'low').catch(() => {});
}

export function prefetchGroup(eras: readonly Era[]) {
  for (const era of eras) prefetch(era);
}

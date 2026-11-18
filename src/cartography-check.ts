import type { RustProject } from './campus';

type RecordValue = Record<string, unknown>;
const object = (value: unknown): RecordValue | null => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : null;
const targets = [
  { name: 'Training AED', type: 'Point', property: 'fill', initial: [194, 55, 83], label: '教学 AED 点' },
  { name: 'Campus Paths', type: 'Polyline', property: 'stroke', initial: [87, 115, 193], label: '校园步道线' },
  { name: 'Campus Buildings', type: 'Polygon', property: 'fill', initial: [192, 204, 223], label: '校园建筑面' },
] as const;

function changedColor(project: RustProject | null, index: number): boolean {
  const map = project?.maps?.[project.active_map];
  const target = targets[index];
  if (!map || !Array.isArray(map.layers) || !target) return false;
  const matching = map.layers.filter(layer => layer.name === target.name && layer.dataset?.geometry_type === target.type);
  if (matching.length !== 1 || matching[0].visible !== true || !matching[0].dataset.features?.length) return false;
  const renderer = object(object(matching[0])?.renderer);
  const single = object(renderer?.Single);
  const color = single?.[target.property];
  return Array.isArray(color) && color.length >= 3 && color.slice(0, 3).every(value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 255)
    && color.slice(0, 3).some((value, i) => value !== target.initial[i]);
}

function missingLayout(project: RustProject | null): string[] {
  const layouts = object(project)?.layouts;
  if (!Array.isArray(layouts)) return ['地图布局'];
  const requirements = [['Text', '标题'], ['Legend', '图例'], ['NorthArrow', '指北针'], ['ScaleBar', '比例尺']] as const;
  let best: string[] = ['地图框', ...requirements.map(item => item[1])];
  for (const raw of layouts) {
    const elements = object(raw)?.elements;
    if (!Array.isArray(elements)) continue;
    const visible = elements.map(object).filter((item): item is RecordValue => !!item && item.visible === true);
    const frame = visible.find(item => { const data = object(object(item.kind)?.MapFrame); return data?.map === 'UC Davis' && typeof item.id === 'number'; });
    const missing: string[] = [];
    if (!frame) missing.push('校园地图框');
    for (const [kind, label] of requirements) {
      const found = visible.some(item => {
        const data = object(object(item.kind)?.[kind]);
        if (!data) return false;
        if (kind === 'Text') return typeof data.text === 'string' && !!data.text.trim();
        return !!frame && data.frame === frame.id;
      });
      if (!found) missing.push(label);
    }
    if (missing.length < best.length) best = missing;
    if (!missing.length) return [];
  }
  return best;
}

export function checkCartographyStep(step: number, project: RustProject | null): string | null {
  if (step >= 0 && step < targets.length) return changedColor(project, step) ? null : `尚未检测到${targets[step].label}的颜色改变。请确认图层可见，调整颜色后稍等片刻再检查。`;
  if (step === 3 || step === 4) {
    const missing = missingLayout(project);
    if (missing.length) return `布局中尚未检测到：${missing.join('、')}。请检查校园地图布局，操作后稍等片刻再检查。`;
    if (step === 4) {
      const unchanged = targets.filter((_, index) => !changedColor(project, index)).map(item => item.label);
      if (unchanged.length) return `请重新检查颜色：${unchanged.join('、')}。`;
    }
    return null;
  }
  return '无法检查当前步骤，请返回课程重试。';
}

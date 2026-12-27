import { createElement } from 'react';
import type { GisInlinePlugin } from '../types';
import { matchCoordsInProse, type ParsedCoordsData } from './parser';
import { CoordsBadge, CoordsDetailCard } from './CoordsBadge';

export { matchCoordsInProse, type ParsedCoordsData } from './parser';
export { CoordsBadge, CoordsDetailCard } from './CoordsBadge';

export const coordsInlinePlugin: GisInlinePlugin<ParsedCoordsData> = {
  id: 'coords',
  label: '经纬度坐标换算与轴顺序提示',
  enabledByDefault: true,
  match: matchCoordsInProse,
  render: ({ match, occurrenceIndex, instanceId, context }) =>
    createElement(CoordsBadge, {
      key: instanceId,
      match,
      occurrenceIndex,
      instanceId,
      context,
    }),
  renderExpandedCard: ({ match, instanceId, context }) =>
    createElement(CoordsDetailCard, {
      key: `card_${instanceId}`,
      cardId: `gis-coords-card-${instanceId}`,
      data: match.data,
      onClose: () => context.setActiveInstanceId(null),
    }),
};

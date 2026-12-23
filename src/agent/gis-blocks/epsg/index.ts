import { createElement } from 'react';
import type { GisInlinePlugin } from '../types';
import type { EpsgEntry } from './dictionary';
import { matchEpsgInProse } from './matcher';
import { EpsgBadge, EpsgDetailCard } from './EpsgBadge';

export { EPSG_DICTIONARY, lookupEpsg, type EpsgEntry, type EpsgAreaSuitability, type EpsgKind } from './dictionary';
export { matchEpsgInProse } from './matcher';
export { EpsgBadge, EpsgDetailCard } from './EpsgBadge';

export const epsgInlinePlugin: GisInlinePlugin<EpsgEntry> = {
  id: 'epsg',
  label: 'EPSG 坐标参考系说明',
  enabledByDefault: true,
  match: matchEpsgInProse,
  render: ({ match, occurrenceIndex, instanceId, context }) =>
    createElement(EpsgBadge, {
      key: instanceId,
      match,
      occurrenceIndex,
      instanceId,
      context,
    }),
  renderExpandedCard: ({ match, instanceId, context }) =>
    createElement(EpsgDetailCard, {
      key: `card_${instanceId}`,
      cardId: `gis-epsg-card-${instanceId}`,
      entry: match.data,
      onClose: () => context.setActiveInstanceId(null),
    }),
};

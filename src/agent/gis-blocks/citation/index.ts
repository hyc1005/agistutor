import { createElement } from 'react';
import type { GisInlinePlugin } from '../types';
import { getLocalKbSnapshot } from '../local-kb';
import type { CitationMatchData } from './model';
import { matchCitationsInProse } from './model';
import { CitationBadge, CitationCard } from './CitationBadge';

export {
  citationHref,
  citationLocationLabel,
  citationStatusMessage,
  matchCitationsInProse,
  type CitationMatchData,
} from './model';
export { CitationBadge, CitationCard } from './CitationBadge';

export const citationInlinePlugin: GisInlinePlugin<CitationMatchData> = {
  id: 'citation',
  label: '来源引用',
  enabledByDefault: true,
  match: (plainText) => {
    const kb = getLocalKbSnapshot();
    return kb ? matchCitationsInProse(plainText, kb) : [];
  },
  render: ({ match, occurrenceIndex, instanceId, context }) =>
    createElement(CitationBadge, { key: instanceId, match, occurrenceIndex, instanceId, context }),
  renderExpandedCard: ({ match, instanceId, context }) =>
    createElement(CitationCard, {
      key: 'card_' + instanceId,
      cardId: 'gis-citation-card-' + instanceId,
      data: match.data,
      onClose: () => context.setActiveInstanceId(null),
    }),
};

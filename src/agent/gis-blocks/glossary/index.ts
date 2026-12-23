import { createElement } from 'react';
import type { GisInlinePlugin } from '../types';
import { getLocalKbSnapshot } from '../local-kb';
import type { GlossaryMatchData } from './matcher';
import { matchGlossaryInProse } from './matcher';
import { GlossaryBadge, GlossaryCard } from './GlossaryBadge';

export { matchGlossaryInProse, type GlossaryMatchData } from './matcher';
export { GlossaryBadge, GlossaryCard } from './GlossaryBadge';

export const glossaryInlinePlugin: GisInlinePlugin<GlossaryMatchData> = {
  id: 'glossary',
  label: '专业术语说明',
  enabledByDefault: true,
  match: (plainText, context) => {
    const kb = getLocalKbSnapshot();
    return kb ? matchGlossaryInProse(plainText, kb, context?.contextText) : [];
  },
  render: ({ match, occurrenceIndex, instanceId, context }) =>
    createElement(GlossaryBadge, { key: instanceId, match, occurrenceIndex, instanceId, context }),
  renderExpandedCard: ({ match, instanceId, context }) =>
    createElement(GlossaryCard, {
      key: 'card_' + instanceId,
      cardId: 'gis-glossary-card-' + instanceId,
      data: match.data,
      onClose: () => context.setActiveInstanceId(null),
    }),
};

import type { IconName, MarkName } from './explore/icons';
import type { Kind } from './types';

// kept out of the client components so server pages can read it too
export const KIND_LABEL: Record<Kind, string> = {
  listed: 'Listed company', private: 'Company, no ticker on file', capital: 'Investor or round', asset: 'Plant, project or design',
  public: 'Government, lab or program', person: 'Person', topic: 'Topic', idea: 'Idea', stage: 'Stage',
};
/** The colour of its square in a graph, one of those the links have. */
export const KIND_TONE: Record<Kind, string> = { listed: 'supply', private: 'where', capital: 'fund', asset: 'own', public: 'rules', person: 'comp', topic: 'ideas', idea: 'ideas', stage: 'plain' };
export const KIND_ICON: Record<Kind, IconName | MarkName> = { listed: 'company', private: 'company', capital: 'money', asset: 'place', public: 'gov', person: 'person', topic: 'topic', idea: 'idea', stage: 'chain' };

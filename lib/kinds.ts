import type { Kind } from './types';

// kept out of the client components so server pages can read it too
export const KIND_LABEL: Record<Kind, string> = {
  listed: 'Listed company', private: 'Company, no ticker on file', capital: 'Investor or round', asset: 'Plant, project or design',
  public: 'Government, lab or program', person: 'Person', topic: 'Topic or need', idea: 'Idea', stage: 'Stage',
};

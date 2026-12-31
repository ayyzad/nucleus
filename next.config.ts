import type { NextConfig } from 'next';
import { BASE_PATH } from './lib/site';

const config: NextConfig = {
  reactStrictMode: true,
  basePath: BASE_PATH,
  // the site used to be at the top of its address, so links to a page there still lead to it
  redirects: async () => [
    // three lists of the research were renamed
    ...[['needs', 'signals'], ['evidence', 'facts'], ['entities', 'companies']].map(([was, is]) => ({ source: `/research/${was}`, destination: `/research/${is}`, permanent: false })),
    { source: '/', destination: BASE_PATH, basePath: false, permanent: false },
    { source: `/:path((?!${BASE_PATH.slice(1)}(?:/|$)|_next/).+)`, destination: `${BASE_PATH}/:path`, basePath: false, permanent: false },
  ],
  // read from disk at run time, so they have to travel with the server code. Your own data in /data never does
  outputFileTracingIncludes: { '/**': ['./schemas/*.json', './db/schema.sql', './sample/**/*.json'], '/**/search': ['./lib/search/model/*'] },
  outputFileTracingExcludes: { '/**': ['./data/**'] },
  // no generated coding rules. `next dev` still writes a short AGENTS.md with Next's security-upgrade reminder;
  // `experimental.agentUpgrade: false` stops that, and the reminders with it
  agentRules: false,
};

export default config;

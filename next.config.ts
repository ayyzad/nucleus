import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  // read from disk at run time, so they have to travel with the server code. Your own data in /data never does
  outputFileTracingIncludes: { '/**': ['./schemas/*.json', './db/schema.sql', './sample/**/*.json'] },
  outputFileTracingExcludes: { '/**': ['./data/**'] },
  // no generated coding rules. `next dev` still writes a short AGENTS.md with Next's security-upgrade reminder;
  // `experimental.agentUpgrade: false` stops that, and the reminders with it
  agentRules: false,
};

export default config;

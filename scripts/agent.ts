/** npm run agent: creates the analyst in your Claude account, or updates it after lib/updates/agent.ts changes. The set-up page does the same. */
import './env';
import Anthropic from '@anthropic-ai/sdk';
import { setUpAnalyst } from '@/lib/updates/analyst';
import { closePools } from '@/lib/updates/pg';
import { getStore } from '@/lib/updates/store';

const store = getStore(), a = await setUpAnalyst(new Anthropic(), store);
console.log(`Ready, version ${a.agent_version}. ${store.where === 'database' ? 'The site finds it through the database.' : 'Noted in data/settings, for this machine only.'}`);
await closePools();

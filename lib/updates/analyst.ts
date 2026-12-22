/** Creates the analyst behind the Ask page in your Claude account, and remembers which one it is. */
import type Anthropic from '@anthropic-ai/sdk';
import { createHash } from 'node:crypto';
import { agentConfig, environmentConfig } from './agent';
import type { Store } from './store';

export interface Analyst { agent_id: string; environment_id: string; agent_version: number; /** Which instructions it was given. */ config: string }
const KEY = 'analyst', current = () => createHash('sha256').update(JSON.stringify([agentConfig, environmentConfig])).digest('hex').slice(0, 16);

export async function analystOf(store: Store): Promise<(Analyst & { outdated: boolean }) | null> {
  const a = await store.setting<Partial<Analyst>>(KEY);
  return a?.agent_id && a.environment_id && a.agent_version ? { ...(a as Analyst), outdated: a.config !== current() } : null;
}
/** Creates it, or updates it after lib/updates/agent.ts changed. Safe to run again. */
export async function setUpAnalyst(client: Anthropic, store: Store): Promise<Analyst> {
  const had = (await store.setting<Partial<Analyst>>(KEY)) ?? {};
  const env = had.environment_id ? await client.beta.environments.update(had.environment_id, environmentConfig) : await client.beta.environments.create(environmentConfig);
  // kept at once, so a failure in the next step does not leave a second one behind on the next try
  await store.setSetting(KEY, { ...had, environment_id: env.id });
  const agent = had.agent_id ? await client.beta.agents.update(had.agent_id, { version: had.agent_version!, ...agentConfig }) : await client.beta.agents.create(agentConfig);
  const now: Analyst = { agent_id: agent.id, environment_id: env.id, agent_version: agent.version, config: current() };
  await store.setSetting(KEY, now);
  return now;
}

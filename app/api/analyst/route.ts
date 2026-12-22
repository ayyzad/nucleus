import { route, writable } from '@/lib/updates/api';
import { setUpAnalyst } from '@/lib/updates/analyst';
import { anthropic } from '@/lib/updates/ask';

export const maxDuration = 60;
export const POST = route(async () => ({ version: (await setUpAnalyst(anthropic(), await writable())).agent_version }));

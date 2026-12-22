/**
 * One question is one agent session, hosted by Anthropic. This file starts it, answers its proposals, and turns its
 * event log into what the page shows. Nothing is kept here: the session itself is the record.
 */
import Anthropic, { toFile } from '@anthropic-ai/sdk';
import { createHash } from 'node:crypto';
import type { Dataset, IndustryConfig } from '@/industries/types';
import type { KnowledgeBase } from '@/lib/types';
import { KNOWLEDGE_PATH, PROPOSE } from './agent';
import type { Analyst } from './analyst';
import { ChangesetError } from './apply';
import { digest } from './digest';
import { parseChangeset } from './proposal';
import { checkQuotes } from './quotes';
import { dryRun } from './save';
import type { Changeset, QuoteCheck } from './types';

type Event = Anthropic.Beta.Sessions.BetaManagedAgentsSessionEvent;
type EventIn = Anthropic.Beta.Sessions.BetaManagedAgentsEventParams;
const FILE_LIFE = 7 * 86_400;

export interface Proposal { id: string; change: Changeset; checks: Record<string, QuoteCheck>; notes: string[] }
export interface Turn { question: string; steps: { id: string; kind: 'search' | 'open' | 'read' | 'note' | 'propose'; text: string; url?: string }[]; answer: string | null; proposal: Proposal | null }
export interface AskState {
  id: string;
  status: 'working' | 'done' | 'budget' | 'failed' | 'refused';
  /** Why it stopped, in words for the page. */
  message: string | null;
  turns: Turn[];
  /** Actions the agent's safety check wants a person to allow first. */
  asks: { id: string; what: string }[];
  costUsd: number | null;
}
/** What our server tells the agent about a proposal. It is stored in the session, so the page reads it back from there. */
interface Verdict { accepted: boolean; problems?: string[]; quotes?: Record<string, QuoteCheck>; notes?: string[] }

export const anthropic = () => new Anthropic();

const uploads = new Map<string, { id: string; until: number }>();
/** Uploads the current data once per version, then reuses it. The copy deletes itself after a week. */
async function knowledgeFile(client: Anthropic, kb: KnowledgeBase): Promise<string> {
  const text = digest(kb), hash = createHash('sha256').update(text).digest('hex'), had = uploads.get(hash);
  if (had && had.until > Date.now()) return had.id;
  const f = await client.files.upload({ file: await toFile(Buffer.from(text), 'knowledge.txt', { type: 'text/plain' }), expires_in_seconds: FILE_LIFE });
  uploads.set(hash, { id: f.id, until: Date.now() + (FILE_LIFE - 86_400) * 1000 });
  return f.id;
}

export async function startAsk(client: Anthropic, analyst: Analyst, ind: IndustryConfig, kb: KnowledgeBase, question: string, today: string, cents = process.env.ASK_BUDGET_CENTS || '300'): Promise<string> {
  if (!/^[1-9]\d{0,5}$/.test(cents)) throw new Error('ASK_BUDGET_CENTS must be a whole number of cents, such as 300.');
  const s = await client.beta.sessions.create({
    agent: analyst.agent_id, environment_id: analyst.environment_id, title: question.slice(0, 120), metadata: { industry: ind.slug },
    async_tools: { type: 'enabled' }, budget: { type: 'limit', max_list_cost: { amount: cents, currency: 'USD' } },
    resources: [{ type: 'file', file_id: await knowledgeFile(client, kb), mount_path: '/knowledge.txt' }],
    initial_events: [{ type: 'user.message', content: [{ type: 'text', text: `Industry: ${ind.sector}. Today is ${today}. The knowledge file is ${KNOWLEDGE_PATH}, current to ${kb.meta.as_of}.` }, { type: 'text', text: question }] }],
  });
  return s.id;
}

export async function loadSession(client: Anthropic, analyst: Analyst, ind: IndustryConfig, id: string) {
  const session = await client.beta.sessions.retrieve(id);
  // an id in the address bar must never open a session that belongs to some other agent in the account
  if (session.agent.id !== analyst.agent_id || session.metadata.industry !== ind.slug) throw new Anthropic.NotFoundError(404, undefined, 'No such question', new Headers());
  const events: Event[] = [];
  for await (const e of client.beta.sessions.events.list(id, { order: 'asc', limit: 1000 })) events.push(e);
  return { session, events };
}

type Call = Extract<Event, { type: 'agent.custom_tool_use' }>;
const results = (events: Event[]) => new Set(events.flatMap(e => (e.type === 'user.custom_tool_result' ? [e.custom_tool_use_id] : [])));
const confirmed = (events: Event[]) => new Map(events.flatMap(e => (e.type === 'user.tool_confirmation' ? [[e.tool_use_id, e.result] as const] : [])));

/** Proposals waiting for an answer, following the permission the server gave each call. */
export function openCalls(events: Event[]): Call[] {
  const done = results(events), said = confirmed(events), idle = events.findLast(e => e.type === 'session.status_idle');
  const blocked = new Set(idle?.type === 'session.status_idle' && idle.stop_reason.type === 'requires_action' ? idle.stop_reason.event_ids : []);
  return events.filter((e): e is Call => e.type === 'agent.custom_tool_use' && !done.has(e.id)
    && (e.evaluated_permission === 'allow' || (e.evaluated_permission === 'ask' && said.get(e.id) === 'allow') || (!e.evaluated_permission && blocked.has(e.id))));
}

/** The answer to one proposal: is it well formed, does it fit the data, and are the quotes real? Saves nothing. */
export async function review(ind: IndustryConfig, snap: Dataset, input: unknown, now: string, quotes = checkQuotes): Promise<Verdict> {
  try {
    const cs = parseChangeset(input), sources = await quotes(cs.sources);
    const { notes } = dryRun(ind, snap, { ...cs, sources }, 'ask', now);
    return { accepted: true, quotes: Object.fromEntries(sources.map(s => [s.ref, s.check!])), notes };
  } catch (e) {
    if (e instanceof ChangesetError) return { accepted: false, problems: e.problems.slice(0, 25) };
    throw e;
  }
}

/** Answers whatever the agent is waiting for. Safe to run twice: checking a proposal changes nothing. */
export async function advance(client: Anthropic, ind: IndustryConfig, id: string, events: Event[], snap: () => Promise<Dataset>, now: string): Promise<boolean> {
  const calls = openCalls(events);
  if (!calls.length) return false;
  const data = await snap();
  for (const c of calls) {
    const v: Verdict = c.name === PROPOSE ? await review(ind, data, c.input, now) : { accepted: false, problems: [`There is no tool called ${c.name}.`] };
    const note = v.accepted ? 'Accepted for review. The person decides whether to save it. Now write your answer.' : 'Not accepted. Fix these problems and send the whole proposal again.';
    try { await client.beta.sessions.events.send(id, { events: [{ type: 'user.custom_tool_result', custom_tool_use_id: c.id, is_error: !v.accepted, content: [{ type: 'text', text: JSON.stringify({ note, ...v }) }] }] }); }
    catch (e) { if (!(e instanceof Anthropic.BadRequestError)) throw e; /* another open tab answered first */ }
  }
  return true;
}

export const say = (client: Anthropic, id: string, event: EventIn) => client.beta.sessions.events.send(id, { events: [event] });

const texts = (content: { type: string }[] | undefined) => (content ?? []).flatMap(b => (b.type === 'text' ? [(b as { type: 'text'; text: string }).text] : []));
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

/** Event log in, page state out. Pure. */
export function readState(id: string, events: Event[], session: { status: string; usage?: { list_cost?: { amount: string } | null } }): AskState {
  const turns: Turn[] = [], verdicts = new Map<string, Verdict>(), said = confirmed(events), done = results(events), asks: AskState['asks'] = [];
  for (const e of events) if (e.type === 'user.custom_tool_result') { try { verdicts.set(e.custom_tool_use_id, JSON.parse(texts(e.content).join(''))); } catch { /* closed by the server, not by us */ } }
  const finished = new Set(events.flatMap(e => (e.type === 'agent.tool_result' ? [e.tool_use_id] : [])));
  let status: AskState['status'] = 'working', message: string | null = null;
  for (const e of events) {
    const t = turns.at(-1);
    switch (e.type) {
      case 'user.message': turns.push({ question: texts(e.content).at(-1) ?? '', steps: [], answer: null, proposal: null }); status = 'working'; message = null; break;
      case 'agent.message': {
        const text = texts(e.content).join('\n\n').trim();
        if (!t || !text) break;
        if (t.answer) t.steps.push({ id: `${e.id}_before`, kind: 'note', text: t.answer });
        t.answer = text;
        break;
      }
      case 'agent.tool_use': {
        const q = e.input as Record<string, string>;
        if (e.evaluated_permission === 'ask' && !said.has(e.id) && !finished.has(e.id)) asks.push({ id: e.id, what: `${e.name.replace('_', ' ')}: ${q.url ?? q.query ?? q.pattern ?? JSON.stringify(q)}` });
        t?.steps.push(e.name === 'web_search' ? { id: e.id, kind: 'search', text: q.query ?? '' } : e.name === 'web_fetch' ? { id: e.id, kind: 'open', text: host(q.url ?? ''), url: q.url } : { id: e.id, kind: 'read', text: q.pattern ?? 'the data' });
        break;
      }
      case 'agent.custom_tool_use': {
        if (!t || e.name !== PROPOSE) break;
        if (e.evaluated_permission === 'ask' && !said.has(e.id) && !done.has(e.id)) asks.push({ id: e.id, what: 'send a proposal for you to review' });
        const v = verdicts.get(e.id);
        t.steps.push({ id: e.id, kind: 'propose', text: !v ? 'Checking the proposed changes' : v.accepted ? 'Proposed changes passed the checks' : `Proposal sent back: ${v.problems?.length ?? 0} to fix` });
        if (v?.accepted) { try { t.proposal = { id: e.id, change: parseChangeset(e.input), checks: v.quotes ?? {}, notes: v.notes ?? [] }; } catch { /* an older format: leave it out */ } }
        break;
      }
      case 'session.status_running': status = 'working'; break;
      case 'session.status_idle': {
        const why = e.stop_reason.type;
        if (why === 'requires_action') status = 'working';
        else if (why === 'end_turn') status = 'done';
        else if (why === 'budget_reached') { status = 'budget'; message = 'It reached the spending limit for one question. What it found so far is below.'; }
        else if (why === 'refusal') { status = 'refused'; message = 'Claude’s safety check stopped this one. Questions close to weapons or enrichment know-how can trigger it. Asking about the companies, deals or dates instead usually works.'; }
        else { status = 'failed'; message = 'It ran into repeated errors and stopped. You can ask again.'; }
        break;
      }
      case 'session.status_terminated': status = 'failed'; message = 'The session ended early. You can ask again.'; break;
    }
  }
  if (session.status === 'terminated' && status === 'working') { status = 'failed'; message = 'The session ended early. You can ask again.'; }
  // while it is still going, the last message may only be a progress note
  if (status === 'working' && turns.length) { const t = turns.at(-1)!; if (t.answer) { t.steps.push({ id: 'latest', kind: 'note', text: t.answer }); t.answer = null; } }
  const cents = session.usage?.list_cost?.amount;
  return { id, status, message, turns, asks: status === 'working' ? asks : [], costUsd: cents == null ? null : Number(cents) / 100 };
}

/** Entities an answer is about: those its proposal touches, then those it names. */
export function aboutOf(kb: KnowledgeBase, turn: Turn): string[] {
  const c = turn.proposal?.change, ids = new Set(kb.entities.map(e => e.id)), out = new Set<string>();
  [...(c?.entities ?? []).map(e => e.id), ...(c?.fields ?? []).map(f => f.entity), ...(c?.metrics ?? []).map(x => x.entity), ...(c?.dates ?? []).map(x => x.entity), ...(c?.links ?? []).flatMap(l => [l.from, l.to])].forEach(i => out.add(i));
  const text = ` ${`${turn.question} ${turn.answer ?? ''}`.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  for (const e of kb.entities) if (ids.has(e.id) && e.entity_type !== 'stage' && e.entity_type !== 'country' && e.name.length > 3 && text.includes(` ${e.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `)) out.add(e.id);
  return [...out].slice(0, 40);
}

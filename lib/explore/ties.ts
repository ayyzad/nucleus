/** The words of a link between two things that has not happened yet, or may never: they have to say so. */
import type { Tie, Verb } from '@/lib/desk/types';
import { money } from '@/lib/format';

type Pair = [say: string, back: string];
const trade = (what = ''): [Pair, Pair] => [[`plans to sell ${what}to`, `plans to buy ${what}from`], [`may sell ${what}to`, `may buy ${what}from`]];
/** What is planned, then what only may happen. Each is read from both ends. */
const OPEN: Record<string, [Pair, Pair]> = {
  SUPPLIES: trade(), SUPPLIES_ENRICHMENT: trade('fuel '), SUPPLIES_MEMORY: trade('memory '), SUPPLIES_COMPUTE: trade('computing '), SUPPLIES_TURBINES: trade('turbines '), SUPPLIES_POWER_UNITS: trade('power units '), SUPPLIES_MOTORS: trade('motors '), SELLS_WEAPONS_TO: trade('weapons '),
  INVESTS_IN: [['plans to invest in', 'may get money from'], ['may invest in', 'may get money from']],
  HOLDS_WARRANT_IN: [['may earn shares in', 'may give shares to'], ['may earn shares in', 'may give shares to']],
  GUARANTEES: [['plans to cover the rent of', 'may have its rent covered by'], ['may cover the rent of', 'may have its rent covered by']],
  FUNDS: [['plans to pay', 'may be paid by'], ['may pay', 'may be paid by']],
  OWNS: [['plans to own', 'may be owned by'], ['may own', 'may be owned by']],
  OPERATES: [['plans to run', 'will be run by'], ['may run', 'may be run by']],
  BUILDS_FOR: [['plans to build for', 'plans to hire as builder'], ['may build for', 'may hire as builder']],
  PARTNERS_WITH: [['plans to work with', 'plans to work with'], ['may work with', 'may work with']],
  DEVELOPS_WITH: [['plans to develop with', 'plans to develop with'], ['may develop with', 'may develop with']],
  PART_OF: [['planned part of', 'plans to include'], ['may join', 'may include']],
  SELECTED: [['plans to pick', 'may be picked by'], ['may pick', 'may be picked by']],
  RESTRICTS: [['would limit', 'would be limited by'], ['may limit', 'may be limited by']],
  SITED_AT: [['planned at', 'planned site of'], ['may be built at', 'possible site of']],
  RENTS_FROM: [['plans to rent from', 'plans to rent to'], ['may rent from', 'may rent to']],
  TENANT_OF: [['plans to rent at', 'plans to rent to'], ['may rent at', 'may rent to']],
  WORKS_ON: [['plans to work on', 'planned by'], ['may work on', 'considered by']],
  USES: [['plans to use', 'will be used by'], ['may use', 'may be used by']],
};
/** These say in their own words that nothing is certain or finished. */
const SAID = new Set(['OWNS_PLANNED', 'EXPOSED_TO', 'WAITS_FOR']);

/** Its usual words and heading are true as they are. */
export const holds = (t: Pick<Tie, 'type' | 'state'>) => t.state === 'confirmed' || t.state === 'historical' || SAID.has(t.type);
export const OPEN_HEAD = 'Planned or possible deals';

export function wordsOf(t: Pick<Tie, 'type' | 'state' | 'usd'>, v: Verb): Pair {
  const plain: Pair = v.short ?? [v.say, v.back];
  if (holds(t)) return plain;
  const at = t.state === 'planned' ? 0 : 1, two = OPEN[t.type]?.[at];
  if (!two) return plain.map(w => `${at ? 'may be' : 'planned'}: ${w}`) as Pair;
  return t.type === 'INVESTS_IN' && t.usd ? [two[0].replace(/ in$/, ` up to ${money(t.usd)} in`), `may get up to ${money(t.usd)} from`] : two;
}
/** What else is known about it, with the money in front where the note leaves it out. */
export function noteOf(t: Pick<Tie, 'type' | 'state' | 'usd' | 'note'>): string | undefined {
  if (!t.usd || (t.note && /\$[\d.,]+ ?([BMT]\b|billion|million|trillion)/.test(t.note)) || (t.type === 'INVESTS_IN' && t.state !== 'confirmed')) return t.note;
  const sum = t.type === 'HOLDS_WARRANT_IN' ? `Earned by buying up to ${money(t.usd)}` : t.type === 'GUARANTEES' ? `Up to ${money(t.usd)}` : money(t.usd);
  return t.note ? `${sum}. ${t.note}` : sum;
}

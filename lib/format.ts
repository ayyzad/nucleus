import { ACRONYMS } from '@/industries/acronyms';
import type { DatePrecision, Metric } from './types';

export const human = (s: string | null | undefined): string =>
  s == null ? '' : s.replace(/_/g, ' ').split(' ').map(w => ACRONYMS[w.toLowerCase()] ?? w.replace(/^([a-z]{2,3})(\d+)$/, (_, l: string, n: string) => `${l.toUpperCase()}${l === 'fy' ? '' : '-'}${n}`)).join(' ').replace(/^[a-z]/, c => c.toUpperCase()).replace(/\b(series|customer|class|phase) ([a-z])\b/gi, (_, w: string, c: string) => `${w} ${c.toUpperCase()}`);

/** Name of a round: "Series C-1", "Seed", or a plain statement that nobody gave it one. */
export const stageLabel = (s: string) => (s === 'unspecified' ? 'Unnamed round' : human(s).replace(/^(Series [A-Z]) (\d)$/, '$1-$2').replace(/^Pre seed$/, 'Pre-seed'));

/** "Series C", "Public offering", or "2026 round" when nobody gave it a letter. */
export const roundLabel = (f: { round_stage: string; instrument_type: string }, date?: string | null) => (f.instrument_type !== 'equity_round' ? stageLabel(f.instrument_type) : f.round_stage === 'unspecified' && date ? `${date.slice(0, 4)} round` : stageLabel(f.round_stage));

const SAID: Record<string, string> = { PARTICIPATES_IN_FINANCING: 'joined the round', RAISED_FINANCING: 'raised' };
/** "SUPPLIES_FUEL" -> "supplies fuel", keeping acronyms cased. */
export const relHuman = (t: string) => SAID[t] ?? t.toLowerCase().split('_').map(w => ACRONYMS[w] ?? w).join(' ');

export function money(v: number | null | undefined): string {
  if (v == null) return '';
  const a = Math.abs(v);
  const f = (n: number, d: number) => n.toFixed(d).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
  if (a >= 1e9) return `$${f(v / 1e9, a >= 1e10 ? 1 : 2)}B`;
  if (a >= 1e6) return `$${f(v / 1e6, a >= 1e8 ? 0 : 1)}M`;
  if (a >= 1e3) return `$${f(v / 1e3, 0)}K`;
  return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/** A figure of the research, in the unit its chart or table is in. */
export const amount = (v: number | null, unit?: string) => (v === null ? '–' : unit === 'usd' ? money(v) : unit === 'sqft' ? `${v.toLocaleString('en-US', { maximumFractionDigits: 0 })} sq ft` : v.toLocaleString('en-US', { maximumFractionDigits: 1 }));

const num = (v: number | null, unit: string) =>
  v == null ? '' : unit === 'USD' ? money(v) : v.toLocaleString('en-US', { maximumFractionDigits: 3 });

const QUAL: Record<string, string> = { approx: '≈', at_least: '≥', up_to: '≤' };

export function metricValue(m: Pick<Metric, 'value' | 'min_value' | 'max_value' | 'qualifier' | 'unit'>): string {
  const core = m.value != null ? num(m.value, m.unit)
    : m.min_value != null || m.max_value != null ? `${num(m.min_value, m.unit) || '…'}–${num(m.max_value, m.unit) || '…'}` : '—';
  return (QUAL[m.qualifier] ?? '') + core;
}
export const metricNumber = (m: Pick<Metric, 'value' | 'min_value' | 'max_value'>) => m.value ?? m.max_value ?? m.min_value ?? null;

export const unitLabel = (u: string) => (u === 'USD' || u === 'count' ? '' : u === 'pct' ? '%' : u === 'pct_U235' ? '% U-235' : u);

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A date that stops at the month or the year is shown that way, so nothing looks more exact than it is. */
export function fmtDate(d: string | null | undefined, p: DatePrecision | null = 'day'): string {
  if (!d) return '';
  const [y, m, day] = d.split('-').map(Number);
  if (p === 'year' || !m) return String(y);
  if (p === 'half_year') return `${m <= 6 ? 'H1' : 'H2'} ${y}`;
  if (p === 'quarter') return `Q${Math.ceil(m / 3)} ${y}`;
  if (p === 'month' || !day) return `${MON[m - 1]} ${y}`;
  return `${day} ${MON[m - 1]} ${y}`;
}

const DAY = 86_400_000;
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

/** Good / caution / bad / informational tone for an enum value. */
export type Tone = 'pos' | 'warn' | 'neg' | 'acc' | '';
const TONES: Record<string, Tone> = {
  high: 'pos', medium: 'warn', low: 'neg',
  confirmed: 'pos', historical: '', planned: 'warn', conditional: 'warn', mou: 'warn', potential: 'warn', considering: 'warn',
  actual: 'pos', contracted: 'pos', static_spec: 'acc', cap_limit: 'acc', target: 'warn', estimate: 'warn', claim: 'neg',
  operating: 'pos', active: 'pos', licensed: 'pos', authorized: 'pos',
  pilot_testing: 'warn', pre_operational: 'warn', under_construction: 'warn', pre_construction: 'warn', under_review: 'warn',
  blocked: 'neg', defunct: 'neg', license_refused: 'neg', sanctioned_or_barred: 'neg', unlicensed: 'warn',
};
export const toneOf = (v: string): Tone => TONES[v] ?? '';

export function shortName(name: string): string {
  let n = name;
  const m = n.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
  if (m) {
    const first = m[2].split(/[,;]/)[0].trim();
    const acr = /^[A-Z][A-Z0-9&.-]{1,7}$/;
    n = acr.test(first) && !acr.test(m[1]) ? first : m[1];
  }
  n = n.replace(/,?\s+(Inc\.?|Corporation|Corp\.?|Ltd\.?|Limited|plc|LLC|S\.A\.|AG|Holdings)$/i, '');
  return n.length > 24 ? n.slice(0, 23).trimEnd() + '…' : n;
}

export function toCSV(cols: string[], rows: (string | number | null)[][]): string {
  const cell = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols, ...rows].map(r => r.map(cell).join(',')).join('\n');
}

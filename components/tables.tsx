'use client';
/** Filterable tables. The server sends flat rows; filters live in the URL. */
import { CardMore } from './Card';
import Link from 'next/link';
import { useMemo } from 'react';
import { human, fmtDate, money, relHuman, unitLabel } from '@/lib/format';
import type { DatePrecision, SrcLite } from '@/lib/types';
import { useInd } from './ctx';
import { byCountry, Button, Choose, Pick, Search, Tip } from './controls';
import { DataTable } from './DataTable';
import { Star, useFilters } from './store';
import { Badge, Ent, Srcs, type EntLite } from './ui';
import { Bar, Many } from './layout';

const uniq = (xs: (string | null | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b));
const has = (q: string, ...xs: (string | null | undefined)[]) => { const s = q.trim().toLowerCase(); return !s || xs.some(x => x?.toLowerCase().includes(s)); };
const Reset = ({ on, reset }: { on: boolean; reset: () => void }) => (on ? <Button kind="ghost" onClick={reset}>Clear filters</Button> : null);

function useScope() {
  const { scopes, focus } = useInd();
  const options: [string, string][] = [...(focus ? [['@focus', `${focus.name} only`] as [string, string]] : []), ...scopes.slice(1).map(s => [s.id, s.label] as [string, string])];
  return { options, all: scopes[0]?.label ?? 'Everything', ok: (s: string, r: { scopes: string[]; focus: boolean }) => !s || (s === '@focus' ? r.focus : r.scopes.includes(s)) };
}

/* ---------- Ways to invest ---------- */
export interface Stake { ent: EntLite; how: string; pct: number | null; detail: string; /** The link behind it, when it is a direct one. */ key?: string }
export interface ListedRow { ent: EntLite; exchange: string | null; cc: string | null; lane: string; op: string; scopes: string[]; focus: boolean; owns: Stake[]; routes: Stake[]; next: { d: string; p: DatePrecision; label: string } | null; deg: number }
export interface ClosedRow { ent: EntLite; ownership: string; cc: string | null; lane: string; op: string; scopes: string[]; focus: boolean; ways: Stake[]; deg: number }

const pct = (s: Stake) => (s.pct != null && s.pct < 100 ? `${+s.pct.toFixed(1)}%` : '');
const capital = (x: string) => x.replace(/^./, c => c.toUpperCase());
const tie = (s: Stake) => capital([s.how, pct(s)].filter(Boolean).join(' '));

/** The first of a list on one line, and how many follow. A name the search found comes first. */
const Brief = ({ list, q, tick }: { list: Stake[]; q: string; tick?: boolean }) => {
  const first = (q.trim() && list.find(s => has(q, s.ent.name, s.ent.ticker))) || list[0];
  return first ? <span className="brief"><Ent {...first.ent} focus={false} mark={!tick} />{list.length > 1 && <span className="xs muted num"><span aria-hidden="true">+{list.length - 1}</span><span className="sr">and {list.length - 1} more</span></span>}</span> : <span className="none">–</span>;
};

/** All of them: the name on one line, how it is tied and what the source says on the next. */
const Full = ({ title, list, tick }: { title: string; list: Stake[]; tick?: boolean }) => (list.length ? (
  <div><h3>{title} ({list.length})</h3><ul>{list.map(s => { const more = [tie(s), capital(s.detail)].filter(Boolean).join('. '); return <li key={s.ent.id}><Ent {...s.ent} focus={false} mark={!tick} />{more && <p>{more}</p>}</li>; })}</ul></div>
) : null);

const keys = (...lists: Stake[][]) => new Set(lists.flat().flatMap(s => s.key ?? []));

const WAYS = ['direct', 'via', 'none'] as const;
type WayIn = (typeof WAYS)[number];
const SAY: Record<WayIn, string> = {
  direct: 'Companies with a ticker on file. A share also gives you part of what the company owns.',
  via: 'Companies with no ticker of their own that a listed company owns part of, funds, trades with or partners. The closest tie is shown first.',
  none: 'Companies with no ticker on file, and no listed company tied to them on file. Some may be listed: where nobody has checked, the row says so.',
};

export function WaysToInvest({ listed, closed }: { listed: ListedRow[]; closed: ClosedRow[] }) {
  const { lanes, asOf } = useInd(), sc = useScope();
  const { f, set } = useFilters({ tab: 'direct', q: '', scope: '', lane: '', cc: '', way: '', view: 'list' });
  const tab: WayIn = WAYS.find(w => w === f.tab) ?? 'direct';
  const found = useMemo(() => {
    const base = (r: ListedRow | ClosedRow) => sc.ok(f.scope, r) && (!f.lane || r.lane === f.lane) && (!f.cc || r.cc === f.cc);
    const soon = new Date(Date.parse(asOf) + 92 * 864e5).toISOString().slice(0, 10);
    const open = closed.filter(r => base(r) && has(f.q, r.ent.name, ...r.ways.flatMap(w => [w.ent.name, w.ent.ticker])));
    const direct = listed.filter(r => base(r) && has(f.q, r.ent.name, r.ent.ticker, ...r.owns.map(o => o.ent.name), ...r.routes.map(o => o.ent.name)));
    const only = tab === 'none' ? '' : f.way;
    return {
      direct: direct.filter(r => tab !== 'direct' || !only || (only === 'owns' ? r.owns.length > 0 : only === 'tied' ? r.routes.length > 0 : !!r.next && r.next.d <= soon)),
      via: open.filter(r => r.ways.length > 0 && (tab !== 'via' || !only || r.ways.some(w => w.how === only))),
      none: open.filter(r => !r.ways.length),
    };
  }, [listed, closed, f, tab, asOf]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = [...listed, ...closed], steps = [...lanes.map(l => l.name), ...uniq(all.map(r => r.lane))].filter((x, i, xs) => xs.indexOf(x) === i && all.some(r => r.lane === x));
  const by = f.view === 'step' ? { group: (r: ListedRow | ClosedRow) => r.lane, groups: steps } : {};
  const star = { key: 'star', label: '', render: (r: ListedRow | ClosedRow) => <Star id={r.ent.id} name={r.ent.name} /> };
  const name = { key: 'name', label: 'Company', val: (r: ListedRow | ClosedRow) => r.ent.name, render: (r: ListedRow | ClosedRow) => <Ent {...r.ent} /> };
  const step = { key: 'lane', label: 'Step', val: (r: ListedRow | ClosedRow) => r.lane, render: (r: ListedRow | ClosedRow) => (r.lane ? <span className="step">{r.lane}</span> : <span className="none">–</span>) };
  const cc = { key: 'cc', label: 'Country', val: (r: ListedRow | ClosedRow) => r.cc, render: (r: ListedRow | ClosedRow) => r.cc ?? <span className="none">–</span> };
  const deg = { key: 'deg', label: 'Links', num: true, val: (r: ListedRow | ClosedRow) => r.deg, render: (r: ListedRow | ClosedRow) => r.deg };
  return (
    <>
      <Bar>
        <Choose label="How to get in" value={tab} onChange={t => set({ tab: t, way: '' })} options={[['direct', `Buy directly (${found.direct.length})`], ['via', `Through a listed company (${found.via.length})`], ['none', `No way in on file (${found.none.length})`]]} />
      </Bar>
      <p className="muted">{SAY[tab]}</p>
      <Bar>
        <Search value={f.q} set={q => set({ q })} hint="Company or ticker" />
        <Pick label="Any step" value={f.lane} onChange={lane => set({ lane })} options={steps} />
        {tab === 'direct' && <Pick label="Any company" value={f.way} onChange={way => set({ way })} options={[['owns', 'Also owns something'], ['tied', 'Tied to a company with no ticker'], ['soon', 'Has a date in the next 3 months']]} />}
        {tab === 'via' && <Pick label="Any tie" value={f.way} onChange={way => set({ way })} options={[['owns', 'Listed company owns part'], ['funds', 'Listed company funds it'], ['supplies or buys', 'Listed supplier or customer'], ['partners', 'Listed partner']]} />}
        <Pick label={sc.all} value={f.scope} onChange={scope => set({ scope })} options={sc.options} />
        <Pick label="Any country" value={f.cc} onChange={v => set({ cc: v })} options={byCountry(uniq(all.map(r => r.cc)))} />
        <Choose label="View" value={f.view} onChange={view => set({ view })} options={[['list', 'List'], ['step', 'By step']]} />
        <Reset on={!!(f.q || f.scope || f.lane || f.cc || f.way)} reset={() => set({ q: '', scope: '', lane: '', cc: '', way: '' })} />
      </Bar>
      {tab === 'direct' && (
        <DataTable<ListedRow> key={`d${f.view}`} rows={found.direct} rowKey={r => r.ent.id} name="listed-companies" sort="deg" desc {...by} cols={[
          star, name, step,
          { key: 'ex', label: 'Listed on', val: r => r.exchange, render: r => r.exchange?.replace('NYSEAMERICAN', 'NYSE American').replace('FIRST_NORTH', 'First North') ?? <span className="none">–</span>, cls: 'nowrap' },
          { key: 'owns', label: 'Also owns', csv: r => r.owns.map(o => `${o.ent.name}${o.pct != null ? ` ${o.pct}%` : ''}`).join('; '), render: r => <Brief list={r.owns} q={f.q} /> },
          { key: 'routes', label: 'Tied to, no ticker', csv: r => r.routes.map(o => `${o.ent.name} (${o.how})`).join('; '), render: r => <Brief list={r.routes} q={f.q} /> },
          { key: 'next', label: 'Next date', val: r => r.next?.d ?? null, render: r => (r.next ? <span className="num xs">{fmtDate(r.next.d, r.next.p)}</span> : <span className="none">–</span>), cls: 'nowrap' }, deg,
        ]} detail={r => (
          <CardMore id={r.ent.id} skip={keys(r.owns, r.routes)} said={r.next?.label}>
            <Full title="A share also owns" list={r.owns} /><Full title="Tied to, with no ticker" list={r.routes} />
            {r.next && <div><h3>Next date</h3><ul><li><span className="num">{fmtDate(r.next.d, r.next.p)}</span><p>{r.next.label}</p></li></ul></div>}
          </CardMore>)} />
      )}
      {tab === 'via' && (
        <DataTable<ClosedRow> key={`v${f.view}`} rows={found.via} rowKey={r => r.ent.id} name="through-a-listed-company" sort="deg" desc {...by} cols={[
          star, name, step, cc,
          { key: 'ways', label: 'Listed company', csv: r => r.ways.map(o => `${o.ent.ticker} (${o.how})`).join('; '), render: r => <Brief list={f.way ? [...r.ways].sort((a, b) => +(b.how === f.way) - +(a.how === f.way)) : r.ways} q={f.q} tick /> },
          { key: 'how', label: 'Closest tie', val: r => tie(r.ways.find(w => w.how === f.way) ?? r.ways[0]), render: r => tie(r.ways.find(w => w.how === f.way) ?? r.ways[0]), cls: 'nowrap' }, deg,
        ]} detail={r => <CardMore id={r.ent.id} skip={keys(r.ways)}>{([['owns', 'Owns part of it'], ['funds', 'Funds it'], ['supplies or buys', 'Supplies it or buys from it'], ['partners', 'Partners with it']] as const).map(([k, t]) => <Full key={k} title={t} list={r.ways.filter(w => w.how === k)} tick />)}</CardMore>} />
      )}
      {tab === 'none' && (
        <DataTable<ClosedRow> key={`n${f.view}`} rows={found.none} rowKey={r => r.ent.id} name="no-way-in-on-file" sort="deg" desc {...by} cols={[
          star, name, step, cc,
          { key: 'own', label: 'Ownership', val: r => r.ownership, render: r => (r.ownership === 'unknown' ? <span className="none">Not recorded, may be listed</span> : human(r.ownership)) }, deg,
        ]} detail={r => <CardMore id={r.ent.id} skip={keys()} />} />
      )}
    </>
  );
}

/* ---------- Who did each deal ---------- */
export interface DealRow {
  id: string; company: EntLite; round: { id: string; label: string } | null; date: string | null; prec: DatePrecision | null; investor: EntLite; group: string; lead: boolean;
  person: EntLite | null; title: string | null; part: string | null; own: boolean; conf: string; scopes: string[]; focus: boolean; src: SrcLite[];
}
export function DealTable({ rows }: { rows: DealRow[] }) {
  const { base } = useInd();
  const { f, set, dirty, reset } = useFilters({ q: '', scope: '', co: '', kind: '', who: '' });
  const sc = useScope();
  const out = useMemo(() => rows.filter(r => sc.ok(f.scope, r) && has(f.q, r.investor.name, r.person?.name, r.company.name, r.title) && (!f.co || r.company.name === f.co) && (!f.kind || r.group === f.kind)
    && (!f.who || (f.who === 'none' ? !r.person && !r.own : f.who === 'own' ? r.own : f.who === 'lead' ? r.lead : !!r.person))), [rows, f]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Bar>
        <Search value={f.q} set={q => set({ q })} hint="Person, firm or company" />
        <Pick label={sc.all} value={f.scope} onChange={scope => set({ scope })} options={sc.options} />
        <Pick label="Any company" value={f.co} onChange={co => set({ co })} options={uniq(rows.map(r => r.company.name))} />
        <Pick label="Any investor type" value={f.kind} onChange={kind => set({ kind })} options={uniq(rows.map(r => r.group))} />
        <Pick label="Named or not" value={f.who} onChange={who => set({ who })} options={[['named', 'A person is named'], ['own', 'Their own money'], ['lead', 'Lead investors'], ['none', 'Nobody named yet']]} />
        <Reset on={dirty} reset={reset} /><span className="count">{out.length} of {rows.length}</span>
      </Bar>
      <DataTable rows={out} rowKey={r => r.id} name="who-did-each-deal" sort="date" desc cols={[
        { key: 'date', label: 'Date', val: r => r.date, render: r => fmtDate(r.date, r.prec) || <span className="none">–</span>, cls: 'nowrap num' },
        { key: 'co', label: 'Company', val: r => r.company.name, render: r => <Ent {...r.company} /> },
        { key: 'round', label: 'Round', val: r => r.round?.label ?? null, render: r => (r.round ? <Link className="link nowrap" prefetch={false} href={`${base}/entities/${r.round.id}`}>{r.round.label}</Link> : <span className="none">Round not named</span>) },
        { key: 'inv', label: 'Investor', val: r => r.investor.name, render: r => <><Ent {...r.investor} />{r.lead && <span className="xs muted"> lead</span>}</> },
        { key: 'who', label: 'Person', val: r => r.person?.name ?? (r.own ? r.investor.name : null), render: r => (r.person ? <><Ent {...r.person} />{r.title && <div className="xs muted">{r.title}</div>}</> : r.own ? <span className="muted">Own money</span> : <span className="none keep">Nobody named</span>) },
        { key: 'part', label: 'What they did', csv: r => r.part, render: r => <span className="muted">{r.part}</span>, cls: 'wide' },
        { key: 'conf', label: 'Confidence', val: r => ['low', 'medium', 'high'].indexOf(r.conf), csv: r => r.conf, render: r => <Badge v={r.conf} /> },
        { key: 'src', label: 'Sources', csv: r => r.src.map(s => s.url).join(' '), render: r => <Srcs items={r.src} max={2} /> },
      ]} />
    </>
  );
}

/* ---------- People ---------- */
export interface PeopleRowLite {
  ent: EntLite; now: { org: EntLite; title: string | null }[]; before: { org: EntLite; title: string | null }[]; own: EntLite[];
  deals: { firm: EntLite; company: EntLite; did: string }[]; runs: boolean; board: boolean; desc: string | null; scopes: string[]; focus: boolean; deg: number;
}
export function PeopleTable({ rows }: { rows: PeopleRowLite[] }) {
  const { f, set, dirty, reset } = useFilters({ q: '', scope: '', does: '', co: '' });
  const sc = useScope();
  const cos = (r: PeopleRowLite) => [...r.now.map(p => p.org.name), ...r.own.map(e => e.name), ...r.deals.map(d => d.company.name)];
  const does: Record<string, (r: PeopleRowLite) => boolean> = { runs: r => r.runs, firm: r => r.deals.length > 0, own: r => r.own.length > 0, board: r => r.board };
  const out = useMemo(() => rows.filter(r => sc.ok(f.scope, r) && has(f.q, r.ent.name, r.desc, ...r.now.flatMap(p => [p.org.name, p.title]), ...r.before.map(p => p.org.name), ...cos(r)) && (!f.does || does[f.does]?.(r)) && (!f.co || cos(r).includes(f.co))), [rows, f]); // eslint-disable-line react-hooks/exhaustive-deps
  const posts = (list: { org: EntLite; title: string | null }[]) => (list.length ? <Many>{list.map((p, i) => <span key={i}><Ent {...p.org} />{p.title && <span className="xs muted"> {p.title}</span>}</span>)}</Many> : <span className="none">–</span>);
  return (
    <>
      <Bar>
        <Search value={f.q} set={q => set({ q })} hint="Person, firm or company" />
        <Pick label="Everyone" value={f.does} onChange={d => set({ does: d })} options={[['runs', 'Runs a company or agency'], ['firm', 'Invests for a firm'], ['own', 'Invests their own money'], ['board', 'Sits on a board']]} />
        <Pick label="Any company" value={f.co} onChange={co => set({ co })} options={uniq(rows.flatMap(r => [...r.own.map(e => e.name), ...r.deals.map(d => d.company.name)]))} />
        <Pick label={sc.all} value={f.scope} onChange={scope => set({ scope })} options={sc.options} />
        <Reset on={dirty} reset={reset} /><span className="count">{out.length} of {rows.length}</span>
      </Bar>
      <DataTable rows={out} rowKey={r => r.ent.id} name="people" cols={[
        { key: 'star', label: '', render: r => <Star id={r.ent.id} name={r.ent.name} /> },
        { key: 'name', label: 'Person', val: r => r.ent.name, render: r => <><Ent {...r.ent} />{r.desc && <div className="xs muted">{r.desc}</div>}</> },
        { key: 'now', label: 'Now', csv: r => r.now.map(p => [p.title, p.org.name].filter(Boolean).join(', ')).join('; '), render: r => posts(r.now) },
        { key: 'deals', label: 'Deals done for a firm', csv: r => r.deals.map(d => `${d.company.name} for ${d.firm.name}: ${d.did}`).join('; '), render: r => (r.deals.length ? <Many>{r.deals.map((d, i) => <div key={i}><Ent {...d.company} /><div className="xs muted">{[d.did, d.firm.name].filter(Boolean).join(', ')}</div></div>)}</Many> : <span className="none">–</span>) },
        { key: 'own', label: 'Own money in', csv: r => r.own.map(e => e.name).join('; '), render: r => (r.own.length ? <Many>{r.own.map(e => <Ent key={e.id} {...e} />)}</Many> : <span className="none">–</span>) },
        { key: 'before', label: 'Before', csv: r => r.before.map(p => p.org.name).join('; '), render: r => posts(r.before) },
        { key: 'deg', label: 'Links', num: true, val: r => r.deg, render: r => r.deg },
      ]} />
    </>
  );
}

/* ---------- Entities ---------- */
export interface EntityRow { ent: EntLite; type: string; roles: string[]; cc: string | null; op: string; lane: string; tags: string[]; scopes: string[]; focus: boolean; deg: number; ahead: number; desc: string | null }
export function EntityTable({ rows }: { rows: EntityRow[] }) {
  const { f, set, dirty, reset } = useFilters({ q: '', scope: '', type: '', lane: '', cc: '', role: '', tag: '' });
  const sc = useScope();
  const out = useMemo(() => rows.filter(r => sc.ok(f.scope, r) && has(f.q, r.ent.name, r.ent.ticker, r.desc) && (!f.type || r.type === f.type) && (!f.lane || r.lane === f.lane) && (!f.cc || r.cc === f.cc) && (!f.role || r.roles.includes(f.role)) && (!f.tag || r.tags.includes(f.tag))), [rows, f]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Bar>
        <Search value={f.q} set={q => set({ q })} hint="Name, ticker or description" />
        <Pick label={sc.all} value={f.scope} onChange={scope => set({ scope })} options={sc.options} />
        <Pick label="Any type" value={f.type} onChange={type => set({ type })} options={uniq(rows.map(r => r.type)).map(x => [x, human(x)])} />
        <Pick label="Any step" value={f.lane} onChange={lane => set({ lane })} options={uniq(rows.map(r => r.lane))} />
        <Pick label="Any role" value={f.role} onChange={role => set({ role })} options={uniq(rows.flatMap(r => r.roles)).map(x => [x, human(x)])} />
        <Pick label="Any tag" value={f.tag} onChange={tag => set({ tag })} options={uniq(rows.flatMap(r => r.tags)).map(x => [x, human(x)])} />
        <Pick label="Any country" value={f.cc} onChange={cc => set({ cc })} options={byCountry(uniq(rows.map(r => r.cc)))} />
        <Reset on={dirty} reset={reset} /><span className="count">{out.length} of {rows.length}</span>
      </Bar>
      <DataTable rows={out} rowKey={r => r.ent.id} name="entities" sort="deg" desc cols={[
        { key: 'star', label: '', render: r => <Star id={r.ent.id} name={r.ent.name} /> },
        { key: 'name', label: 'Name', val: r => r.ent.name, render: r => <Ent {...r.ent} /> },
        { key: 'type', label: 'Type', val: r => human(r.type), render: r => human(r.type), cls: 'nowrap' },
        { key: 'lane', label: 'Step', val: r => r.lane, render: r => r.lane },
        { key: 'cc', label: 'Country', val: r => r.cc, render: r => r.cc ?? <span className="none">–</span> },
        { key: 'desc', label: 'Description', csv: r => r.desc, render: r => <span className="muted">{r.desc ?? <span className="none">–</span>}</span>, cls: 'wide' },
        { key: 'op', label: 'Status', val: r => r.op, render: r => <Badge v={r.op} />, cls: 'nowrap' },
        { key: 'ahead', label: 'Dates ahead', num: true, val: r => r.ahead, render: r => r.ahead || <span className="none">0</span> },
        { key: 'deg', label: 'Links', num: true, val: r => r.deg, render: r => r.deg },
      ]} />
    </>
  );
}

/* ---------- Links ---------- */
export interface LinkRow { id: string; from: EntLite; to: EntLite; type: string; cat: string; mod: string; conf: string; note: string | null; amount: number | null; pct: number | null; start: string | null; prec: DatePrecision | null; scopes: string[]; focus: boolean; src: SrcLite[] }
export function LinkTable({ rows, controls = true }: { rows: LinkRow[]; controls?: boolean }) {
  const { categories } = useInd();
  const { f, set, dirty, reset } = useFilters({ q: '', scope: '', cat: '', type: '', mod: '', conf: '' });
  const sc = useScope();
  const out = useMemo(() => rows.filter(r => sc.ok(f.scope, r) && has(f.q, r.from.name, r.to.name, r.note, r.from.ticker, r.to.ticker) && (!f.cat || r.cat === f.cat) && (!f.type || r.type === f.type) && (!f.mod || r.mod === f.mod) && (!f.conf || r.conf === f.conf)), [rows, f]); // eslint-disable-line react-hooks/exhaustive-deps
  const color = new Map(categories.map(c => [c.id, c.color]));
  return (
    <>
      {controls && <Bar>
        <Search value={f.q} set={q => set({ q })} hint="Either party, or the note" />
        <Pick label={sc.all} value={f.scope} onChange={scope => set({ scope })} options={sc.options} />
        <Pick label="Any kind of link" value={f.cat} onChange={cat => set({ cat, type: '' })} options={categories.map(c => [c.id, c.label])} />
        <Pick label="Any link type" value={f.type} onChange={type => set({ type })} options={uniq(rows.filter(r => !f.cat || r.cat === f.cat).map(r => r.type)).map(x => [x, relHuman(x)])} />
        <Pick label="Any status" value={f.mod} onChange={mod => set({ mod })} options={uniq(rows.map(r => r.mod)).map(x => [x, human(x)])} />
        <Pick label="Any confidence" value={f.conf} onChange={conf => set({ conf })} options={[['high', 'High'], ['medium', 'Medium'], ['low', 'Low']]} />
        <Reset on={dirty} reset={reset} /><span className="count">{out.length} of {rows.length}</span>
      </Bar>}
      <DataTable rows={out} rowKey={r => r.id} name="links" cols={[
        { key: 'from', label: 'From', val: r => r.from.name, render: r => <Ent {...r.from} focus={false} /> },
        { key: 'type', label: 'Link', val: r => relHuman(r.type), render: r => <span className="line"><i style={{ width: 10, height: 3, background: `var(${color.get(r.cat) ?? '--c-other'})` }} />{relHuman(r.type)}</span>, cls: 'nowrap' },
        { key: 'to', label: 'To', val: r => r.to.name, render: r => <Ent {...r.to} focus={false} /> },
        { key: 'mod', label: 'Status', val: r => r.mod, render: r => <Badge v={r.mod} />, cls: 'nowrap' },
        { key: 'conf', label: 'Confidence', val: r => ['low', 'medium', 'high'].indexOf(r.conf), csv: r => r.conf, render: r => <Badge v={r.conf} /> },
        { key: 'start', label: 'From date', val: r => r.start, render: r => fmtDate(r.start, r.prec) || <span className="none">–</span>, cls: 'nowrap num' },
        { key: 'amt', label: 'Amount', num: true, val: r => r.amount, render: r => (r.amount ? money(r.amount) : r.pct ? `${r.pct}%` : <span className="none">–</span>) },
        { key: 'note', label: 'Detail', csv: r => r.note, render: r => <span className="muted">{r.note ?? ''}</span>, cls: 'wide' },
        { key: 'src', label: 'Sources', csv: r => r.src.map(s => s.url).join(' '), render: r => <Srcs items={r.src} max={3} /> },
      ]} />
    </>
  );
}

/* ---------- Metrics ---------- */
export interface MetricRow { id: string; ent: EntLite; key: string; type: string; kind: string; shown: string; n: number | null; unit: string; date: string | null; prec: DatePrecision | null; due: boolean; scopes: string[]; focus: boolean; src: SrcLite[] }
export function MetricTable({ rows, controls = true, entity = true }: { rows: MetricRow[]; controls?: boolean; entity?: boolean }) {
  const { f, set, dirty, reset } = useFilters({ q: '', scope: '', type: '', kind: '', unit: '' });
  const sc = useScope();
  const out = useMemo(() => rows.filter(r => !controls || (sc.ok(f.scope, r) && has(f.q, r.ent.name, r.ent.ticker, human(r.key)) && (!f.type || r.type === f.type) && (!f.kind || r.kind === f.kind) && (!f.unit || r.unit === f.unit))), [rows, f, controls]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {controls && <Bar>
        <Search value={f.q} set={q => set({ q })} hint="Company or metric" />
        <Pick label={sc.all} value={f.scope} onChange={scope => set({ scope })} options={sc.options} />
        <Pick label="Any metric type" value={f.type} onChange={type => set({ type })} options={uniq(rows.map(r => r.type)).map(x => [x, human(x)])} />
        <Pick label="Actual or target" value={f.kind} onChange={kind => set({ kind })} options={uniq(rows.map(r => r.kind)).map(x => [x, human(x)])} />
        <Pick label="Any unit" value={f.unit} onChange={unit => set({ unit })} options={uniq(rows.map(r => r.unit))} />
        <Reset on={dirty} reset={reset} /><span className="count">{out.length} of {rows.length}</span>
      </Bar>}
      <DataTable rows={out} rowKey={r => r.id} name={controls ? 'metrics' : undefined} sort={controls ? 'name' : undefined} cols={[
        ...(entity ? [{ key: 'name', label: 'Entity', val: (r: MetricRow) => r.ent.name, render: (r: MetricRow) => <Ent {...r.ent} /> }] : []),
        { key: 'key', label: 'Metric', val: r => human(r.key), render: r => human(r.key) },
        { key: 'v', label: 'Value', num: true, val: r => r.n, csv: r => r.shown, render: r => r.shown, cls: 'nowrap' },
        { key: 'unit', label: 'Unit', val: r => r.unit, render: r => unitLabel(r.unit) || <span className="none">{r.unit === 'USD' ? 'USD' : '–'}</span>, cls: 'nowrap' },
        { key: 'kind', label: 'Kind', val: r => r.kind, render: r => <Badge v={r.kind} />, cls: 'nowrap' },
        { key: 'date', label: 'As of or due', val: r => r.date, render: r => (r.date ? <>{r.due && <span className="muted">by </span>}{fmtDate(r.date, r.prec)}</> : <span className="none">–</span>), cls: 'nowrap num' },
        { key: 'src', label: 'Sources', csv: r => r.src.map(s => s.url).join(' '), render: r => <Srcs items={r.src} max={3} /> },
      ]} />
    </>
  );
}

/* ---------- Sources ---------- */
export interface SourceRow { id: string; title: string | null; url: string | null; publisher: string | null; type: string; date: string | null; uses: number; ents: EntLite[] }
export function SourceTable({ rows }: { rows: SourceRow[] }) {
  const { f, set, dirty, reset } = useFilters({ q: '', type: '' });
  const out = useMemo(() => rows.filter(r => has(f.q, r.title, r.publisher, r.url, r.id, ...r.ents.map(e => e.name)) && (!f.type || r.type === f.type)), [rows, f]);
  return (
    <>
      <Bar><Search value={f.q} set={q => set({ q })} hint="Title, publisher or entity" /><Pick label="Any type" value={f.type} onChange={type => set({ type })} options={uniq(rows.map(r => r.type)).map(x => [x, human(x)])} /><Reset on={dirty} reset={reset} /><span className="count">{out.length} of {rows.length}</span></Bar>
      <DataTable rows={out} rowKey={r => r.id} name="sources" sort="uses" desc cols={[
        { key: 'id', label: 'Id', val: r => Number(r.id.replace(/\D/g, '')) || 0, csv: r => r.id, render: r => <span className="num xs">{r.id}</span> },
        { key: 'title', label: 'Title', val: r => r.title, render: r => (r.url ? <a className="link" href={r.url} target="_blank" rel="noopener noreferrer">{r.title ?? r.url}</a> : r.title), cls: 'wide' },
        { key: 'pub', label: 'Publisher', val: r => r.publisher, render: r => r.publisher ?? <span className="none">–</span> },
        { key: 'type', label: 'Type', val: r => human(r.type), render: r => human(r.type), cls: 'nowrap' },
        { key: 'date', label: 'Published', val: r => r.date, render: r => fmtDate(r.date) || <span className="none">–</span>, cls: 'nowrap num' },
        { key: 'ents', label: 'Supports', csv: r => r.ents.map(e => e.name).join('; '), render: r => <Many>{r.ents.map(e => <Ent key={e.id} {...e} />)}</Many>, cls: 'wide' },
        { key: 'uses', label: 'Facts citing it', num: true, val: r => r.uses, render: r => r.uses },
      ]} />
    </>
  );
}

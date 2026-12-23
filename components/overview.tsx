/** The panels under the chain on the overview page. */
import Link from 'next/link';
import type { CSSProperties } from 'react';
import type { NewsItem } from '@/industries/types';
import { reach, storyKey } from '@/lib/news';
import { ent } from '@/lib/ent';
import { fmtDate } from '@/lib/format';
import { cash, tonnes, type Buildout, type Lead, type Runner } from '@/lib/flow';
import { dealName, type Deal } from '@/lib/invest';
import type { Model } from '@/lib/model';
import { Tip } from './controls';
import { Ent } from './ui';
import { Cell, Grid, Section, Many } from './layout';
import { HeadRow, Row, Table } from './Table';

const v = (o: Record<string, string | number>) => o as CSSProperties;
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const word = (n: number) => WORDS[n] ?? String(n);

/** The big stories of the last weeks: what happened, what it could mean and who it reaches. Each opens its own graph. */
export function NewsPanel({ m, base, rows }: { m: Model; base: string; rows: NewsItem[] }) {
  return (
    <section>
      <h2>Latest news</h2>
      <Grid cols={3} className="news">{rows.map(x => {
        const r = reach(m, x), sides = ([['Buyers', r.buys], ['Suppliers', r.feeds], ['Competitors', r.rivals], ['Partners', r.partners]] as const).filter(s => s[1].length).slice(0, 3);
        return (
          <Cell as="article" key={x.url}>
            <p className="xs muted num">{fmtDate(x.date)}</p>
            <h3><Link prefetch={false} href={`${base}/news/${storyKey(x)}`}>{x.point ?? x.title}</Link></h3>
            {x.so?.[0] && <p className="so">{x.so[0]}</p>}
            {sides.length > 0 && <dl>{sides.map(([name, ids]) => <div key={name}><dt>{name}</dt><dd>{ids.slice(0, 3).map(id => m.nodeById.get(id)!.short).join(', ')}{ids.length > 3 && ` and ${ids.length - 3} more`}</dd></div>)}</dl>}
          </Cell>);
      })}</Grid>
    </section>
  );
}

/** The newest private rounds: who raised, how much and who led. */
export function MoneyPanel({ m, base, rows }: { m: Model; base: string; rows: Deal[] }) {
  return (
    <Section title="Latest money in" note={<>The newest funding rounds on file. <Link className="link" href={`${base}/capital`}>All investors and deals</Link></>}>
      <Table><thead><HeadRow><th>Company</th><th>Round</th><th>Date</th><th className="r">Raised</th><th>Led by</th></HeadRow></thead><tbody>{rows.map(d => {
        const led = d.from.filter(s => s.lead), who = (led.length ? led : d.from).slice(0, 3), more = (led.length ? led : d.from).length - who.length;
        return (
          <Row key={d.id}><td><Ent {...ent(m, d.recipient, true)} /></td><td><Link className="link" prefetch={false} href={`${base}/entities/${d.id}`}>{dealName(m, d)}</Link></td><td className="num nowrap">{fmtDate(d.date!, d.precision ?? undefined)}</td>
            <td className="r num" data-l="Raised">{d.amount ? cash(d.amount) : <span className="none">–</span>}</td>
            <td data-l={led.length ? 'Led by' : undefined}>{who.length ? <>{!led.length && <span className="muted">Lead not named: </span>}{who.map((s, i) => <span key={s.id}>{i > 0 && ', '}<Link className="link" prefetch={false} href={`${base}/entities/${s.id}`}>{m.nodeById.get(s.id)!.short}</Link></span>)}{more > 0 && <span className="muted"> and {more} more</span>}</> : <span className="none">–</span>}</td></Row>);
      })}</tbody></Table>
    </Section>
  );
}

export function RacePanel({ m, rows }: { m: Model; rows: Runner[] }) {
  const o = m.ind.overview!.race!, idx = (d: string) => +d.slice(0, 4) * 12 + +d.slice(5, 7) - 1;
  const from = idx(rows.at(-1)!.date), n = idx(m.asOf) - from + 1;
  const months = Array.from({ length: n }, (_, i) => new Date(Date.UTC(Math.floor((from + i) / 12), (from + i) % 12, 1)));
  const at = (d: string) => (100 * (idx(d) - from + (+d.slice(8, 10) - .5) / new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).getUTCDate())) / n;
  const say = (r: Runner) => `${/zero[- ]power/i.test(r.label) ? 'Critical at zero power' : /critical/i.test(r.label) ? 'Critical' : 'Cleared to run'}, ${fmtDate(r.date).replace(/ \d{4}$/, '')}`;
  return (
    <Table look="race" before={<div className="stack-y inset"><h2>{o.title}: {word(rows.length)} milestones in {word(n)} months</h2><p className="muted small">{o.note}</p></div>}>
      <thead><HeadRow><th>Company and reactor</th><th className="when"><div className="months" style={v({ '--m': n })}>{months.map(d => <span key={+d}>{d.toLocaleString('en', { month: 'short', timeZone: 'UTC' })}</span>)}</div></th><th>Fuel from</th><th>Raised to date</th><th>Buyers and partners</th><th>Next date</th></HeadRow></thead>
        <tbody>{rows.map(r => { const x = at(r.date); return (
          <Row key={r.id}>
            <td><Ent {...ent(m, r.id, true)} mark={false} focus={false} /><div className="xs muted">{[r.model && m.nodeById.get(r.model)!.short, r.output].filter(Boolean).join(', ')}</div></td>
            <td className="when"><Tip as="div" className="lane-t" text={r.label} style={v({ '--m': n, '--x': `${x}%` })}><i /><span className={x < 55 ? 'after' : ''} style={x < 55 ? { left: `calc(${x}% + 14px)` } : { right: `${100 - x}%` }}>{say(r)}</span></Tip></td>
            <td data-l="Fuel from">{r.fuel.length ? <Many>{r.fuel.map(p => (p.id ? <Ent key={p.id} {...ent(m, p.id, true)} mark={false} focus={false} /> : <span key="own">{p.note}</span>))}</Many> : <span className="none">–</span>}</td>
            <td data-l="Raised" className="num">{r.raised ? cash(r.raised) : <span className="none">–</span>}</td>
            <td data-l="Buyers and partners">{r.buyers.length + r.partners.length ? <Many>{r.buyers.map(b => <Ent key={b} {...ent(m, b, true)} mark={false} focus={false} />)}{r.partners.map(p => <div key={p.id}><Ent {...ent(m, p.id, true)} mark={false} focus={false} /><Tip as="div" className="xs muted" text={p.note}>Partner, no order on file</Tip></div>)}</Many> : <span className="none">–</span>}</td>
            <td data-l="Next">{r.next ? <><span className="num">{r.next.date}</span><div className="xs muted">{r.next.label}</div></> : <span className="none">–</span>}</td>
          </Row>); })}</tbody></Table>
  );
}

export function BuildoutPanel({ m, b }: { m: Model; b: Buildout }) {
  const max = Math.max(...b.cols.map(c => c.total)), step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(s => max / s <= 5) ?? 1000, top = Math.ceil(max / step) * step;
  const unit = tonnes(b.unit), short = (id: string) => m.nodeById.get(id)!.short, hue = (id: string) => `var(--s-${Math.min(b.makers.indexOf(id), 3) + 1})`;
  const H = 236;
  return (
    <figure>
      <h2>{b.undated ? `${b.undated} of the ${b.announced} ${unit} promised have no start date` : `${b.announced} ${unit} promised, ${b.running} running`}</h2>
      <p className="small muted"><Link className="link" href={`/${m.ind.slug}/${m.ind.focus!.slug}`}>{m.ind.focus!.name} fuel</Link> capacity by target year, {unit === 'tonnes' ? 'tonnes of uranium a year' : unit}</p>
      <div className="key">{b.makers.map(k => <span key={k}><i className="sq" style={v({ '--c': hue(k) })} />{short(k)}</span>)}{b.undated > 0 && <span><i className="sq open" />No date given</span>}</div>
      <div className="stackc"><span /><div className="plot">
        {Array.from({ length: top / step }, (_, i) => (i + 1) * step).map(g => <div className="grid" key={g} style={{ bottom: `${(100 * g) / top}%` }}><span className="num">{g}</span></div>)}
        {b.cols.map(c => <div className="col" key={c.key}>
          {c.parts.map((p, i) => <Tip as="i" key={i} className={p.dated ? '' : 'open'} style={v({ '--c': hue(p.maker), height: `${Math.max(2, (H * p.value) / top - 2)}px` })} text={`${short(p.maker)}: ${p.value} ${unit}${p.dated ? '' : ', no date'} (${p.names.join(', ')})`}>{!p.dated && <em>{p.names.join(', ')}: {p.value}</em>}</Tip>)}
          <span className="tot num">{c.total}</span></div>)}
      </div><div className="x">{b.cols.map(c => <div key={c.key}><b>{c.label}</b>{c.note}</div>)}</div></div>
      {b.undated > 0 && <p className="xs muted stack-note">No date given: {b.cols.at(-1)!.parts.filter(p => !p.dated).map(p => `${p.names.join(' and ')} ${p.value}`).join(', ')}</p>}
    </figure>
  );
}

export function LeadPanel({ d }: { d: Lead }) {
  const loose = d.rows.some(r => r.unknown.length), tone = (i: number) => (i === d.regions.length - 1 ? 'var(--faint)' : `var(--r-${i + 1})`);
  return (
    <figure>
      <h2>{d.title}</h2><p className="small muted">Players at each step of the chain, by home country. {d.note}</p>
      <div className="key">{d.regions.map((r, i) => <span key={r}><i className="sq" style={v({ '--c': tone(i) })} />{r}</span>)}{loose && <span><i className="sq open" />No country on file</span>}</div>
      <div className="share">{d.rows.map(r => [<b key={r.name}>{r.name}</b>,
        <div className="segs" key={`${r.name}s`} role="img" aria-label={[...r.parts.map((p, i) => `${d.regions[i]} ${p.length}`), ...(r.unknown.length ? [`no country on file ${r.unknown.length}`] : [])].join(', ')}>
          {r.parts.map((p, i) => p.length > 0 && <Tip key={i} text={`${d.regions[i]}: ${p.join(', ')}`} style={v({ '--v': p.length, '--c': tone(i), '--ink': 'var(--bg)' })}>{p.length}</Tip>)}{r.unknown.length > 0 && <Tip className="open" text={`No country on file: ${r.unknown.join(', ')}`} style={v({ '--v': r.unknown.length })}>{r.unknown.length}</Tip>}
        </div>])}</div>
      {d.world && <p className="small foot">{d.world.title}<span className="xs muted">{d.world.note}</span></p>}
    </figure>
  );
}

'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { human, relHuman } from '@/lib/format';
import { KIND_LABEL } from '@/lib/kinds';
import { lensRings } from '@/lib/lens';
import type { GEdge, GNode, Kind } from '@/lib/types';
import { useInd } from '../ctx';
import { Star, useFilters } from '../store';
import { FocusMark, Icon, KindMark } from '../ui';
import { FlowGraph } from './FlowGraph';
import { chainLayout, columnLayout, egoLayout, forceLayout, groupLayout, hopSet, shortestPaths, type Layout } from './layout';

const KINDS: Kind[] = ['listed', 'private', 'capital', 'asset', 'public', 'person'];

export function NetworkExplorer({ nodes, edges, view: startView = 'chain', scope: startScope = '', full = false, height = 720 }: {
  nodes: GNode[]; edges: GEdge[]; view?: 'chain' | 'force' | 'group'; scope?: string; full?: boolean; height?: number;
}) {
  const { base, lanes, categories, scopes, lens, focus: theme } = useInd();
  const router = useRouter();
  const { f, set, reset, dirty } = useFilters({ view: startView as string, scope: startScope, kinds: '', cats: '', cc: '', sure: '', focus: '', to: '', hops: '1' });
  const [sel, setSel] = useState<string | null>(null);
  const [side, setSide] = useState(false);
  useEffect(() => { if (full && window.innerWidth > 1180) setSide(true); }, [full]);

  // layouts are packed to the shape of the canvas, in steps so a small resize does not reshuffle it
  const canvas = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState(0);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const o = new ResizeObserver(([x]) => { const { width, height } = x.contentRect; if (width && height) setAspect(Math.max(.4, Math.round((width / height) * 4) / 4)); });
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const all = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes]);
  const byName = useMemo(() => new Map(nodes.map(n => [n.name.toLowerCase(), n.id])), [nodes]);
  const countries = useMemo(() => [...new Set(nodes.map(n => n.cc).filter((c): c is string => !!c))].sort(), [nodes]);
  const off = useMemo(() => ({ kinds: new Set(f.kinds.split(',').filter(Boolean)), cats: new Set(f.cats.split(',').filter(Boolean)) }), [f.kinds, f.cats]);
  const flip = (key: 'kinds' | 'cats', id: string) => {
    const s = new Set(off[key]);
    if (!s.delete(id)) s.add(id);
    set({ [key]: [...s].join(',') });
  };

  const at = f.focus && all.has(f.focus) ? f.focus : null;
  const to = at && f.to && all.has(f.to) && f.to !== at ? f.to : null;

  const g = useMemo(() => {
    const keep = (n: GNode) => n.type !== 'stage' && !off.kinds.has(n.kind)
      && (!f.scope || (f.scope === '@focus' ? n.focus : n.scopes.includes(f.scope))) && (!f.cc || n.cc === f.cc);
    let ns = nodes.filter(n => keep(n) || n.id === at || n.id === to);
    let ids = new Set(ns.map(n => n.id));
    let es = edges.filter(e => !e.hub && ids.has(e.from) && ids.has(e.to) && !off.cats.has(e.cat) && (f.sure !== 'fact' || !e.fwd) && (f.sure !== 'high' || (!e.fwd && e.conf === 'high')));
    let layout: Layout, paths: string[][] = [];
    if (at && to) {
      paths = shortestPaths(es, at, to, 10).map(p => p.path);
      ids = new Set(paths.flat());
      ns = ns.filter(n => ids.has(n.id));
      const step = new Map<string, number>();
      paths.forEach(p => p.forEach((id, i) => step.set(id, i)));
      const len = paths[0]?.length ?? 0;
      es = es.filter(e => ids.has(e.from) && ids.has(e.to) && Math.abs(step.get(e.from)! - step.get(e.to)!) === 1);
      layout = columnLayout(ns, es, Array.from({ length: len }, (_, i) => ({ id: `s${i}`, title: i === 0 ? 'From' : i === len - 1 ? 'To' : `Step ${i}`, ids: ns.filter(n => step.get(n.id) === i).map(n => n.id) })), { gap: 190 });
    } else if (at) {
      const hops = Number(f.hops) || 1;
      ids = hopSet(es, at, hops);
      ns = ns.filter(n => ids.has(n.id));
      es = es.filter(e => ids.has(e.from) && ids.has(e.to) && (hops > 1 || e.from === at || e.to === at));
      layout = hops === 1 ? egoLayout(ns, at, lensRings(lens, es, at)) : forceLayout(ns, es, lanes, at, aspect || 1.6);
    } else if (f.view === 'force') {
      const linked = new Set(es.flatMap(e => [e.from, e.to]));
      ns = ns.filter(n => linked.has(n.id));
      layout = forceLayout(ns, es, lanes, undefined, aspect || 1.6);
    } else if (f.view === 'group') layout = groupLayout(ns, g2 => human(g2), aspect || 1.6);
    else layout = chainLayout(ns, lanes, aspect || 1.6);
    return { ns, es, layout, paths };
  }, [nodes, edges, off, f.scope, f.cc, f.sure, f.view, f.hops, at, to, lanes, lens, aspect]);

  const cur = sel ? all.get(sel) ?? null : at ? all.get(at)! : null;
  const rings = useMemo(() => (cur ? lensRings(lens, edges.filter(e => !e.hub), cur.id) : []), [cur, edges, lens]);
  const setFocus = (id: string) => { set({ focus: id, to: '' }); setSel(null); };
  const lookup = (v: string, then: (id: string) => void) => { const id = byName.get(v.trim().toLowerCase()); if (id) then(id); };

  return (
    <div className={`net${full ? ' full' : ''}`} style={full ? undefined : { height }}>
      <div className="net-bar">
        <button className="btn" aria-pressed={side} onClick={() => setSide(!side)}><Icon name="filter" />Filters</button>
        {at ? (
          <>
            <button className="btn" onClick={() => { set({ focus: '', to: '', hops: '1' }); setSel(null); }}><Icon name="close" />Back to full map</button>
            {!to && <div className="seg" role="group" aria-label="Distance">{['1', '2', '3'].map(h => <button key={h} aria-pressed={f.hops === h} onClick={() => set({ hops: h })}>{h === '1' ? 'Direct links' : `${h} steps`}</button>)}</div>}
            <span className="small">{to ? <>{g.paths.length ? `${g.paths.length}${g.paths.length === 10 ? '+' : ''} shortest ${g.paths.length === 1 ? 'route' : 'routes'}, ${g.paths[0].length - 1} links` : 'No route'} from <b>{all.get(at)!.short}</b> to <b>{all.get(to)!.short}</b></> : <>Around <b>{all.get(at)!.name}</b></>}</span>
          </>
        ) : (
          <div className="seg" role="group" aria-label="Layout">
            {([['chain', 'Supply chain'], ['force', 'Network'], ['group', 'By type']] as const).map(([v, l]) => <button key={v} aria-pressed={f.view === v} onClick={() => { set({ view: v }); setSel(null); }}>{l}</button>)}
          </div>
        )}
        {theme && !at && <button className="btn" aria-pressed={f.scope === '@focus'} onClick={() => set({ scope: f.scope === '@focus' ? '' : '@focus' })} style={f.scope === '@focus' ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}><FocusMark />{theme.name} only</button>}
        <span className="small muted" style={{ marginLeft: 'auto' }}>{g.layout.placed.length} entities, {g.es.length} links</span>
        {dirty && <button className="btn ghost" onClick={() => { reset(); setSel(null); }}>Reset</button>}
        {!full && <Link className="btn" href={`${base}/network${f.scope ? `?scope=${encodeURIComponent(f.scope)}` : ''}`}><Icon name="expand" />Full screen</Link>}
      </div>
      <div className="net-body">
        {side && (
          <div className="net-side">
            <fieldset><legend>Focus on</legend>
              <input className="inp" list="net-names" aria-label="Focus on an entity" placeholder="Company, person, plant…" key={`a${at}`} defaultValue={at ? all.get(at)!.name : ''} onChange={e => lookup(e.target.value, setFocus)} />
              {at && <input className="inp" list="net-names" aria-label="Find a route to" placeholder="Find a route to…" key={`b${to}`} defaultValue={to ? all.get(to)!.name : ''} onChange={e => { if (!e.target.value) set({ to: '' }); else lookup(e.target.value, id => set({ to: id })); }} />}
              <datalist id="net-names">{nodes.filter(n => n.type !== 'stage').map(n => <option key={n.id} value={n.name} />)}</datalist>
            </fieldset>
            <fieldset><legend>Slice</legend>
              <select className="inp" aria-label="Slice" value={f.scope} onChange={e => set({ scope: e.target.value })}>
                <option value="">{scopes[0]?.label}</option>
                {theme && <option value="@focus">{theme.name} only</option>}
                {scopes.slice(1).map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
              <select className="inp" aria-label="Country" value={f.cc} onChange={e => set({ cc: e.target.value })}><option value="">Any country</option>{countries.map(c => <option key={c}>{c}</option>)}</select>
              <select className="inp" aria-label="Certainty" value={f.sure} onChange={e => set({ sure: e.target.value })}><option value="">Confirmed and planned links</option><option value="fact">Confirmed links only</option><option value="high">High-confidence links only</option></select>
            </fieldset>
            <fieldset><legend>Show</legend>
              {KINDS.map(k => <label className="check" key={k}><input type="checkbox" checked={!off.kinds.has(k)} onChange={() => flip('kinds', k)} /><KindMark kind={k} />{KIND_LABEL[k]}</label>)}
            </fieldset>
          </div>
        )}
        <div className="net-canvas" ref={canvas}>
          {!aspect ? null : g.layout.placed.length
            ? <FlowGraph nodes={g.ns} edges={g.es} layout={g.layout} selected={sel} onSelect={setSel} onOpen={id => router.push(`${base}/entities/${id}`)} labels={!!at && g.es.length <= 16} minimap={full && !at} embedded={!full} />
            : !nodes.some(n => n.type !== 'stage') ? <div className="empty">No companies, people or plants in the data yet.</div>
            : <div className="empty">Nothing matches these filters. <button className="btn" onClick={reset}>Reset filters</button></div>}
        </div>
        {cur && (sel || (at && !to)) && (
          <aside className="net-panel" aria-label={cur.name}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <div style={{ flex: 1 }}><h2>{cur.name}</h2><p className="muted">{[KIND_LABEL[cur.kind], cur.cc, cur.op !== 'unknown' && cur.op !== 'not_applicable' ? human(cur.op).toLowerCase() : null].filter(Boolean).join(', ')}{cur.ticker && <span className="tick"> {cur.ticker}</span>}</p></div>
              <Star id={cur.id} name={cur.name} />
              {sel && <button className="star" aria-label="Close" onClick={() => setSel(null)}><Icon name="close" /></button>}
            </div>
            {cur.desc && <p className="muted">{cur.desc}</p>}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <Link className="btn primary" href={`${base}/entities/${cur.id}`}>Open profile</Link>
              {cur.id !== at && <button className="btn" onClick={() => setFocus(cur.id)}>Focus here</button>}
              {at && cur.id !== at && cur.id !== to && <button className="btn" onClick={() => { set({ to: cur.id }); setSel(null); }}>Route from {all.get(at)!.short}</button>}
            </div>
            {rings.map(r => (
              <div className="grp" key={r.id}><h4>{r.title}</h4>
                {r.links.map(({ e, other }) => { const o = all.get(other)!; return (
                  <button className="pick" key={e.id} title={e.note ?? undefined} onClick={() => (g.layout.placed.some(p => p.id === other) ? setSel(other) : setFocus(other))}>
                    <KindMark kind={o.kind} /><span className="nm">{o.short}</span><span className="faint xs">{relHuman(e.type)}{e.fwd ? ', planned' : ''}</span>
                  </button>); })}
              </div>
            ))}
          </aside>
        )}
      </div>
      <div className="net-key">
        {categories.map(c => <button key={c.id} aria-pressed={!off.cats.has(c.id)} onClick={() => flip('cats', c.id)} title={`Show or hide: ${c.label}`}><i style={{ borderColor: `var(${c.color})` }} />{c.label}</button>)}
        <span><b className="sw" />Planned or not yet confirmed</span>
        {theme && <span><FocusMark />{theme.name} chain</span>}
      </div>
    </div>
  );
}

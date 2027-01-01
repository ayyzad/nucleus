'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cardOf } from '@/lib/card';
import { human } from '@/lib/format';
import { KIND_LABEL } from '@/lib/kinds';
import { lensRings } from '@/lib/lens';
import type { GEdge, GNode, Kind } from '@/lib/types';
import { byCountry, Button, Check, Choose, Group, Pick, Tip, Toggle } from '../controls';
import { CardView } from '../Card';
import { useInd } from '../ctx';
import { Finder } from '../Finder';
import { useFilters } from '../store';
import { FocusMark, Icon, KindMark } from '../ui';
import { FlowGraph } from './FlowGraph';
import { chainLayout, columnLayout, egoLayout, forceLayout, groupLayout, hopSet, shortestPaths, shortLayout, sorts, steps, type Layout } from './layout';

const KINDS: Kind[] = ['listed', 'private', 'capital', 'asset', 'public', 'person', 'topic', 'idea'];

/** From here on a picture of everybody is too dense to read, so it opens with the most linked. */
const MANY = 80;

export function NetworkExplorer({ nodes, edges, view: startView = 'chain', scope: startScope = '', full = false, about = false, height = 720 }: {
  nodes: GNode[]; edges: GEdge[]; view?: 'chain' | 'force' | 'group'; scope?: string; full?: boolean; height?: number;
  /** The page already picked the subject, so the button that narrows to the focus chain is left out. */
  about?: boolean;
}) {
  const { base, lanes, categories, scopes, lens, focus } = useInd(), theme = about ? null : focus;
  const router = useRouter();
  const { f, set, reset, dirty } = useFilters({ view: startView as string, scope: startScope, kinds: '', cats: '', cc: '', sure: '', names: 'most', only: '', focus: '', to: '', hops: '1' });
  const [sel, setSel] = useState<string | null>(null);
  const [side, setSide] = useState(false);
  useEffect(() => { if (full && window.innerWidth > 1180) setSide(true); }, [full]);

  // layouts are packed to the shape of the canvas, in steps so a small resize does not reshuffle it
  const canvas = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState(0), [live, setLive] = useState(''), [room, setRoom] = useState('');
  // the card that opens beside the picture makes it narrower; who is drawn stays, so the name just picked does not leave
  const open = useRef(false);
  useEffect(() => { open.current = !!sel; }, [sel]);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const o = new ResizeObserver(([x]) => { const { width, height } = x.contentRect; if (width && height) { const now = `${Math.round(width / 40) * 40}x${Math.round(height / 40) * 40}`; setLive(now); if (!open.current) setRoom(now); setAspect(Math.max(.4, Math.round((width / height) * 4) / 4)); } });
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const all = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes]);
  const kinds = useMemo(() => KINDS.filter(k => nodes.some(n => n.kind === k)), [nodes]);
  const names = useMemo(() => nodes.filter(n => n.type !== 'stage').map(n => ({ value: n.id, label: n.name })), [nodes]);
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
    let layout: Layout, paths: string[][] = [], total = 0;
    const [w, h] = room.split('x').map(Number), few = f.names !== 'all' && !f.only && ns.length > MANY;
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
      total = ns.length;
      if (few) ns = [...ns].sort((a, b) => b.deg - a.deg || a.name.localeCompare(b.name)).slice(0, MANY);
      if (few) { ids = new Set(ns.map(n => n.id)); es = es.filter(e => ids.has(e.from) && ids.has(e.to)); }
      layout = forceLayout(ns, es, lanes, undefined, aspect || 1.6);
    } else {
      const groups = f.view === 'group' ? sorts(ns, human) : steps(lanes);
      total = ns.length;
      const only = f.only && groups.find(x => x.id === f.only);
      if (only) ns = ns.filter(only.of);
      layout = few ? shortLayout(ns, groups, { w: w || 1170, h: h || 560 }) : f.view === 'group' ? groupLayout(ns, human, aspect || 1.6) : chainLayout(ns, lanes, aspect || 1.6);
      if (few || only) { ids = new Set(layout.placed.map(p => p.id)); ns = ns.filter(n => ids.has(n.id)); es = es.filter(e => ids.has(e.from) && ids.has(e.to)); }
    }
    return { ns, es, layout, paths, total };
  }, [nodes, edges, off, f.scope, f.cc, f.sure, f.view, f.hops, f.names, f.only, at, to, lanes, lens, aspect, room]);

  const who = sel ?? at;
  const cur = useMemo(() => { const n = who && all.get(who); return n ? cardOf(lens, n, edges, id => all.get(id)) : null; }, [who, all, edges, lens]);
  const setRef = useRef(set);
  useEffect(() => { setRef.current = set; });
  const showAll = useCallback((only: string) => { setRef.current({ only }); setSel(null); }, []);
  const setFocus = (id: string) => { set({ focus: id, to: '' }); setSel(null); };

  return (
    <div className={`net${full ? ' full' : ''}`} style={full ? undefined : { height }}>
      <div className="net-bar">
        <Toggle className="btn" pressed={side} onPressedChange={setSide}><Icon name="filter" />Filters</Toggle>
        {at ? (
          <>
            <Button onClick={() => { set({ focus: '', to: '', hops: '1' }); setSel(null); }}><Icon name="close" />Back to full map</Button>
            {!to && <Choose label="Distance" value={f.hops} onChange={hops => set({ hops })} options={[['1', 'Direct links'], ['2', '2 steps'], ['3', '3 steps']]} />}
            <span className="small">{to ? <>{g.paths.length ? `${g.paths.length}${g.paths.length === 10 ? '+' : ''} shortest ${g.paths.length === 1 ? 'route' : 'routes'}, ${g.paths[0].length - 1} links` : 'No route'} from <b>{all.get(at)!.short}</b> to <b>{all.get(to)!.short}</b></> : <>Around <b>{all.get(at)!.name}</b></>}</span>
          </>
        ) : (
          <Choose label="Layout" value={f.view} onChange={view => { set({ view, only: '' }); setSel(null); }} options={[...(lanes.length ? [['chain', 'Supply chain'] as const] : []), ['force', 'Network'], ['group', 'By type']]} />
        )}
        {!at && f.only && <Button onClick={() => { set({ only: '' }); setSel(null); }}><Icon name="close" />Back to everything</Button>}
        {!at && !f.only && g.total > MANY && <Choose label="How many names" value={f.names} onChange={names => { set({ names }); setSel(null); }} options={[['most', 'Most linked'], ['all', 'All']]} />}
        {theme && !at && <Toggle className="btn" pressed={f.scope === '@focus'} onPressedChange={on => set({ scope: on ? '@focus' : '' })}><FocusMark />{theme.name} only</Toggle>}
        <span className="small muted end">{g.total > g.layout.placed.length ? `${g.layout.placed.length.toLocaleString('en-US')} of ${g.total.toLocaleString('en-US')}` : g.layout.placed.length.toLocaleString('en-US')} names{g.es.length > 0 && `, ${g.es.length.toLocaleString('en-US')} links`}</span>
        {dirty && <Button kind="ghost" onClick={() => { reset(); setSel(null); }}>Reset</Button>}
        {!full && <Link className="btn" href={`${base}/network${f.scope ? `?scope=${encodeURIComponent(f.scope)}` : ''}`}><Icon name="expand" />Full screen</Link>}
      </div>
      <div className="net-body">
        {side && (
          <div className="net-side">
            <Group title="Focus on">
              <Finder label="Company, person, plant" items={names} value={at ?? ''} onChange={setFocus} onClear={() => set({ focus: '', to: '' })} empty="No match." />
              {at && <Finder label="Find a route to" items={names} value={to ?? ''} onChange={id => set({ to: id })} onClear={() => set({ to: '' })} empty="No match." />}
            </Group>
            <Group title="Slice">
              {(scopes.length > 1 || theme) && <Pick label={scopes[0]?.label ?? 'Everything'} value={f.scope} onChange={scope => set({ scope })} options={[...(theme ? [['@focus', `${theme.name} only`] as [string, string]] : []), ...scopes.slice(1).map(s => [s.id, s.label] as [string, string])]} />}
              {countries.length > 1 && <Pick label="Any country" value={f.cc} onChange={cc => set({ cc })} options={byCountry(countries)} />}
              <Pick label="Confirmed and planned links" value={f.sure} onChange={sure => set({ sure })} options={[['fact', 'Confirmed links only'], ['high', 'High-confidence links only']]} />
            </Group>
            <Group title="Show">
              {kinds.map(k => <Check key={k} on={!off.kinds.has(k)} set={() => flip('kinds', k)}><KindMark kind={k} />{KIND_LABEL[k]}</Check>)}
            </Group>
          </div>
        )}
        <div className="net-canvas" ref={canvas}>
          {!aspect ? null : g.layout.placed.length
            ? <FlowGraph nodes={g.ns} edges={g.es} layout={g.layout} selected={sel} onSelect={setSel} onFrame={showAll} canvas={live} onOpen={id => router.push(`${base}/entities/${id}`)} labels={!!at && g.es.length <= 16} minimap={full && !at} embedded={!full} />
            : !nodes.some(n => n.type !== 'stage') ? <div className="empty">No companies, people or plants in the data yet.</div>
            : <div className="empty">Nothing matches these filters. <Button onClick={reset}>Reset filters</Button></div>}
        </div>
        {cur && (sel || (at && !to)) && (
          <aside className="net-panel" aria-label={cur.name}>
            <CardView card={cur} onClose={sel ? () => setSel(null) : undefined} onPick={id => (g.layout.placed.some(p => p.id === id) ? setSel(id) : setFocus(id))}>
              {cur.id !== at && <Button onClick={() => setFocus(cur.id)}>Focus here</Button>}
              {at && cur.id !== at && cur.id !== to && <Button onClick={() => { set({ to: cur.id }); setSel(null); }}>Route from {all.get(at)!.short}</Button>}
            </CardView>
          </aside>
        )}
      </div>
      <div className="net-key">
        {categories.map(c => <Tip as={Toggle} key={c.id} pressed={!off.cats.has(c.id)} onPressedChange={() => flip('cats', c.id)} text={`Show or hide: ${c.label}`}><i style={{ borderColor: `var(${c.color})` }} />{c.label}</Tip>)}
        <span><b className="sw" />Planned or not yet confirmed</span>
        {focus && <span><FocusMark />{focus.name} chain</span>}
      </div>
    </div>
  );
}

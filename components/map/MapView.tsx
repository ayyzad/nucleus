'use client';
/** The map: who is in which town. It pans and zooms with the library the graphs use; the outlines are ours (scripts/places.ts), so nothing is asked of a map service. */
import '@xyflow/react/style.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Panel, ReactFlow, ReactFlowProvider, useReactFlow, useViewportStore, ViewportPortal, type Node, type NodeProps } from '@xyflow/react';
import { Toolbar } from '@base-ui/react/toolbar';
import { KIND_LABEL } from '@/lib/kinds';
import { FINE, MAP, pins, type Pin, type Spot } from '@/lib/places';
import type { Kind } from '@/lib/types';
import { useCard } from '../Card';
import { Button, byCountry, Choose, Pick, Press, Reveal, Tip } from '../controls';
import { useInd } from '../ctx';
import { Finder } from '../Finder';
import { Bar, Stack } from '../layout';
import { useFilters } from '../store';
import { Icon, KindMark } from '../ui';
import world from './world.json';

export interface Place { id: string; name: string; short: string; kind: Kind; site: boolean; cc: string | null; spot: Spot | null; city: string | null; steps: string[]; topics: string[] }

const MIN = .28, MAX = 40, KINDS: Kind[] = ['listed', 'private', 'capital', 'public', 'asset'];
type PinNode = Node<{ pin: Pin<Place>; on: boolean; named: boolean; pick: (p: Pin<Place>) => void }, 'pin'>;

const townName = (p: Pin<Place>) => (p.towns > 1 ? `Around ${p.name.split(',')[0]}` : p.name);

/** One name shows its own mark. Several show how many, in a ring split by what they are. */
function PinMark({ data: { pin, on, named, pick } }: NodeProps<PinNode>) {
  const one = pin.items.length === 1 ? pin.items[0] : null, label = one ? one.short : townName(pin);
  let at = 0;
  const ring = KINDS.map(k => { const n = pin.items.filter(i => i.kind === k).length, from = at; at += n; return n ? `var(--pin-${k}) ${(from / pin.items.length) * 100}% ${(at / pin.items.length) * 100}%` : ''; }).filter(Boolean).join(', ');
  return (
    <div className={`pin${on ? ' on' : ''}`}>
      <Tip as={Press} className={one ? 'pin-1' : 'pin-n num'} data-size={pin.items.length > 14 ? 'l' : pin.items.length > 4 ? 'm' : 's'} style={one ? undefined : { ['--ring' as string]: `conic-gradient(${ring})` }}
        aria-label={one ? `${one.name}, ${pin.name}` : `${label}: ${pin.items.length} names`} text={one ? <><b>{one.name}</b><br />{pin.name}</> : <><b>{label}</b><br />{pin.items.slice(0, 5).map(i => i.short).join(', ')}{pin.items.length > 5 && ` and ${pin.items.length - 5} more`}</>} onClick={() => pick(pin)}>
        {one ? <KindMark kind={one.kind} /> : <span>{pin.items.length}</span>}
      </Tip>
      {named && <span className="pin-l">{label}</span>}
    </div>
  );
}
const nodeTypes = { pin: PinMark };

/** Which marks have room for their name to the right, the busiest first. */
function room(ps: Pin<Place>[], zoom: number, always: string | null) {
  const taken = ps.map(p => ({ k: p.key, x: p.x * zoom - 14, y: p.y * zoom - 14, w: 28, h: 28 })), out = new Set<string>();
  for (const p of [...ps].sort((a, b) => +(b.key === always) - +(a.key === always) || b.items.length - a.items.length)) {
    const text = p.items.length === 1 ? p.items[0].short : townName(p), b = { k: p.key, x: p.x * zoom + 14, y: p.y * zoom - 9, w: text.length * 7 + 10, h: 18 };
    if (taken.some(t => t.k !== p.key && b.x < t.x + t.w && t.x < b.x + b.w && b.y < t.y + t.h && t.y < b.y + b.h)) continue;
    taken.push(b); out.add(p.key);
  }
  return out;
}

function Canvas({ places, focus, onTown }: { places: Place[]; /** Someone to fly to. */ focus: Place | null; onTown: (p: Pin<Place> | null) => void }) {
  const flow = useReactFlow(), card = useCard(), raw = useViewportStore(s => s.transform[2]), box = useRef<HTMLDivElement>(null);
  // marks regroup in steps, not on every frame of a zoom
  const zoom = 2 ** (Math.round(Math.log2(raw) * 3) / 3);
  const ps = useMemo(() => pins(places, zoom), [places, zoom]);
  const at = card.at ? ps.find(p => p.items.some(i => i.id === card.at))?.key ?? null : null;
  const fit = useMemo(() => {
    const s = places.flatMap(p => (p.spot ? [p.spot] : []));
    if (!s.length) return { x: 0, y: 0, width: MAP.w, height: MAP.h };
    const x = Math.min(...s.map(p => p.x)), y = Math.min(...s.map(p => p.y)), w = Math.max(...s.map(p => p.x)) - x, h = Math.max(...s.map(p => p.y)) - y;
    return { x: x - 24, y: y - 8, width: w + 64, height: h + 16 };
  }, [places]);
  useEffect(() => { const t = requestAnimationFrame(() => void flow.fitBounds(fit, { padding: .04 })); return () => cancelAnimationFrame(t); }, [fit, flow]);
  useEffect(() => { if (focus?.spot) void flow.setCenter(focus.spot.x, focus.spot.y, { zoom: 12, duration: 500 }); }, [focus, flow]);

  const nodes = useMemo((): PinNode[] => {
    const named = room(ps, zoom, at);
    const pick = (p: Pin<Place>) => {
      if (p.items.length === 1) { onTown(null); card.open(p.items[0].id); return; }
      // zoom until its towns part; towns that never do are listed together
      const spots = p.items.map(i => i.spot!), far = Math.max(...spots.map(s => Math.hypot(s.x - p.x, s.y - p.y)));
      onTown(p);
      if (p.towns > 1 && far * MAX > 40 && box.current) {
        const cx = (Math.min(...spots.map(s => s.x)) + Math.max(...spots.map(s => s.x))) / 2, cy = (Math.min(...spots.map(s => s.y)) + Math.max(...spots.map(s => s.y))) / 2;
        void flow.setCenter(cx, cy, { zoom: Math.min(MAX, Math.max(flow.getZoom() * 1.8, (Math.min(box.current.clientWidth, box.current.clientHeight) * .35) / far)), duration: 400 });
      }
    };
    return ps.map(p => ({ id: p.key, type: 'pin', position: { x: p.x, y: p.y }, width: 1, height: 1, measured: { width: 1, height: 1 }, data: { pin: p, on: p.key === at, named: named.has(p.key), pick }, zIndex: p.key === at ? 2 : 1 }));
  }, [ps, zoom, at, card, flow, onTown]);

  return (
    <div className="map-c" ref={box} style={{ ['--one' as string]: 1 / raw }}>
      <ReactFlow<PinNode> nodes={nodes} edges={[]} nodeTypes={nodeTypes} minZoom={MIN} maxZoom={MAX} translateExtent={[[-60, -40], [MAP.w + 60, MAP.h + 40]]}
        nodesDraggable={false} nodesConnectable={false} nodesFocusable={false} elementsSelectable={false} zoomOnDoubleClick={false} deleteKeyCode={null} selectionKeyCode={null} multiSelectionKeyCode={null} onPaneClick={() => { onTown(null); card.open(null); }}>
        <ViewportPortal>
          <svg className="map-land" width={MAP.w} height={MAP.h} viewBox={`0 0 ${MAP.w * FINE} ${MAP.h * FINE}`} aria-hidden="true"><path className="land" d={world.land} /><path className="states" d={world.states} /><path className="borders" d={world.borders} /></svg>
        </ViewportPortal>
        <Panel position="bottom-right"><Toolbar.Root className="zoom" orientation="vertical" aria-label="Zoom">{([['Zoom in', 'plus', () => flow.zoomIn()], ['Zoom out', 'minus', () => flow.zoomOut()], ['Show everyone', 'expand', () => flow.fitBounds(fit, { padding: .04, duration: 300 })]] as const).map(([l, icon, go]) => <Toolbar.Button key={l} aria-label={l} onClick={() => void go()}><Icon name={icon} /></Toolbar.Button>)}</Toolbar.Root></Panel>
      </ReactFlow>
    </div>
  );
}

const Names = ({ list }: { list: Place[] }) => { const card = useCard(); return <ul className="map-names">{list.map(p => <li key={p.id}><Press className="map-name" aria-pressed={card.at === p.id} onClick={() => card.open(p.id)}><KindMark kind={p.kind} /><span className="nm">{p.short}</span></Press></li>)}</ul>; };

export function MapView({ places, topics }: { places: Place[]; topics: [string, string][] }) {
  const { lanes } = useInd(), card = useCard();
  const { f, set, dirty, reset } = useFilters({ show: 'all', step: '', topic: '' });
  const [town, setTown] = useState<Pin<Place> | null>(null), [focus, setFocus] = useState<Place | null>(null);
  const change = (p: Partial<typeof f>) => { set(p); setTown(null); setFocus(null); };
  const list = useMemo(() => places.filter(p => (f.show === 'all' || p.site === (f.show === 'sites')) && (!f.step || p.steps.includes(f.step)) && (!f.topic || p.topics.includes(f.topic))), [places, f.show, f.step, f.topic]);
  const on = useMemo(() => list.filter(p => p.spot), [list]);
  const off = useMemo(() => {
    const by = new Map<string, Place[]>();
    list.filter(p => !p.spot).forEach(p => by.set(p.cc ?? '', [...(by.get(p.cc ?? '') ?? []), p]));
    const named = byCountry([...by.keys()].filter(Boolean));
    return [...named, ...(by.has('') ? [['', 'No location on file'] as [string, string]] : [])].map(([cc, name]) => ({ cc, name, list: by.get(cc)!.sort((a, b) => a.short.localeCompare(b.short)) }));
  }, [list]);
  const missing = list.length - on.length;
  return (
    <Stack>
      <Bar>
        <Choose label="Show" value={f.show} onChange={show => change({ show })} options={[['all', 'Everyone'], ['offices', 'Offices'], ['sites', 'Plants and projects']]} />
        <Pick label="Every step" value={f.step} onChange={step => change({ step })} options={lanes.filter(l => l.kind === 'stage').map(l => [l.id, l.name])} />
        <Pick label="Every topic" value={f.topic} onChange={topic => change({ topic })} options={topics} />
        {dirty && <Button kind="ghost" onClick={() => { reset(); setTown(null); setFocus(null); }}>Reset</Button>}
        <span className="small muted end">{on.length} of {list.length} have a city on file</span>
      </Bar>
      <div className="map">
        <div className="map-side">
          <Finder label="Find on the map" items={on.map(p => ({ value: p.id, label: p.name, note: p.spot!.name }))} value={focus?.id ?? ''} onChange={id => { setTown(null); setFocus(on.find(p => p.id === id)!); card.open(id); }} onClear={() => setFocus(null)} empty="Nobody by that name has a city on file." />
          {town ? <section><div className="line top"><h2>{townName(town)}</h2><Press className="star" aria-label="Close the list" onClick={() => setTown(null)}><Icon name="close" /></Press></div><Names list={[...town.items].sort((a, b) => a.short.localeCompare(b.short))} /></section>
            : <section><h2>Not on the map ({missing})</h2><p className="muted small">{missing ? 'No city on file, so they are listed here rather than guessed.' : 'Everyone here has a city on file.'}</p>
              {off.map(g => <Reveal key={g.cc} lazy head={<><span className="map-cc">{g.name}</span><span className="num muted">{g.list.length}</span></>}><Names list={g.list} /></Reveal>)}</section>}
        </div>
        {on.length ? <ReactFlowProvider><Canvas places={on} focus={focus} onTown={setTown} /></ReactFlowProvider> : <div className="map-c"><p className="empty">Nobody that matches has a city on file. <Button onClick={reset}>Reset filters</Button></p></div>}
        <div className="net-key">{KINDS.map(k => <span key={k}><KindMark kind={k} />{k === 'asset' ? 'Plant or project' : KIND_LABEL[k]}</span>)}<span>A number is several names in one place. Click it to come closer or list them.</span></div>
      </div>
    </Stack>
  );
}

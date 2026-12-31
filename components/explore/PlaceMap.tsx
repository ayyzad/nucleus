'use client';
/** The places of a list on a map. Full squares stand on the site itself, dashed ones only near it. Pressing one shows what it is. */
import '@xyflow/react/style.css';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlow, ReactFlowProvider, useReactFlow, useViewportStore, ViewportPortal, type Node, type NodeProps } from '@xyflow/react';
import { Toolbar } from '@base-ui/react/toolbar';
import { Press, Tip } from '@/components/controls';
import { Finder } from '@/components/Finder';
import { Land } from '@/components/map/Land';
import { Icon } from '@/components/ui';
import { degrees, flat, MAP, named, pins, type Pin, type Spot } from '@/lib/places';
import { cx, Ico } from './parts';

export interface Site { key: string; name: string; word: string; about?: string; href: string; lat: number; lon: number; exact: boolean; /** How many links it has. */ n: number }
type At = Site & { spot: Spot };
type SpotNode = Node<{ pin: Pin<At>; on: boolean; label: string | null; pick: (p: Pin<At>) => void }, 'spot'>;

const MIN = .28, MAX = 160, NEAR = 30, FEW = 6;
const short = (s: string) => (s.length > 32 ? `${s.slice(0, 30).trimEnd()}…` : s);
const label = (p: Pin<At>) => (p.items.length === 1 ? short(p.items[0].name) : '');
const links = (n: number) => `${n} ${n === 1 ? 'link' : 'links'}`;

function Mark({ data: { pin, on, label: text, pick } }: NodeProps<SpotNode>) {
  const one = pin.items.length === 1 ? pin.items[0] : null;
  return (
    <div className={cx('pin', on && 'on')}>
      <Tip as={Press} className={cx('x-spot', !one && 'many', one && !one.exact && 'near')} aria-label={one ? `${one.name}, ${one.word}` : `${pin.items.length} places around ${pin.name}`} aria-pressed={on} onClick={() => pick(pin)}
        text={one ? <><b>{one.name}</b><br />{one.word}</> : <>{pin.items.slice(0, 5).map(i => <span key={i.key}>{i.name}<br /></span>)}{pin.items.length > 5 && `and ${pin.items.length - 5} more`}</>}>{one ? <i /> : pin.items.length}</Tip>
      {text && <span className="pin-l">{text}</span>}
    </div>
  );
}
const nodeTypes = { spot: Mark };

function Canvas({ places, missing }: { places: Site[]; missing: number }) {
  const flow = useReactFlow(), raw = useViewportStore(s => s.transform[2]), frame = useRef<HTMLDivElement>(null), [sel, setSel] = useState<string[]>([]), [all, setAll] = useState(false);
  // the whole document goes full screen, or the lists that open on top would stay behind the map
  const [full, setFull] = useState(false), fill = (on: boolean) => { setFull(on); if (on) document.documentElement.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  useEffect(() => {
    if (!full) return;
    const gone = () => { if (!document.fullscreenElement) setFull(false); }, key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.fullscreenElement) setFull(false); };
    document.addEventListener('fullscreenchange', gone); window.addEventListener('keydown', key);
    return () => { document.removeEventListener('fullscreenchange', gone); window.removeEventListener('keydown', key); };
  }, [full]);
  // marks regroup in steps, not on every frame of a zoom
  const zoom = 2 ** (Math.round(Math.log2(raw) * 3) / 3);
  const at = useMemo(() => places.map((p): At => { const [x, y] = flat(p.lon, p.lat); return { ...p, spot: { name: p.name, x, y } }; }), [places]);
  const ps = useMemo(() => pins(at, zoom, NEAR), [at, zoom]);
  const fit = useMemo(() => {
    const xs = at.map(p => p.spot.x), ys = at.map(p => p.spot.y), x = Math.min(...xs), y = Math.min(...ys);
    return { x: x - 24, y: y - 12, width: Math.max(...xs) - x + 64, height: Math.max(...ys) - y + 24 };
  }, [at]);
  useEffect(() => { const t = requestAnimationFrame(() => void flow.fitBounds(fit, { padding: .02 })); return () => cancelAnimationFrame(t); }, [fit, flow, full]);

  const show = (keys: string[]) => { setSel(keys); setAll(false); };
  const nodes = useMemo((): SpotNode[] => {
    const text = named(ps, zoom, label, p => p.items.reduce((n, i) => n + i.n, 0), sel.length === 1 ? ps.find(p => p.items.some(i => i.key === sel[0]))?.key ?? null : null);
    const pick = (p: Pin<At>) => {
      const xs = p.items.map(i => i.spot.x), ys = p.items.map(i => i.spot.y), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys), box = frame.current!;
      // come closer until they part. Those that never do are listed together
      if (p.items.length > 1 && Math.max(w, h) * MAX > 2 * NEAR) { show([]); void flow.setCenter(Math.min(...xs) + w / 2, Math.min(...ys) + h / 2, { zoom: Math.min(MAX, Math.max(flow.getZoom() * 1.8, .6 * Math.min(box.clientWidth / (w || .01), box.clientHeight / (h || .01)))), duration: 400 }); }
      else show(p.items.map(i => i.key));
    };
    return ps.map(p => { const on = p.items.some(i => sel.includes(i.key)); return { id: p.key, type: 'spot', position: { x: p.x, y: p.y }, width: 1, height: 1, measured: { width: 1, height: 1 }, data: { pin: p, on, label: text.has(p.key) ? label(p) : null, pick }, zIndex: on ? 2 : 1 }; });
  }, [ps, zoom, sel, flow]);

  const chosen = at.filter(p => sel.includes(p.key)).sort((a, b) => b.n - a.n), one = chosen.length === 1 ? chosen[0] : null, near = at.some(p => !p.exact);
  return (
    <div className={cx('x-geo map-c', full && 'full', chosen.length > 0 && 'open')} ref={frame} style={{ ['--one' as string]: 1 / raw }}>
      <ReactFlow<SpotNode> nodes={nodes} edges={[]} nodeTypes={nodeTypes} minZoom={MIN} maxZoom={MAX} translateExtent={[[-60, -40], [MAP.w + 60, MAP.h + 40]]} zoomOnScroll={full} preventScrolling={full}
        nodesDraggable={false} nodesConnectable={false} nodesFocusable={false} elementsSelectable={false} deleteKeyCode={null} selectionKeyCode={null} multiSelectionKeyCode={null} onPaneClick={() => show([])}>
        <ViewportPortal><Land /></ViewportPortal>
      </ReactFlow>
      <div className="x-geo-find"><Finder label="Find a place" items={at.map(p => ({ value: p.key, label: p.name, note: p.word }))} value={one?.key ?? ''} onClear={() => show([])} empty="No place by that name here."
        onChange={k => { const p = at.find(o => o.key === k)!; show([k]); void flow.setCenter(p.spot.x, p.spot.y, { zoom: 12, duration: 500 }); }} /></div>
      <Toolbar.Root className="zoom x-geo-zoom" orientation="vertical" aria-label="Zoom">
        <Toolbar.Button aria-label="Zoom in" onClick={() => void flow.zoomIn()}><Icon name="plus" /></Toolbar.Button><Toolbar.Button aria-label="Zoom out" onClick={() => void flow.zoomOut()}><Icon name="minus" /></Toolbar.Button>
        <Toolbar.Button aria-label="Show all places" onClick={() => void flow.fitBounds(fit, { padding: .02, duration: 300 })}><Ico n="changed" /></Toolbar.Button><Toolbar.Button aria-label={full ? 'Leave full screen' : 'Full screen'} onClick={() => fill(!full)}><Ico n={full ? 'vsmall' : 'vfull'} /></Toolbar.Button>
      </Toolbar.Root>
      {chosen.length > 0 && (
        <section className="x-geo-card" aria-label={one ? one.name : 'Places here'}>
          <div className="x-whole-h"><Ico n="place" /><h2>{one ? one.name : `${chosen.length} places here`}</h2><Press aria-label="Close" onClick={() => show([])}><Ico n="contradicts" /></Press>{one && <><p>{one.word}, {links(one.n)}</p>{one.about && <p>{one.about}</p>}</>}</div>
          {one ? <div className="x-geo-at"><a className="x-src" href={`https://www.openstreetmap.org/?mlat=${one.lat}&mlon=${one.lon}#map=${one.exact ? 14 : 9}/${one.lat}/${one.lon}`} target="_blank" rel="noopener noreferrer">{degrees(one.lat, one.lon, one.exact)}<Ico n="out" /></a><span>{one.exact ? 'Exact spot' : 'Approximate spot'}</span></div>
            : <ul className="x-lines">{chosen.slice(0, all ? undefined : FEW).map(p => <li key={p.key} className="x-line"><Ico n="place" /><Link className="x-n" href={p.href} prefetch={false}>{p.name}</Link></li>)}{!all && chosen.length > FEW && <li className="x-line"><Press className="x-more" onClick={() => setAll(true)}>{chosen.length - FEW} more</Press></li>}</ul>}
          {one && <Link className="x-go" href={one.href}>Explore<Ico n="right" /></Link>}
        </section>
      )}
      <div className="x-geo-key"><span><b className="x-spot"><i /></b>Exact</span>{near && <span><b className="x-spot near"><i /></b>Approximate</span>}{missing > 0 && <span>{missing} not on the map yet</span>}</div>
    </div>
  );
}

export const PlaceMap = ({ places, missing }: { places: Site[]; missing: number }) => (places.length ? <ReactFlowProvider><Canvas places={places} missing={missing} /></ReactFlowProvider> : null);

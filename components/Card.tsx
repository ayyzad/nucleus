'use client';
/** One panel for a clicked name. The network page docks it beside the graph; every other chart, and the map, slides it in from the right. */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Drawer } from '@base-ui/react/drawer';
import type { Card, FullCard } from '@/lib/card';
import { human } from '@/lib/format';
import { KIND_LABEL } from '@/lib/kinds';
import { full } from '@/lib/site';
import { Button, Press, Tip } from './controls';
import { useInd } from './ctx';
import { Star } from './store';
import { Ent, Icon, KindMark } from './ui';

const capital = (x: string) => x.replace(/^./, c => c.toUpperCase());

export function CardView({ card, onPick, onClose, children }: { card: Card; onPick: (id: string) => void; onClose?: () => void; /** More buttons beside "Open profile". */ children?: ReactNode }) {
  const { base } = useInd();
  return (
    <>
      <div className="line top">
        <div className="card-who"><h2>{card.name}</h2><p className="muted">{[KIND_LABEL[card.kind], card.cc, card.op !== 'unknown' && card.op !== 'not_applicable' ? human(card.op).toLowerCase() : null].filter(Boolean).join(', ')}{card.ticker && <span className="tick"> {card.ticker}</span>}</p></div>
        <Star id={card.id} name={card.name} />
        {onClose && <Press className="star" aria-label="Close" onClick={onClose}><Icon name="close" /></Press>}
      </div>
      {card.desc && <p className="muted">{card.desc}</p>}
      <div className="line wrap"><Link className="btn primary" href={`${base}/entities/${card.id}`}>Open profile</Link>{children}</div>
      {card.groups.map(g => (
        <div className="grp" key={g.id}><h4>{g.title}</h4>
          {g.links.map(l => <Tip as={Press} className="pick" key={l.key} text={l.tip} onClick={() => onPick(l.id)}><KindMark kind={l.kind} /><span className="nm">{l.name}</span><span className="faint xs">{l.what}</span></Tip>)}
        </div>
      ))}
      {!card.groups.length && <p className="muted">No links on file yet.</p>}
    </>
  );
}

interface Side { /** Whose panel is open. */ at: string | null; open: (id: string | null) => void }
const Ctx = createContext<Side>({ at: null, open: () => {} });
/** Opens the panel for someone; null closes it. */
export const useCard = () => useContext(Ctx);

const seen = new Map<string, Promise<FullCard>>();
function fetchCard(url: string) {
  const had = seen.get(url);
  if (had) return had;
  const got = fetch(full(url)).then(r => (r.ok ? r.json() as Promise<FullCard> : Promise.reject(new Error(String(r.status)))));
  seen.set(url, got);
  got.catch(() => seen.delete(url));
  return got;
}

/** Everything on file about one company, for its open row in a table. `skip` holds the links the row already shows, and `said` a date it does. */
export function CardMore({ id, skip, said, children }: { id: string; skip: Set<string>; said?: string; /** What the table itself has to say, shown at once. */ children?: ReactNode }) {
  const { base } = useInd(), profile = `${base}/entities/${id}`;
  const [card, setCard] = useState<FullCard | null>(null), [failed, setFailed] = useState(false), [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    setFailed(false);
    fetchCard(`${base}/card/${encodeURIComponent(id)}`).then(c => { if (live) setCard(c); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [id, base, tries]);
  const groups = (card?.groups ?? []).map(g => ({ ...g, links: g.links.filter(l => !skip.has(l.key)) })).filter(g => g.links.length), dates = (card?.dates ?? []).filter(d => d.label !== said);
  return (
    <div className="ties-in">
      {card?.desc && <p className="ties-d">{card.desc}</p>}
      <div className="ties">
        {children}
        {groups.map(g => <div key={g.id}><h3>{g.title} ({g.links.length})</h3><ul>{g.links.slice(0, 4).map(l => <li key={l.key}><Ent id={l.id} name={l.full} kind={l.kind} ticker={null} focus={false} /><p>{l.note ? `${l.ahead ? 'Planned. ' : ''}${capital(l.note)}` : capital(l.what)}</p></li>)}</ul>{g.links.length > 4 && <Link className="link small" prefetch={false} href={profile}>and {g.links.length - 4} more</Link>}</div>)}
        {!!card?.figures.length && <div><h3>Figures ({card.figures.length + card.moreFigures})</h3><ul>{card.figures.map(f => <li key={f.id}><span className="num">{f.value}</span><p>{[f.name, f.when].filter(Boolean).join(', ')}</p></li>)}</ul>{card.moreFigures > 0 && <Link className="link small" prefetch={false} href={profile}>and {card.moreFigures} more</Link>}</div>}
        {([['Coming up', dates.filter(d => d.ahead)], ['Latest dates', dates.filter(d => !d.ahead)]] as const).map(([t, list]) => list.length > 0 && <div key={t}><h3>{t}</h3><ul>{list.map(d => <li key={d.id}><span className="num">{d.when}</span><p>{d.label}</p></li>)}</ul></div>)}
        {!!card?.news.length && <div><h3>Latest news</h3><ul>{card.news.map(x => <li key={x.key}><Link className="link" prefetch={false} href={`${base}/news/${x.key}`}>{x.title}</Link><p className="num">{x.when}</p></li>)}</ul></div>}
      </div>
      {!card && <p className="muted" role="status">{failed ? 'The rest could not load. Check your connection.' : 'Loading the rest…'}</p>}
      <div className="line">{failed && <Button onClick={() => setTries(n => n + 1)}>Try again</Button>}<Link className="btn" prefetch={false} href={profile}>Open profile</Link></div>
    </div>
  );
}

export function CardDrawer({ children }: { children: ReactNode }) {
  const { base } = useInd(), path = usePathname();
  // everyone looked at since it was opened, so there is a way back
  const [trail, setTrail] = useState<string[]>([]), at = trail.at(-1) ?? null;
  const [card, setCard] = useState<Card | null>(null), [failed, setFailed] = useState(false), [tries, setTries] = useState(0);
  const open = useCallback((id: string | null) => setTrail(id ? [id] : []), []);
  useEffect(() => { setTrail([]); }, [path]);
  useEffect(() => {
    if (!at) return;
    let live = true;
    setFailed(false);
    fetchCard(`${base}/card/${encodeURIComponent(at)}`).then(c => { if (live) setCard(c); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [at, base, tries]);
  const side = useMemo(() => ({ at, open }), [at, open]), shown = card && (!at || card.id === at) ? card : null;
  return (
    <Ctx value={side}>
      {children}
      {/* the page stays in use beside it, so another name can be clicked without closing it first */}
      <Drawer.Root open={!!at} onOpenChange={on => { if (!on) setTrail([]); }} modal={false} disablePointerDismissal swipeDirection="right">
        <Drawer.Portal><Drawer.Viewport className="card-at"><Drawer.Popup className="net-panel card-in" aria-label={shown?.name ?? 'Details'}>
          <Drawer.Content className="card-body" key={at ?? card?.id}>
            {trail.length > 1 && <Button kind="ghost" className="card-back" onClick={() => setTrail(t => t.slice(0, -1))}><Icon name="back" />Back</Button>}
            {shown ? <CardView card={shown} onPick={id => setTrail(t => [...t, id])} onClose={() => setTrail([])} />
              : <div className="line top"><p className="card-who muted" role="status">{failed ? 'This could not load. Check your connection.' : 'Loading…'}</p>{failed && <Button onClick={() => setTries(n => n + 1)}>Try again</Button>}<Press className="star" aria-label="Close" onClick={() => setTrail([])}><Icon name="close" /></Press></div>}
          </Drawer.Content>
        </Drawer.Popup></Drawer.Viewport></Drawer.Portal>
      </Drawer.Root>
    </Ctx>
  );
}

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { desk } from '@/lib/desk/page';
import { explore, type Item, type Kind } from './model';
import { scope, type Scope } from './scope';

type Query = Promise<Record<string, string | string[] | undefined>>;
export interface One { params: Promise<{ id: string }>; searchParams: Query }
export interface Lists { searchParams: Query }
/** Every new page of the research starts here: the items, and what the address says about theme and view. */
export async function open(path: string, q: Query, theme?: string): Promise<{ s: Scope; q: Awaited<Query> }> { const m = await desk(path), query = await q; return { s: scope(explore(m), query, theme), q: query }; }
/** One item by its id. The kinds that share an address are tried in turn. */
export async function openOne({ params, searchParams }: One, at: string, ...kinds: Kind[]): Promise<{ s: Scope; i: Item }> {
  const { id } = await params, { s } = await open(`/${at}/${id}`, searchParams), i = kinds.map(k => s.x.item.get(`${k}:${decodeURIComponent(id)}`)).find(Boolean);
  if (!i) notFound();
  return { s, i };
}
export const titled = (at: string, ...kinds: Kind[]) => async (p: One): Promise<Metadata> => ({ title: (await openOne(p, at, ...kinds)).i.name });

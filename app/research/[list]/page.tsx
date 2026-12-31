import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { List } from '@/components/explore/Lists';
import { LISTS } from '@/lib/explore/model';
import { open, type Lists } from '@/lib/explore/page';

/** Every kind of item has its list at an address of its own, such as /research/companies. */
type Props = Lists & { params: Promise<{ list: string }> };
const of = async (params: Props['params']) => { const { list } = await params; return LISTS.find(l => l.path === list) ?? notFound(); };
export async function generateMetadata({ params }: Props): Promise<Metadata> { return { title: (await of(params)).label }; }
export default async function ListPage({ params, searchParams }: Props) { const l = await of(params), { s, q } = await open(`/${l.path}`, searchParams); return <List s={s} kind={l.kind} q={q} />; }

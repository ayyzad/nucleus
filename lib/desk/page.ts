import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { cache } from 'react';
import { deskAt, index } from '@/lib/live';
import { DESK } from '@/lib/nav';
import { ownerOnly } from '@/lib/owner';
import { signedIn } from '@/lib/updates/api';
import { readNeedsPassword } from '@/lib/updates/auth';
import { stampOf } from '@/lib/updates/pg';
import { deskModel, forVisitors, type DeskModel } from './model';
import type { Kept } from './store';

/** Whether research is loaded, and at which version. */
export const heldDesk = async () => (await index()).desk;

/** What the owner sees, and what everyone else does. */
let kept: { stamp: string; own: Promise<DeskModel>; open: Promise<DeskModel> } | null = null;
function modelsAt(h: Kept) {
  const stamp = stampOf(h);
  if (kept?.stamp === stamp) return kept;
  const d = deskAt(h), now = { stamp, own: d.then(x => deskModel(x, h.sample)), open: d.then(x => deskModel(forVisitors(x), h.sample)) };
  kept = now;
  for (const p of [now.own, now.open]) p.catch(() => { if (kept === now) kept = null; });
  return now;
}
/** The research, if there is any and this reader may see it. */
export const readable = cache(async (): Promise<DeskModel | null> => {
  await connection(); // made for each reader, because the owner sees a little more
  const h = await heldDesk();
  if (!h) return null;
  if (h.sample || await signedIn()) return modelsAt(h).own;
  return readNeedsPassword() ? null : modelsAt(h).open;
});
/** The research as every visitor sees it, for pages that are kept between visits and so can't look at who is reading. */
export const openDesk = cache(async (): Promise<DeskModel | null> => {
  const h = await heldDesk();
  return !h || (readNeedsPassword() && !h.sample) ? null : h.sample ? modelsAt(h).own : modelsAt(h).open;
});
/** Every research page starts here. Nothing loaded yet leads to the page that says how. */
export async function desk(path = ''): Promise<DeskModel> {
  const m = await readable();
  if (m) return m;
  await ownerOnly(DESK + path);
  redirect(`${DESK}/admin`);
}

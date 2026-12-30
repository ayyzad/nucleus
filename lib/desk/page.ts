import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { cache } from 'react';
import { DESK } from '@/lib/nav';
import { ownerOnly } from '@/lib/owner';
import { signedIn } from '@/lib/updates/api';
import { deskModel, type DeskModel } from './model';
import { getDesk, type Kept } from './store';

/** Whether research is loaded, and at which version. Asked once per page. */
export const heldDesk = cache(() => getDesk().held());

let kept: { version: string; model: Promise<DeskModel> } | null = null;
function modelAt(h: Kept): Promise<DeskModel> {
  if (kept?.version === h.version) return kept.model;
  const model = getDesk().read().then(d => deskModel(d, h.sample));
  kept = { version: h.version, model };
  model.catch(() => { if (kept?.model === model) kept = null; });
  return model;
}
/** The research if this reader may see it: the sample is open, your own needs the password whatever PUBLIC_SITE says. */
export const readable = cache(async (): Promise<DeskModel | null> => {
  await connection(); // a page of someone's own research is never made ahead of a visit, nor kept
  const h = await heldDesk();
  return h && (h.sample || await signedIn()) ? modelAt(h) : null;
});
/** Every research page starts here. Nothing loaded yet leads to the page that says how. */
export async function desk(path = ''): Promise<DeskModel> {
  const m = await readable();
  if (m) return m;
  await ownerOnly(DESK + path);
  redirect(`${DESK}/admin`);
}

import type { Model } from './model';

/** Props for the <Ent> link. */
export const ent = (m: Model, id: string, short = false) => {
  const n = m.nodeById.get(id)!;
  return { id, name: short ? n.short : n.name, kind: n.kind, ticker: n.ticker, focus: n.focus };
};

import type { Model } from './model';

/** Props for the <Ent> link. */
/** `short` is the everyday name. A name that was only cut for a chart is given whole: the page cuts it to fit, and an open row shows it. */
export const ent = (m: Model, id: string, short = false) => {
  const n = m.nodeById.get(id)!;
  return { id, name: short && !n.short.endsWith('…') ? n.short : n.name, kind: n.kind, ticker: n.ticker, focus: n.focus };
};

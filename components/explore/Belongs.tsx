'use client';
/** A page about one thing tells the frame which theme that thing belongs to, so the right one is lit at the top and not "All". */
import { createContext, useContext, useLayoutEffect } from 'react';

export const Tell = createContext<(theme?: string) => void>(() => {});
export function Belongs({ to }: { to?: string }) {
  const tell = useContext(Tell);
  useLayoutEffect(() => { tell(to); return () => tell(undefined); }, [tell, to]);
  return null;
}

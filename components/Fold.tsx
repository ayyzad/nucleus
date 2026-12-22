'use client';
import { useState, type ReactNode } from 'react';

/** A long table that starts short. Each section keeps its first dozen rows in view (see .fold in globals.css). */
export function Fold({ total, children }: { total: number; children: ReactNode }) {
  const [open, set] = useState(false);
  return <div className={open ? undefined : 'fold'}>{children}{!open && <button className="btn fold-b" onClick={() => set(true)}>Show all {total}</button>}</div>;
}

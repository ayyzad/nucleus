'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from './controls';
import { call } from './Gate';

/** For after a change from the command line, which the site does not hear about. */
export function Latest() {
  const router = useRouter(), [said, setSaid] = useState('Show the latest data');
  return <Button kind="ghost" disabled={said.endsWith('…')} onClick={async () => { setSaid('Looking…'); try { await call('/api/refresh', {}); router.refresh(); setSaid('Up to date'); } catch (e) { setSaid((e as Error).message); } }}>{said}</Button>;
}

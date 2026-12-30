'use client';
import { Button, Password } from './controls';
import { full } from '@/lib/site';
import { call } from './Gate';

export const SignIn = ({ next }: { next: string }) => <Password label="Site password" send={async password => { await call('/api/login', { password }); window.location.assign(full(next)); }} />;

export const SignOut = () => <Button kind="ghost" onClick={async () => { await call('/api/logout', {}).catch(() => {}); window.location.assign(full('/')); }}>Sign out</Button>;

'use client';
import { Button, Password } from './controls';
import { call } from './Gate';

export const SignIn = ({ next }: { next: string }) => <Password label="Site password" send={async password => { await call('/api/login', { password }); window.location.assign(next); }} />;

export const SignOut = () => <Button kind="ghost" onClick={async () => { await call('/api/logout', {}).catch(() => {}); window.location.assign('/'); }}>Sign out</Button>;

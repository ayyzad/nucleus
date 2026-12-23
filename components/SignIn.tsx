'use client';
import { Password } from './controls';
import { call } from './Gate';

export const SignIn = ({ next }: { next: string }) => <Password label="Site password" send={async password => { await call('/api/login', { password }); window.location.assign(next); }} />;

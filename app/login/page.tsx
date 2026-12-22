import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SignIn } from '@/components/SignIn';
import { passwordProblem } from '@/lib/updates/api';
import { COOKIE, localPath, tokenOk } from '@/lib/updates/auth';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false } };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = localPath((await searchParams).next), problem = passwordProblem();
  if (tokenOk((await cookies()).get(COOKIE)?.value)) redirect(next);
  return (
    <main className="page narrow">
      <h1>Sign in</h1>
      {problem
        ? <><p className="muted">This site holds private data and has no password yet, so it stays closed. {problem} Then deploy again.</p><p className="muted small">To let everyone read it, set PUBLIC_SITE to 1 instead.</p></>
        : <SignIn next={next} />}
    </main>
  );
}

import { scheduled } from '@/lib/research/cron';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** Runs after the gap check and searches for what it found missing. */
export const GET = scheduled('lookup');

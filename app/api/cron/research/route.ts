import { scheduled } from '@/lib/research/cron';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export const GET = scheduled('research');

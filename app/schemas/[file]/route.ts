import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { industries } from '@/industries';

export const dynamic = 'force-static';
export const dynamicParams = false;
/** The formats, never the data. */
const files = () => [...new Set([...industries.flatMap(i => Object.values(i.files)), 'dataset.schema.json', 'desk.schema.json', 'schema.sql'])];
export const generateStaticParams = () => files().map(file => ({ file }));

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params, sql = file === 'schema.sql';
  if (!files().includes(file)) return new Response('Not found', { status: 404 });
  return new Response(await readFile(join(/*turbopackIgnore: true*/ process.cwd(), sql ? 'db' : 'schemas', file), 'utf8'), { headers: { 'content-type': `${sql ? 'text/plain' : 'application/json'}; charset=utf-8` } });
}

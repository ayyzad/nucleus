/**
 * Changes to the database, one file each in db/migrations, run once and in the order of their names. db/schema.sql came
 * before them and still makes the older tables. A file that has run is never edited: the next change is a new file.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sql } from './pg';

export interface Migration { name: string; text: string }
const print = (text: string) => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');
export async function migrations(dir = join(process.cwd(), 'db', 'migrations')): Promise<Migration[]> {
  const names = (await readdir(dir)).filter(f => f.endsWith('.sql')).sort();
  return Promise.all(names.map(async name => ({ name, text: await readFile(join(dir, name), 'utf8') })));
}
/** Runs what has not run yet, all of it or nothing, and says what that was. Two at once wait for each other. */
export function migrate(url: string, all: Migration[]): Promise<string[]> {
  return sql(url).tx(async q => {
    await q('select pg_advisory_xact_lock(7272)');
    await q('create table if not exists migrations (name text primary key, print text not null, at timestamptz not null default now())');
    const ran = new Map((await q<{ name: string; print: string }>('select name, print from migrations')).map(r => [r.name, r.print])), did: string[] = [];
    for (const m of all) {
      const was = ran.get(m.name);
      if (was === print(m.text)) continue;
      if (was) throw new Error(`${m.name} has already run and was edited since. Put it back and write a new file.`);
      await q(m.text); await q('insert into migrations (name, print) values ($1, $2)', [m.name, print(m.text)]); did.push(m.name);
    }
    return did;
  });
}

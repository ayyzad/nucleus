/**
 * A login of its own for a program that brings research. It reads and writes the table desk, and the rows of the
 * tables in the schema `research` (db/migrations), where every item has a row. It reaches nothing else in the database.
 */
import { randomBytes } from 'node:crypto';
import { sql } from '@/lib/updates/pg';

export const LOGIN = 'research_writer', TABLES = 'research';
/**
 * Makes the login, or gives it a new password so that the old one stops working. Returns its connection string.
 * It has to be made this way: a login from a host's own page may be allowed everything.
 */
export async function researchLogin(url: string, login = LOGIN, tables = TABLES): Promise<string> {
  const db = sql(url), at = new URL(url), password = randomBytes(33).toString('base64url');
  await db.setup();
  await db.tx(async q => {
    const there = (await q('select 1 from pg_roles where rolname = $1', [login])).length > 0;
    // neither statement takes parameters, and the password holds only letters, digits, - and _
    await q(`${there ? 'alter' : 'create'} role ${login} with login password '${password}'`);
    await q(`grant usage on schema ${(await q<{ s: string }>('select quote_ident(current_schema()) as s'))[0].s} to ${login}`);
    await q(`grant select, insert, delete on desk to ${login}`);
    if ((await q('select 1 from pg_namespace where nspname = $1', [tables])).length) {
      await q(`grant usage on schema ${tables} to ${login}`); await q(`grant select, insert, update, delete on all tables in schema ${tables} to ${login}`);
      await q(`alter default privileges in schema ${tables} grant select, insert, update, delete on tables to ${login}`);
    }
    // what an extension brings along is open to every login and holds none of the data
    const more = await q<{ name: string }>(`select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname not in ('pg_catalog', 'information_schema') and n.nspname not like 'pg\\_%' and c.relkind in ('r', 'p', 'v', 'm', 'f') and c.relname <> 'desk' and n.nspname <> '${tables}' and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e') and has_table_privilege('${login}', c.oid, 'select, insert, update, delete, truncate')`);
    if (more.length) throw new Error(`${login} could also reach ${more.map(m => m.name).join(', ')}. Nothing was changed.`);
  });
  at.username = login; at.password = password;
  return at.href;
}
/** Where Neon takes SQL over plain web requests, for programs that can make no other kind. */
export const webAddress = (url: string) => new URL(url).hostname.replace(/^[^.]+/, 'api');

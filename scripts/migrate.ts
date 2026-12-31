/**
 * npm run migrate: brings the tables of the database up to date with db/migrations.
 * It also runs before every build with --deploy. Then it only does something where the live site is built, and a database
 * that cannot be reached does not stop the build, because the next one tries again. A migration that fails does stop it.
 */
import './env';
import { dbDown } from '@/lib/updates/api-errors';
import { migrate, migrations } from '@/lib/updates/migrate';
import { closePools } from '@/lib/updates/pg';

const url = process.env.DATABASE_URL, deploy = process.argv.includes('--deploy');
if (deploy && (!url || process.env.VERCEL_ENV !== 'production')) process.exit(0);
if (!url) { console.error('DATABASE_URL is not set. Put it in .env.local: the connection string from your database’s page.'); process.exit(2); }
try {
  const did = await migrate(url, await migrations());
  console.log(did.length ? `Database changed: ${did.join(', ')}` : 'The database is up to date.');
} catch (e) {
  if (!deploy || !dbDown(e)) throw e;
  console.warn(`The database could not be reached, so its tables were not checked: ${(e as Error).message}`);
} finally { await closePools(); }

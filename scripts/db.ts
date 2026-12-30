/**
 * The database from the command line. Needs DATABASE_URL in .env.local.
 *
 * npm run db -- status                       what is in it
 * npm run db -- load data/nuclear.json       put a file in: the first load, or later only what differs
 * npm run db -- export nuclear [file]        everything about one industry as one file
 * npm run db -- history nuclear              the saves that can be taken back
 * npm run db -- undo nuclear [version]       take back the last save, or every save after that version
 * npm run db -- setup                        create the tables (load does this too)
 * npm run db -- load-research file.json      put in the research that is not about one industry, or some of its parts
 * npm run db -- undo-research                take back the last of those
 * npm run db -- research-login               a login for a program that brings research, which can do nothing else
 */
import './env';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { getIndustry, industries } from '@/industries';
import { parseDesk } from '@/lib/desk/check';
import { LOGIN, researchLogin, webAddress } from '@/lib/desk/login';
import { deskTable } from '@/lib/desk/store';
import { ChangesetError } from '@/lib/updates/apply';
import { parseDataset, problemsIn } from '@/lib/updates/gate';
import { closePools, pgStore } from '@/lib/updates/pg';
import { asFile } from '@/lib/updates/store';

const args = process.argv.slice(2).filter(a => !a.startsWith('--')), force = process.argv.includes('--force'), [cmd, what, extra] = args;
const stop = (msg: string): never => { console.error(msg); process.exit(2); };
if (!process.env.DATABASE_URL) stop('DATABASE_URL is not set. Put it in .env.local: the connection string from your database’s page.');
const db = pgStore(process.env.DATABASE_URL!), desk = deskTable(process.env.DATABASE_URL!), size = (d: { kb: { meta: { counts: Record<string, number> } } }) => { const c = d.kb.meta.counts; return `${c.entities} entities, ${c.relationships} links, ${c.sources} sources`; };
const named = () => getIndustry(what ?? industries[0].slug) ?? stop(`No industry called ${what}.`);
const SEEN = 'The site shows it after the next daily job, or at once with “Show the latest data” on the admin page.';

try {
  switch (cmd) {
    case 'setup': await db.setup(); console.log('The tables are there.'); break;
    case 'status': {
      const list = await db.list();
      if (!list.length) console.log('Connected. No data yet.');
      for (const h of list) { const ind = getIndustry(h.industry); console.log(ind ? `${h.industry}: ${size(await db.read(ind))}, version ${h.version}` : `${h.industry}: version ${h.version}, but no config for it in /industries`); }
      const last = (await desk.past())[0];
      if (last) console.log(`research: version ${last.version}, loaded ${last.at.toISOString().slice(0, 16).replace('T', ' ')}`);
      break;
    }
    case 'load': {
      const { ind, data, version } = parseDataset(JSON.parse(readFileSync(what ?? stop('Which file? For example: npm run db -- load data/nuclear.json'), 'utf8')), getIndustry);
      const now = (await db.list()).find(h => h.industry === ind.slug)?.version;
      if (!now) { await db.create(ind, data); console.log(`Loaded ${ind.slug}: ${size(data)}. ${SEEN}`); break; }
      if (now !== version && !force) stop(`Nothing was changed. The database is at version ${now} and this file ${version ? `was exported from version ${version}` : 'does not say which version it came from'}, so loading it could undo newer changes.\nExport again and redo your edits, or add --force to use this file anyway.`);
      await db.write(ind, now, data, `Loaded from ${what}`);
      console.log(`Loaded ${ind.slug}: ${size(data)}. ${SEEN}`);
      break;
    }
    case 'export': {
      const ind = named(), { version, ...data } = await db.read(ind), file = extra ?? `data/${ind.slug}.json`;
      mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, asFile(ind.slug, data, version));
      console.log(`Wrote ${file}: ${size(data)}, version ${version}`);
      break;
    }
    case 'history': { const h = await db.history(named().slug); console.log(h.map(x => `${x.version.padStart(5)}  ${x.at.toISOString().slice(0, 16).replace('T', ' ')}  ${String(x.rows).padStart(4)} rows  ${x.reason}`).join('\n') || 'No saves yet.'); break; }
    case 'undo': {
      const ind = named(), last = (await db.history(ind.slug, 1))[0];
      if (!last) stop('There is nothing to undo.');
      const to = extra ?? String(BigInt(last.version) - 1n);
      if (!/^\d+$/.test(to)) stop('The version has to be a number from npm run db -- history.');
      const n = await db.restore(ind.slug, to), problems = problemsIn(ind, await db.read(ind));
      console.log(`Put back ${n} rows${extra ? ` to version ${to}` : `. Undone: ${last.reason}`}. ${SEEN}`);
      problems.forEach(p => console.log(`  check: ${p}`));
      break;
    }
    case 'load-research': {
      const parts = await desk.load(parseDesk(JSON.parse(readFileSync(what ?? stop('Which file? For example: npm run db -- load-research research.json'), 'utf8'))), `Loaded from ${what!.split(/[\\/]/).at(-1)}`);
      console.log(parts.length ? `Loaded. Changed: ${parts.join(', ')}. ${SEEN}` : 'Nothing in it was different.');
      break;
    }
    case 'undo-research': { const gone = await desk.undo(); console.log(gone ? `Taken back: ${gone.parts.join(', ')}. ${SEEN}` : 'There is nothing to take back.'); break; }
    case 'research-login': {
      const url = await researchLogin(process.env.DATABASE_URL!), copied = [['pbcopy'], ['clip'], ['wl-copy'], ['xclip', '-selection', 'clipboard']].some(([c, ...a]) => spawnSync(c, a, { input: url, stdio: ['pipe', 'ignore', 'ignore'] }).status === 0);
      // never printed unless asked for: what a terminal shows is easily passed on
      console.log(`The login ${LOGIN} is ready. It can read and write the research, and nothing else in the database.\n\n  Website        ${webAddress(url)}\n  Header name    Neon-Connection-String\n  Prefix         none, leave it empty\n  Value          ${process.argv.includes('--show') ? url : copied ? 'copied. Paste it. It holds a password, so keep it out of chats and mails.' : 'not shown, and this machine has nothing to copy it with. Run this again with -- research-login --show'}\n\nRun this again for a new password. The old one stops working then.`);
      break;
    }
    default: stop('Use one of: status, load, export, history, undo, setup, load-research, undo-research, research-login. For example: npm run db -- status');
  }
} catch (e) {
  if (!(e instanceof ChangesetError)) throw e;
  console.error(`Not loaded. ${e.problems.length} ${e.problems.length === 1 ? 'problem' : 'problems'}:\n${e.problems.slice(0, 40).map(p => `  ${p}`).join('\n')}`);
  process.exitCode = 1;
}
await closePools();

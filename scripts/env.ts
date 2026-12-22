/** Import first: reads .env.local the way `next dev` does, so the commands and the site use the same settings. */
for (const f of ['.env.local', '.env']) try { process.loadEnvFile(f); } catch { /* there is none */ }

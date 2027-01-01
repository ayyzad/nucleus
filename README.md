# Nucleus

Investment research on a graph. Map an industry as companies, investors, people, deals, plants and events, link them, and give every fact a source. Then follow the links to what sits at the core: who supplies whom, who funds whom, what everything depends on, and what is due next.

- **See it:** a page for every company, person, investor and step of the supply chain, and one graph that connects them all.
- **Ask it:** an analyst that knows your data, searches the web and proposes what to add.
- **Keep it current:** checks against public registers, and automatic research that finds news, checks it and adds what it can prove.
- **Weigh it:** a second area for research across industries: ideas with the evidence on both sides, and what the market expects. See [All research](#all-research).

Nuclear energy is the example that comes with it, with TRISO fuel as a theme that has a page of its own. The schemas, pages and research work the same for any industry: see [Add another industry](#add-another-industry).

Next.js 16 (App Router), React 19, React Flow 13, Base UI, Postgres.

**This repository holds the code, the schemas and three small data files, not a full dataset.** In the samples, every company, person, number and source is made up, so you can run it and see every page work. The example holds a few real facts from public records. Your own data stays in your own database.

## Run it

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000, which leads to `/investment-research`, where the site lives. You see the sample until you add data of your own.

The name on every page is `NAME` in `lib/site.ts`. The logo is `Logo` in `components/Shell.tsx`. The icons of the browser tab and the home screen are in `app/`: `icon.png`, `favicon.ico` and `apple-icon.png`.

To see it with real names, load the small example: about 30 links from the TRISO and HALEU supply chain, taken only from SEC filings and US Department of Energy pages. It is an excerpt and not investment advice.

```bash
mkdir -p data && cp -n examples/nuclear.json data/nuclear.json
```

| Command | What it does |
| --- | --- |
| `npm run build` | Checks the data, then builds. A broken link or missing source stops the build. |
| `npm run validate` | Checks the sample, the example and your data against the schemas, plus links, sources, counts and picks. |
| `npm test` | Tests what is derived from the data and the whole update path, on the sample. Set `TEST_DATABASE_URL` to test the database code too. |
| `npm run typecheck` | TypeScript. |
| `npm run db -- status` | What is in the database. Also `load`, `export`, `history` and `undo`, and `load-research`, `undo-research` and `research-login` for [All research](#all-research). |
| `npm run migrate` | Changes the tables of the database as `db/migrations` says. It runs by itself when the live site is built on Vercel. |
| `npm run check` | Runs the daily checks that are due. Two of them ask Claude: `steps`, whether companies are at the right step, and `gaps`, what is missing about them. Each costs under 10 cents for a full pass. `-- --force` runs all, `-- filings dates` runs some. |
| `npm run research` | Finds news, takes facts from it, checks them and adds them. `-- --dry` saves nothing, `-- --search` only shows what it finds. |
| `npm run places` | Looks up where new cities are, for the map, and redraws its outlines. Run it when Map lists someone whose city is on file |
| `npm run news -- file.json` | Adds headlines to the pages of those they are about. The automatic research adds its own. |
| `npm run coverage` | How complete the data is and who is missing. `-- file.json` adds outside lists, totals or what was searched for, `-- --todo` lists what is still to look for. |
| `npm run apply -- change.json` | Checks a change file and saves it. `--dry-run` only checks. |
| `npm run agent` | Creates or updates the Ask analyst in your Claude account. |
| `npm run new-industry` | Creates another industry. See below. |

## Pages

The site has two areas, with a switch between them at the top of the menu: one for each industry, below, and [All research](#all-research) for what is not about one industry.

| Page | Answers |
| --- | --- |
| Overview | Who is at each step and what joins them, one topic at a time; the latest news, each story with a graph of who it reaches; the reactor race; what is built against what is promised; which country leads |
| A theme of your choice, here TRISO | Who supplies whom, running against announced capacity, money, people, dates |
| Supply chain | Everyone at each step, confirmed or planned |
| Map | Who is in which city: offices, plants and projects. Anyone without a city on file is listed beside it |
| Topics | Themes, each with its own graph, companies, dates and sources |
| Topic web | Everyone tied to a topic: who supplies, funds, licenses, partners and competes |
| Network | The full React Flow graph: filter, focus on a name, find the route between two |
| Ways to invest | What you can buy directly, what you can reach through a listed company, and what has no way in on file |
| Investors & deals | Look up a company, fund, person or lender and see every company they are in, the rounds, who invests alongside them and the news. Then every round and backer, and who did the deal for each firm |
| Events | What is due, what happened, what has passed without a recorded outcome |
| Watchlist | Your stars, saved in your browser only |
| Updates | The log of every change to the data, with its sources |
| Admin, at `/admin` | Behind the password, and in the menu only once you are signed in. **Review:** what waits for your decision, what the research and the daily checks noticed, and what each run cost. **Ask:** questions to an analyst that knows this data and searches the web. You approve what it saves |
| All entities, Links, Metrics, Sources | The reference tables, with filters and CSV export |
| Coverage | What each company should have on file, what was searched for and not found, every supply line followed from the mine to the reactor and why it stops where it does, names on outside lists that are missing, and whether world totals add up |
| People, Open questions, Data model | Who works where and did which deal, what the sources do not settle, and the schemas |

`/` or `⌘K` searches both areas. Filters live in the URL, so any view can be bookmarked or sent.

Two rules the site keeps:

- **Confirmed** means the sources confirm the link. It does not mean commercial output. Planned, MOU and potential links are dashed.
- Nothing is scored, forecast or filled in. If the data has no ticker or date, the page says so.

And one about people: a person counts as acting for a firm when they work there and the firm is in the same deal. Otherwise it is shown as their own money.

### How search works

Press `/` on any page. Names and tickers are matched in your browser as you type. A moment later the site adds what fits by its words and by its meaning, so “minerals” also finds copper and magnets, and a typo or half a word still works. An exact name or ticker always comes first. In an industry, a topic that fits also lifts the companies in it, the best linked first.

When the typing stops, a small ranking model may put the best 40 matches in a better order (`lib/search/rank.ts`): Voyage Rerank 3 Lite, or Cohere Rerank 5 Fast when that one is at its limit, both through Vercel's AI Gateway. The list is already on the screen by then, and it stays as it is when no model answers within 1.5 seconds. On Vercel the site signs in by itself; elsewhere set `AI_GATEWAY_API_KEY`, or leave it out and search works without this step. The site asks each model at most 5 times a minute, the limit of Vercel's free credit, and keeps each answer until the data changes. What was typed and the matching items go to Vercel and the company behind the model.

Everything before that step costs nothing and asks no outside service: `lib/search/model` holds a small open model (potion-base-32M by Minish Lab, MIT, shortened to 8 MB), a list of words with the direction each one points in. `lib/search/find.ts` puts words and meaning together. Nothing has to be prepared when the data changes. To make the model files again, or from another model of the same kind, use `npm run search-model -- <folder>`.

## All research

Under `/research`: an explorer of how the research hangs together. Every idea, belief, company, topic, piece of news, date, person and place is an item with a page of its own, and every link between two items can be followed from both ends.

| Page | Answers |
| --- | --- |
| All research | What is linked most, the latest news and what it does to each topic, which topics are under pressure, and the next dates |
| A theme, such as Power | The same, for the items of one theme. A few broad themes stand in the header, and the themes inside the open one stand below it. The themes in the header keep their choice on every list |
| Briefs | The news of one day as a text of at most 500 words. Beside it, in one line each, what changed in things you follow and what is new, each leading to the fact it was written from. Words in the text lead to the page of what they name, and what the news may mean stands apart, marked as a reading |
| Themes, Ideas, Beliefs, Companies, Topics, News and facts, Signals, Dates, Government, Places, Forecasts | Every item of that kind in one table. A row shows its effect, what it mentions and where it leads. Click a row to open it, click **Explore** for the page of the item |
| From articles | Facts that a program reads out of news articles, each with its words and its source, 50 to a page, by theme, kind and day. Read from the view `research.shown_findings`, so a fact shows by itself once `show` is set. Each carries a label for how well it is sourced (`sourcing`: official, confirmed, one source, or an opinion or forecast), with the reason in `sourcing_why`. On the page of a belief, idea or forecast they stand in a panel of their own and never count toward a grade. Each month is kept packed, so a visit reads nothing from the database. Code: `lib/found/` |
| Page of a belief | Who and what agrees next to who and what conflicts, and the open question with what would settle it. Both appear only once the data has them, and so do the tabs **Mostly agreed** and **Contested** on the list. People, companies, forecasts and ideas show which side they are on |
| Page of a theme | First where it leads: what people buy that it touches, what happens to that, who sells it, and our idea. Then the companies, ideas and topics in it and its news. This block needs `leads_to` on the theme |
| The page of an item | Everything linked to it, in three ways: a grid of cards, a map with the item in the middle, and one long page to read |
| People | Who shares which belief, who said it first, who changed their mind, and everyone in one table |
| Whole map | Every item and every link on one canvas, for everything or for one theme |
| Library | Numbers, headlines, where your view differs from the market, the track record, methods, videos, principles and reports |
| How This All Works | What each kind of item is, what can be linked to what, and which parts are counted and which are judged |

**One look for one thing.** Each kind of item has its own icon. A link is one box: the words that say how the two are linked, and the item it leads to. Colors are read by somebody who looks for a place to invest: green points to the thing named, red points away from it, amber says tight or at risk (an opening or a problem), blue says that there is more of it. Violet and plum say supports or contradicts a belief. Color never stands alone: an icon and a word say the same. The links and their words are put together in `lib/explore/model.ts`, the pages in `components/explore/`.

**The file** is JSON with 21 parts, described in `schemas/desk.schema.json` and `lib/desk/types.ts`. `sample/desk/research.json` shows each one, all of it made up. A file may hold only some of the parts; the others stay as they are. Before anything is saved, the format is checked and every id has to lead somewhere.

**Load it** on the page `/research/admin`, or from your own machine with `DATABASE_URL` in `.env.local`:

```bash
npm run db -- load-research research.json
```

```bash
npm run db -- undo-research
```

The second line takes back the last load. The page can do that too. Without a database, keep the file at `data/desk/research.json`.

**Let a program bring it.** This makes a login that can read and write the research and nothing else in the database, and copies its connection string without showing it:

```bash
npm run db -- research-login
```

A login made on Neon's own page may do everything, so use this one. Run it again for a new password. A program that can only make web requests sends its SQL to `/sql` at the address the command names, with the connection string in the header `Neon-Connection-String`. Check the file first, the way `lib/desk/check.ts` does, because the database itself takes anything. The site shows what is new after the next daily job.

The login can also fill the tables in the schema `research`: one row per company, person, place, fact, link and so on, to look through on your database’s page. It can’t change the tables themselves. The site does not read them, only `desk`.

**Who can see it.** The same people who can see the rest: everyone with `PUBLIC_SITE=1`, otherwise whoever has the password. Once research is loaded, the home page opens here. So keep private things out of the file. Two things are taken care of: the format has no place for what is said in someone else’s video, so a file with a transcript is refused, and links to pages on claude.ai show only while you are signed in, because those pages open only for people they are shared with.

## What is public and what is not

| In this repository | In your database |
| --- | --- |
| Schemas, database tables, the code | Companies, people, deals, links, figures, dates |
| The steps, topics and wording of the nuclear pages | Every source and quote |
| The made-up sample, and the small real example | Saved answers and the log of changes |
| The topics the automatic research searches for | The pages it has read and what waits for you |
| | Your picks: which names are in the TRISO view, what the checks watch for, searches of your own, example questions |
| | All research: ideas, evidence, tests, forecasts, news and reports |

Git ignores the `data` folder, `.env` files and any data file or backup saved in the main folder. Keys and passwords belong in `.env.local` or in your host's settings.

```
schemas/
  research_knowledge_base.core.schema.json   base schema, the same for every industry
  nuclear_triso.overlay.schema.v3.5.json     nuclear layer: roles, tags, units, link types
  dataset.schema.json                        one industry as one file: data, log, inbox and picks
  desk.schema.json                           the research that is not about one industry, as one file
  _template.overlay.schema.json              starting point for a new layer
db/schema.sql                                the first Postgres tables
db/migrations/                               every change since, one file each, run once in order. Never edit one that has run: add the next
sample/nuclear.json                          the made-up data
sample/desk/research.json                    the same for All research
examples/nuclear.json                        the small real example, from public records
industries/nuclear/                          steps, topics, wording, link colours, the TRISO page
lib/                                         everything derived from the data
  updates/                                   checks, the Ask analyst, and the one path that writes data
  research/                                  finding pages, reading them, and the rules for what may be saved
  desk/                                      All research: its format, checks and storage
  explore/                                   All research: every item, its links, the menu and the maps
components/layout.tsx                        Page layout: Head, Section, Grid, Cell, Bar, Split, Stack
components/explore/                          the pages of All research: rows, cards, badges, maps
components/graph/                            React Flow layouts, nodes and explorer
data/                                        your own files, if you keep any. Git ignores this folder
```

Where the site reads from:

1. The database, if `DATABASE_URL` is set.
2. Otherwise the files in `data/`, one per industry, such as `data/nuclear.json`, and `data/desk/research.json`.
3. Otherwise the sample.

With a database, visitors never reach it. The host keeps a packed copy of each version, and the pages are made from that. A save, a daily job that found something, or the button "Show the latest data" on the admin pages makes them new. Whoever sends data straight to the database can also say so, with a request to `/investment-research/api/cron/new` signed with the key whose public half stands in `lib/site.ts`. So the site also stays up while the database sleeps or is out of reach.

They never mix. As soon as you have an industry of your own, the samples are gone. Research of your own replaces only the made-up research.

## Deploy on Vercel with Neon

1. **Import the repository** as a new project in Vercel. The first deployment shows the sample.
2. **Add the database.** In the project, open Storage, add Neon and connect it to the project. That sets `DATABASE_URL`.
3. **Add the settings.** In the project's settings, under Environment Variables:

   | Setting | For |
   | --- | --- |
   | `APP_PASSWORD` | Signing in. At least 12 characters |
   | `CRON_SECRET` | The daily checks. 16 or more random letters and digits |
   | `SEC_CONTACT` | The email address the SEC asks automated visitors for |
   | `ANTHROPIC_API_KEY` | The Ask page and the automatic research. From [platform.claude.com](https://platform.claude.com) |
   | `EXA_API_KEY` | The automatic research. From [dashboard.exa.ai](https://dashboard.exa.ai) |
   | `FIRECRAWL_API_KEY` | The same. From [firecrawl.dev](https://www.firecrawl.dev). One of the two is enough, both is better |
   | `OPENROUTER_API_KEY` | Optional. Lets Mistral 5 Flash read the pages. Without it a small Claude model does. From [openrouter.ai](https://openrouter.ai/settings/keys) |

4. **Deploy again**, so the settings take effect.
5. **Load your data and create the analyst** from your own machine, with the same settings in `.env.local`:

   ```bash
   npm run db -- load data/nuclear.json
   npm run agent
   ```

   The pages under `/admin` list any setting they still need.

**Who can see it.** With a database connected, the whole site asks for the password. Set `PUBLIC_SITE=1` to let everyone read it. The pages under `/admin` and everything that saves or spends money still ask for the password then. Ten wrong passwords from one address close sign-in to it for 15 minutes.

**Inside a free database plan.** Neon’s free plan gives each project a fixed amount of data out of the database and of computing time a month, and stops the database when one runs out. Visits use neither. The daily jobs run within about an hour and share one copy of the data: a research run of 20 pages took 1 GB out of a database of 4 MB when every step read it again, and now takes 0.05 MB. Deployments do not read the database either. What still adds up is loading, exporting and checking from your own machine, a few MB each time.

**As a part of another site.** The site lives under `/investment-research`, so another site on Next.js can show it at that path. Give that site these rewrites, with your own address in them:

```ts
rewrites: async () => [
  { source: '/investment-research', destination: 'https://your-site.vercel.app/investment-research' },
  { source: '/investment-research/:path+', destination: 'https://your-site.vercel.app/investment-research/:path+' },
],
```

To use another path, change it in `lib/site.ts` and in the job addresses in `vercel.json`.

**Previews.** In the Neon integration, turn on a database branch for each preview deployment. Otherwise a preview reads and writes your live data.

**Backups and undo.** `npm run db -- export nuclear backup.json` saves everything as one file. Every save can be taken back:

```bash
npm run db -- history nuclear
```

```bash
npm run db -- undo nuclear
```

These run on your own machine and need `DATABASE_URL` in `.env.local`. Copy it from Neon.

Any host that runs Next.js and any Postgres will do. Without Vercel, have a scheduler call `/investment-research/api/cron/filings` and the other addresses in `vercel.json` once a day, with the header `Authorization: Bearer` and your `CRON_SECRET`.

## Keep it current

Four things can change the data, and all of them go through the same steps in `lib/updates`: build a change, open each cited page and look for the quoted words, test the result against the schemas and references, then save it in one step with a log entry. A change that fails any step is not saved.

**1. Daily checks.** They compare the data with official registers, using fixed rules. The last two ask a small Claude model instead, and cost a few cents a day at most.

| Check | Looks at | Does |
| --- | --- | --- |
| SEC filings | sec.gov | Lists new 8-K, 10-Q, S-1, Form D and similar |
| Private share sales | sec.gov search | Lists Form D notices from vehicles named after a private company here, such as an SPV |
| Regulator notices | Federal Register | Lists NRC and DOE documents that name something here |
| Federal awards | USAspending | Lists new contracts and grants, once a week |
| Tickers and exchanges | SEC table | Flags new, moved and missing tickers. Fills in the exchange itself |
| Dates that have passed | the data | Lists targets with no outcome recorded |
| Source pages still there | every cited page, once a week | Lists the ones that are gone |
| Companies at the right step | the data | Lists companies that seem to be at the wrong step of the chain. A stronger model confirms each one |
| What is still missing | the data, right after the research | Names the most important thing not on file about each company. The lookup that follows searches for the first five, once each |

What they find appears on the Review page under `/admin` as leads to look at. Only the exchange of a ticker is written into the data without you. What they look for is in your data, under `picks.checks`. To follow a private company's Form D notices, add its SEC number (CIK) to `registrants` there. To watch for vehicles that resell its shares, add its name to `offerings`.

**2. Automatic research.** Once a day, or with `npm run research`, it looks for news and adds what it can prove.

| Step | Who does it | What happens |
| --- | --- | --- |
| Find | Exa, or Firecrawl | Searches for each topic in `industries/nuclear/config.ts` and for a seventh of the companies, so each company gets a turn every week. Two companies a day are also searched for old deals, with no date limit. New filings from the daily checks join in |
| Choose | Claude | Picks the pages worth reading, one per story, and passes over the rest |
| Read | The server, or Firecrawl | Opens the page directly. Firecrawl takes PDFs and sites that block programs |
| Take facts | Mistral 5 Flash through OpenRouter, twice | Compares the page with what is on file about the names in it, and proposes what is new, with the exact words for each fact. The second time it looks only for what it missed. If it cannot do a page, a small Claude model does, and then the stronger one |
| Check | Code | The words must be on the page and give each amount. Ids, units and dates must fit the data |
| Check again | A stronger Claude model | Judges each finished fact against the page, without knowing how it was arrived at |
| Add, wait or leave out | Code | Adds what passed. Big news from a single second-hand page waits for a second source. Leaves the rest out, with the reason on the Review page |

**Big news needs to be certain.** These are saved only when they come first-hand, from the own site of a company on file, a press release whose wire names it as the issuer, or a government, or when two sites that did not get it from each other say the same:

- who runs a company: chief executive, finance chief, chair or president
- a funding round and its lead investor
- a change of owner, a merger or a stake
- a signed supply deal
- a license granted, refused or withdrawn
- a plant that starts, closes or is cancelled
- a target date that moves

Until then the news is on the Review page under "Waiting for a second source". Other pages on the same story are read right away, and the lookup searches for more once a week. When a second source turns up, the fact is saved with both; after 30 days without one it is left out. Two pages count as one source when they are on the same site, share ten words in a row, or mention the same news agency. An amount only one of them gives is left off. At least one of the two has to be a site the data relied on before. The rules are in `lib/research/confirm.ts`.

Nothing waits for you. A fact is left out when:

- the stronger model rejects it, or its words or amounts are not on the page
- it differs from a figure, amount or finished date on file, or looks like a round, person or name on file
- it names a second holder of the same top job, and the page does not say the first one left
- it would overwrite something on file, and the data cites fewer than three pages of that site, not counting what the research saved by itself. A blank may be filled from any site
- it would remove something. Only you can do that

Facts from a site not used before are added with medium confidence at most. A target date that a later page moves replaces the old one, if the site is one of those. Every change is on the Updates page, and `npm run db -- undo` takes the last one back.

What was left out, and why, is in the page's row on the Review page. A page it has read is remembered and not read again.

- A day stops at about $2 of AI models: 60% for the news, 40% for looking things up. Change that with `RESEARCH_BUDGET_CENTS`. Exa and Firecrawl bill separately, and the two runs together make about 70 searches with 300 companies on file.
- Pages it did not get to are first in line next time, for two weeks. To catch up in one go, run it on your own machine with a higher limit, such as `npm run research -- --budget 1000`.
- `RESEARCH_SAVE=review` holds every fact for you instead. Headlines still appear by themselves, but only from sites the data already relies on, and without a summary.
- `npm run research -- --url https://…` reads one page you choose. `-- --about its_id` searches for one company, by its id in the data.
- Your own searches and sites to skip go in your data, under `picks.research`.

Twenty minutes after it starts, a second job looks things up, up to 13 a day and in this order:

1. second sources for news that waits for one
2. missing links in the supply chain. It follows every supply line both ways, from the first step to the end user, and where a line stops because no supplier or customer is on file, it searches for that one. Holes nobody has looked for come first, then those that break the most lines. A search that finds nobody is noted on the Coverage page and made again after four months
3. what the check "What is still missing" asked for

Its answers go through the same steps. To run both yourself: `npm run check -- gaps`, then `npm run research -- --gaps`.

**3. Ask.** Type a question under `/admin`. An analyst reads this data, searches the web and answers with links. If it finds facts the data lacks, it proposes them. You see each fact, its source and the quoted words, and choose what to save. A saved answer stays on the Ask page, behind the password. Only the changes to the data are public.

**4. A file you write.** `npm run apply -- change.json`, in the format described in `lib/updates/proposal.ts`. To edit the data or the picks directly, export the file, change it and load it again:

```bash
npm run db -- export nuclear
```

```bash
npm run db -- load data/nuclear.json
```

If a page cannot be read by a program, because of a login or a bot wall, its quote is marked as unread instead of being refused. Check those yourself before saving.

### About Ask

- It runs on [Claude Managed Agents](https://platform.claude.com/docs/en/managed-agents/overview), which is in beta. Anthropic hosts the analyst and its container, and keeps each conversation until you delete it. You pay for tokens, web searches and session time.
- A text copy of the data is uploaded to your Claude account for the analyst to read. It expires after a week.
- One question stops at $3. Change that with `ASK_BUDGET_CENTS`.
- It can read the web and that copy. It has no shell, no credentials and no way to save anything itself.
- A question pauses while no one has its page open and continues when you return to its address.
- To change how it works, edit `lib/updates/agent.ts`, deploy, and run `npm run agent` again.

## Add another industry

```bash
npm run new-industry -- --slug lithium --name "Lithium" --stages "Mining,Refining,Cathode,Cells"
```

This writes the industry's schema layer, a config and a starter data file, and registers it. An industry switcher appears once there is data for more than one. Then:

1. Add entities, links and sources to `data/lithium.json`. Add any new roles, tags, units or link types to its overlay schema.
2. Set which roles sit at which step, and the topics, in `industries/lithium/config.ts`.
3. With a database, load the file: `npm run db -- load data/lithium.json`.
4. Optional: give it a focus like TRISO by copying `industries/nuclear/triso.ts`.

## License

MIT for the code. See `LICENSE`.

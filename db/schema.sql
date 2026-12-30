-- The tables behind the site. Plain Postgres, safe to run again: `npm run db -- setup` does it, and so does the first load.
--
-- Each row keeps its full record in `data`, in the format of the files in /schemas. The other columns are derived
-- from it by the database, so they cannot disagree with it. They are there for your own queries, for example:
--   select name, ticker from entities where entity_type = 'company' and tags ? 'haleu' order by name;

create table if not exists datasets (
  industry   text primary key,
  version    bigint not null default 1,          -- goes up with every save, so two saves can never overwrite each other
  updated_at timestamptz not null default now(),
  head       json not null,                      -- as-of date, counts and vocabulary
  picks      json not null,                      -- hand choices: chart rows, placements, what the checks follow
  cursors    json not null                       -- how far each check has read
);

create table if not exists sources (
  industry text not null references datasets on delete cascade, id text not null, pos int not null, data json not null,
  title          text generated always as (data->>'title') stored,
  url            text generated always as (data->>'url') stored,
  publisher      text generated always as (data->>'publisher') stored,
  published_date text generated always as (data->>'published_date') stored,
  primary key (industry, id)
);

create table if not exists entities (
  industry text not null references datasets on delete cascade, id text not null, pos int not null, data json not null,
  name        text  generated always as (data->>'name') stored,
  entity_type text  generated always as (data->>'entity_type') stored,
  ticker      text  generated always as (data->'listing'->>'ticker') stored,
  roles       jsonb generated always as ((data->>'roles')::jsonb) stored,
  tags        jsonb generated always as ((data->>'tags')::jsonb) stored,
  source_ids  jsonb generated always as ((data->>'sources')::jsonb) stored,
  primary key (industry, id)
);

create table if not exists relationships (
  industry text not null references datasets on delete cascade, id text not null, pos int not null, data json not null,
  from_id    text  generated always as (data->>'from_id') stored,
  type       text  generated always as (data->>'type') stored,
  to_id      text  generated always as (data->>'to_id') stored,
  modality   text  generated always as (data->>'modality') stored,
  confidence text  generated always as (data->>'confidence') stored,
  source_ids jsonb generated always as ((data->>'sources')::jsonb) stored,
  primary key (industry, id),
  foreign key (industry, from_id) references entities deferrable initially deferred,
  foreign key (industry, to_id)   references entities deferrable initially deferred
);
create index if not exists relationships_from on relationships (industry, from_id);
create index if not exists relationships_to on relationships (industry, to_id);

create table if not exists open_gaps (
  industry text not null references datasets on delete cascade, id text not null, pos int not null, data json not null,
  topic    text generated always as (data->>'topic') stored,
  priority text generated always as (data->>'priority') stored,
  primary key (industry, id)
);
create table if not exists unverified_claims (
  industry text not null references datasets on delete cascade, id text not null, pos int not null, data json not null,
  claim text generated always as (data->>'claim') stored,
  primary key (industry, id)
);

-- The log: every change with the words it was based on, and every saved answer.
create table if not exists changes (
  industry text not null references datasets on delete cascade, id text not null, pos int not null, data json not null,
  at     text generated always as (data->>'at') stored,
  origin text generated always as (data->>'origin') stored,
  title  text generated always as (data->>'title') stored,
  primary key (industry, id)
);
create table if not exists analyses (
  industry text not null references datasets on delete cascade, id text not null, pos int not null, data json not null,
  at       text generated always as (data->>'at') stored,
  question text generated always as (data->>'question') stored,
  primary key (industry, id)
);

-- What the scheduled checks noticed, and how each one last went.
create table if not exists signals (
  industry text not null references datasets on delete cascade, id text not null, pos int not null, data json not null,
  check_id text generated always as (data->>'check') stored,
  entity   text generated always as (data->>'entity') stored,
  date     text generated always as (data->>'date') stored,
  title    text generated always as (data->>'title') stored,
  primary key (industry, id)
);
create table if not exists check_runs (
  industry text not null references datasets on delete cascade, id text not null, pos int not null, data json not null,
  at text generated always as (data->>'at') stored,
  ok text generated always as (data->>'ok') stored,
  primary key (industry, id)
);

-- The automatic research: every page it found and what came of it, and the changes that wait for a person.
create table if not exists pages (
  industry text not null references datasets on delete cascade, id text not null, pos int not null, data json not null,
  url   text generated always as (data->>'url') stored,
  title text generated always as (data->>'title') stored,
  state text generated always as (data->>'state') stored,
  at    text generated always as (data->>'at') stored,
  primary key (industry, id)
);
create table if not exists held_changes (
  industry text not null references datasets on delete cascade, id text not null, pos int not null, data json not null,
  at text generated always as (data->>'at') stored,
  primary key (industry, id)
);

-- Each row as it was before a save touched it; `before` is empty for a row that save added. This is what undo reads.
create table if not exists history (
  industry text not null references datasets on delete cascade,
  version bigint not null, tbl text not null, id text not null,
  at timestamptz not null default now(), reason text not null, pos int, before json,
  primary key (industry, version, tbl, id)
);

-- Things the site has to remember that are not about one industry, such as which Claude agent answers questions.
create table if not exists settings (key text primary key, value json not null);

-- Research that is not about one industry. Each load adds a row for every part that changed; the site reads the newest row of each part.
create table if not exists desk (
  part    text   not null,
  version bigint not null,                       -- one number for everything loaded together
  at      timestamptz not null default now(),
  note    text   not null,
  data    json   not null,
  primary key (part, version)
);

-- Research that is not about one industry, with one row per company, person, place, fact, link and so on.
-- A program fills these tables from the same file as the table desk. The site reads only desk, so they are for looking
-- things up and for queries of your own, for example:
--   select from_name, says, to_name, note from research.links_in_words where to_name = 'Copper';
-- Ids: a company, person, place, topic, agency, country, law or program has a plain id. Everything else has its kind in front, as in fact/n7.
create schema if not exists research;

create table research.themes (
  id text primary key, name text not null, about text, sort_order int not null, is_broad boolean not null,
  part_of text references research.themes deferrable initially deferred);
comment on table research.themes is 'The six broad themes and the ones inside them';

create table research.items (id text primary key, kind text not null, name text not null);
comment on table research.items is 'Everything that can be linked, of every kind, in one list. Its details are in the table of its kind';
create index items_kind on research.items (kind);

create table research.item_themes (
  item_id text not null references research.items deferrable initially deferred, theme_id text not null references research.themes deferrable initially deferred,
  how_close text not null check (how_close in ('main', 'in', 'also')), primary key (item_id, theme_id));
comment on table research.item_themes is 'Which themes an item belongs to. main: what it is about. in: belongs there too. also: only touches it';
create index item_themes_theme on research.item_themes (theme_id);

-- the things of the real world
create table research.companies (id text primary key references research.items deferrable initially deferred, name text not null, ticker text, about text, website text, main_theme text references research.themes deferrable initially deferred);
create table research.people (id text primary key references research.items deferrable initially deferred, name text not null, about text, role text, what_they_gain text, background text[], other_jobs jsonb, website text, main_theme text references research.themes deferrable initially deferred);
create table research.places (id text primary key references research.items deferrable initially deferred, name text not null, kind text, about text, latitude numeric, longitude numeric, website text, main_theme text references research.themes deferrable initially deferred);
create table research.agencies (id text primary key references research.items deferrable initially deferred, name text not null, about text, website text, main_theme text references research.themes deferrable initially deferred);
create table research.countries (id text primary key references research.items deferrable initially deferred, name text not null, about text, main_theme text references research.themes deferrable initially deferred);
create table research.laws (id text primary key references research.items deferrable initially deferred, name text not null, about text, website text, main_theme text references research.themes deferrable initially deferred);
create table research.government_programs (id text primary key references research.items deferrable initially deferred, name text not null, about text, website text, main_theme text references research.themes deferrable initially deferred);
create table research.topics (
  id text primary key references research.items deferrable initially deferred, name text not null, about text, website text, main_theme text references research.themes deferrable initially deferred,
  direction text, pressure_score numeric, headlines int, causes text[], fields text[], note text);
comment on table research.places is 'Plants, mines, data centers, sites and towns';
comment on table research.topics is 'What the world needs or does, such as copper or self-driving cars. direction: pressed (wanted more or supplied less), eased or mixed';

-- what we know, and where it was read
create table research.facts (
  id text primary key references research.items deferrable initially deferred, title text, statement text not null, kind text not null, happened_on date not null, date_precision text not null check (date_precision in ('day', 'month', 'year')),
  main_theme text references research.themes deferrable initially deferred, field text, cause text, worked_out_by_us boolean not null);
comment on table research.facts is 'Checked statements. kind: fact, event (something that happened) or market (what investors or analysts think)';
create index facts_day on research.facts (happened_on);

create table research.link_types (type text primary key, says text not null, says_back text not null, category text);
create table research.links (
  id text primary key, from_id text not null references research.items deferrable initially deferred, type text not null references research.link_types deferrable initially deferred, to_id text not null references research.items deferrable initially deferred,
  state text, confidence text, note text, label text, amount_usd numeric, starts text, ends text);
comment on table research.links is 'Every connection between two items: who supplies whom, who leads what, which fact speaks for which idea. links_in_words shows them with names';
create index links_from on research.links (from_id);
create index links_to on research.links (to_id);
create index links_type on research.links (type);

create table research.sources (id text primary key, url text not null unique, site text not null);
comment on table research.sources is 'Every page we read something on, once';
create table research.source_quotes (
  id text primary key, source_id text not null references research.sources deferrable initially deferred, item_id text references research.items deferrable initially deferred, link_id text references research.links deferrable initially deferred,
  quote text, position int not null, check ((item_id is null) <> (link_id is null)));
comment on table research.source_quotes is 'What an item or a link rests on: the page and its exact words';
create index source_quotes_item on research.source_quotes (item_id);
create index source_quotes_link on research.source_quotes (link_id);
create index source_quotes_source on research.source_quotes (source_id);

-- what we make of it
create table research.ideas (
  id text primary key references research.items deferrable initially deferred, title text not null, short_title text, verdict text not null, since date not null, claim text not null, main_theme text references research.themes deferrable initially deferred,
  company_id text references research.companies deferrable initially deferred, stock_name text, ticker text, price numeric, currency text, price_on date, worth text, leader text, leader_grade text, leader_why text,
  most_agree_already boolean not null, checks_not_passed text[], would_make_us_act text[], next_on date, next_what text, next_short text, next_is_guess boolean, next_url text, decide_by date, came_from_lead text references research.items deferrable initially deferred);
create table research.idea_breakers (idea_id text not null references research.ideas deferrable initially deferred, position int not null, what text not null, by text not null, primary key (idea_id, position));
comment on table research.idea_breakers is 'What would prove an idea wrong, and by when';
create table research.idea_updates (idea_id text not null references research.ideas deferrable initially deferred, position int not null, on_date date not null, effect text not null, why text not null, primary key (idea_id, position));
create table research.leads (
  id text primary key references research.items deferrable initially deferred, title text not null, short_title text, found_on date not null, claim text not null, main_theme text references research.themes deferrable initially deferred, topic_id text references research.topics deferrable initially deferred, why_new text, where_it_stands text, next_step text);
comment on table research.leads is 'Threads worth pulling that are not ideas yet';
create table research.principles (id text primary key references research.items deferrable initially deferred, statement text not null, how_we_use_it text);
create table research.beliefs (
  id text primary key references research.items deferrable initially deferred, statement text not null, short_title text, main_theme text references research.themes deferrable initially deferred, grade text, standing text, answer text, wrong_if text, note text, built_from text, only_people_share_it boolean not null, surprising_supporters text);
create table research.belief_tests (belief_id text not null references research.beliefs deferrable initially deferred, position int not null, asks text not null, bar text, result text not null, why text, fact_ids text[] not null, primary key (belief_id, position));
comment on table research.belief_tests is 'The questions a public number can answer about each belief, with the bar set before looking';
create table research.forecasts (
  id text primary key references research.items deferrable initially deferred, number int, statement text not null, short_title text, made_by text not null references research.items deferrable initially deferred, made_on date not null, due_by date not null, main_theme text references research.themes deferrable initially deferred,
  true_if text not null, false_if text not null, cannot_be_checked text[], looks text not null, why text not null, result text not null);
comment on table research.forecasts is 'Dated forecasts by other people, never our own view. looks: our reading so far';
create table research.quotes (
  id text primary key references research.items deferrable initially deferred, person_id text not null references research.items deferrable initially deferred, words text not null, said_on date not null, only_first_seen boolean not null, place text, main_theme text references research.themes deferrable initially deferred, speaker_gains text not null, outlets int, turned_out text);
comment on table research.quotes is 'Exact words of people. only_first_seen: the date is the day it was seen in the news';
create table research.open_questions (id text primary key references research.items deferrable initially deferred, question text not null);
comment on table research.open_questions is 'What we could not answer yet, in every theme';
create table research.idea_questions (idea_id text not null references research.ideas deferrable initially deferred, position int not null, question text not null, answer text not null, primary key (idea_id, position));
create table research.expected_events (id text primary key references research.items deferrable initially deferred, on_date date not null, date_precision text not null check (date_precision in ('day', 'month', 'year')), what text not null, short_title text, date_is_guess boolean not null, main_theme text references research.themes deferrable initially deferred);

-- stocks
create table research.analyst_estimates (
  company_id text not null, as_of date not null, price numeric, target_price numeric, price_to_earnings numeric, analysts int, sales_growth numeric, profit_growth numeric, profit_growth_low numeric, profit_growth_high numeric, moved numeric, growth_needed_low numeric, growth_needed_high numeric, primary key (company_id, as_of));
comment on table research.analyst_estimates is 'What analysts expect of a company and the growth its price assumes, as shares (0.25 is 25%). Older days stay, so this grows into a history';
create table research.price_views (id text primary key references research.items deferrable initially deferred, title text not null, on_date date not null, our_reading text not null, against_analysts text not null, against_price text not null, strength text not null, what_analysts_miss text, would_change_it text);
comment on table research.price_views is 'Our evidence beside what analysts say and what the price assumes: more, less, same or cannot_tell';
create table research.pick_groups (id text primary key, name text not null, means text not null, picks int, bets int, wins int, change numeric, similar_stocks numeric);
create table research.stock_picks (id text primary key, idea_id text references research.ideas deferrable initially deferred, group_id text not null references research.pick_groups deferrable initially deferred, name text not null, ticker text, said text not null, theme text not null, picked_on date not null, start_price numeric, latest_price numeric, currency text not null, change numeric, similar_stocks numeric, market_index numeric, state text not null);

-- tests, methods and longer work
create table research.studies (id text primary key references research.items deferrable initially deferred, title text not null, topic_group text not null, finished_on date not null, result text not null, question text not null, answer text not null, figures jsonb, body text, page text);
create table research.methods (id text primary key references research.items deferrable initially deferred, name text not null, topic text not null, use text not null, result text, rule text, checks text[], formulas text[] not null, test text, traps text, code text);
create table research.videos (id text primary key references research.items deferrable initially deferred, title text not null, posted_on date not null, url text not null, seconds int not null, topic text not null);
create table research.projects (id text primary key references research.items deferrable initially deferred, name text not null, title text not null, updated_on date not null, state text not null, body text, options jsonb, pages jsonb not null);
create table research.project_claims (project_id text not null references research.projects deferrable initially deferred, position int not null, claim text not null, result text not null, why text not null, study_id text references research.studies deferrable initially deferred, primary key (project_id, position));
create table research.project_forecasts (project_id text not null references research.projects deferrable initially deferred, position int not null, what text not null, due_by text not null, chance_pct numeric not null, primary key (project_id, position));
create table research.reports (id text primary key, title text not null, topic_group text not null, what text not null, url text not null);

-- numbers and news
create table research.charts (id text primary key, title text not null, topic_group text not null, note text, unit text not null, every text not null, last_point_incomplete boolean not null, sources jsonb not null);
create table research.chart_points (chart_id text not null references research.charts deferrable initially deferred, series text not null, on_date text not null, value numeric, primary key (chart_id, series, on_date));
create table research.number_tables (id text primary key, title text not null, topic_group text not null, note text, columns jsonb not null, sources jsonb not null);
create table research.number_table_rows (table_id text not null references research.number_tables deferrable initially deferred, position int not null, row_values jsonb not null, primary key (table_id, position));
create table research.news_days (day date primary key, stories_seen int not null, about_our_topics int not null);
create table research.news_headlines (id text primary key, day date not null, title text not null, url text not null, site text not null, sites int, from_paper boolean not null);
comment on table research.news_headlines is 'The headlines on the news page. Older ones stay';
create index news_headlines_day on research.news_headlines (day);

-- the few things that are not a list, and when all this was last filled
create table research.settings (key text primary key, value jsonb not null);

create view research.links_in_words as
  select f.name as from_name, coalesce(l.label, t.says) as says, o.name as to_name, f.kind as from_kind, o.kind as to_kind, l.type, l.state, l.confidence, l.note, l.amount_usd, l.id
  from research.links l join research.items f on f.id = l.from_id join research.items o on o.id = l.to_id join research.link_types t on t.type = l.type;

-- the login for that program, where there is one (npm run db -- research-login): it fills the tables and cannot change them
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'research_writer') then
    grant usage on schema research to research_writer;
    revoke create on schema research from research_writer;
    grant select, insert, update, delete on all tables in schema research to research_writer;
    alter default privileges in schema research grant select, insert, update, delete on tables to research_writer;
  end if;
end $$;

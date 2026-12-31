-- What the nightly reading of whole articles finds: one row per event, deal, plan, number, forecast, view, rule or claim.
-- The texts themselves stay outside the database. These tables have their own program, which only adds and updates.
-- The other research tables lose the rows that left the site's file, so nothing here may stop that: hence "on delete set null".
create table research.articles (
  id text primary key, url text not null unique, site text not null, title text not null, published_on date, fetched_on date not null,
  original_id text references research.articles deferrable initially deferred, kind text, themes text[] not null default '{}', weight numeric, steps jsonb not null default '{}', rules_version text,
  check (original_id <> id));
comment on table research.articles is 'Every article that was picked for reading, without its text';
comment on column research.articles.original_id is 'The first article, when this one repeats it. Copies are not a second source';
comment on column research.articles.steps is 'How far each step of the reading came, as {"read": "done"}';

create table research.findings (
  id text primary key, kind text not null check (kind in ('event', 'deal', 'plan', 'number', 'forecast', 'view', 'rule', 'claim')), sentence text not null,
  who text, who_id text references research.items on delete set null, whom text, whom_id text references research.items on delete set null,
  amount numeric, unit text, period text,
  happened_on date, happened_until date, date_precision text check (date_precision in ('day', 'month', 'year')), found_on date not null,
  status text not null check (status in ('done', 'agreed', 'planned', 'expected', 'opinion')),
  state text not null default 'new' check (state in ('new', 'confirmed', 'disputed', 'replaced', 'withdrawn')),
  replaced_by text references research.findings deferrable initially deferred, used_as text references research.items on delete set null,
  themes text[] not null default '{}', rules_version text not null,
  plain_claim text, side text check (side in ('same', 'opposite')), said_on date, check_on date, right_if text, wrong_if text,
  check ((state = 'replaced') = (replaced_by is not null)), check (replaced_by <> id), check (happened_until >= happened_on), check ((happened_on is null) = (date_precision is null)));
comment on table research.findings is 'What was read in articles, one row each, checked against the text';
comment on column research.findings.who is 'The name as the article writes it. who_id is the same one in items, when we have it';
comment on column research.findings.period is 'What the amount is for, such as a year or the third quarter of 2026';
comment on column research.findings.happened_on is 'The day it is about, or the first day of its month or year. Never the day we read it, which is found_on';
comment on column research.findings.used_as is 'The fact, forecast or quote this became. That one counts then, not both';
comment on column research.findings.side is 'For views: whether the speaker says the same as plain_claim or the opposite';
create index findings_who on research.findings (who_id);
create index findings_whom on research.findings (whom_id);
create index findings_used_as on research.findings (used_as);
create index findings_found on research.findings (found_on);

create table research.finding_sources (
  finding_id text not null references research.findings deferrable initially deferred, article_id text not null references research.articles deferrable initially deferred,
  quote text not null check (length(quote) between 1 and 400), is_first boolean not null default false, primary key (finding_id, article_id));
comment on table research.finding_sources is 'The articles a finding stands in, with the exact words';
create index finding_sources_article on research.finding_sources (article_id);

create table research.finding_changes (
  id bigint generated always as identity primary key, finding_id text not null references research.findings deferrable initially deferred, changed_on date not null,
  field text not null, old_value text, new_value text, article_id text references research.articles deferrable initially deferred);
comment on table research.finding_changes is 'What changed in a finding after it was first written down, and which article changed it';
create index finding_changes_finding on research.finding_changes (finding_id);

-- a belief that people or numbers disagree on
alter table research.beliefs
  add column stand text check (stand in ('agreed', 'contested')),
  add column open_question text,
  add column would_settle text,
  add column question_state text check (question_state in ('open', 'settled')),
  add column settled_on date,
  add column settled_by text references research.facts deferrable initially deferred;
comment on column research.beliefs.stand is 'agreed or contested, empty while too little is known to say';
comment on column research.beliefs.open_question is 'What the two sides of this belief disagree on';
comment on column research.beliefs.would_settle is 'What would answer the open question';
comment on column research.beliefs.settled_by is 'The fact that answered it';

create table research.outside_views (id text primary key references research.items deferrable initially deferred, says text not null, held_by text);
comment on table research.outside_views is 'Views of banks and others that agree or disagree with a belief and have no other place. The side is in links, the page in source_quotes';

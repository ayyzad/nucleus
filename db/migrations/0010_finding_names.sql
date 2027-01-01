-- What statistics need on top of a finding: when it was first in the news, which story it belongs to, who is in it and how big it is for a company.
-- All of it is worked out by the nightly reading and can be worked out again. The site does not show it yet.
alter table research.articles add column published_at timestamptz;
comment on column research.articles.published_at is 'The time the article came into our news feed, in UTC';
-- rows from before this change stay empty: it is not known on which day a later source was added
alter table research.finding_sources add column added_on date;
alter table research.finding_sources alter column added_on set default current_date;
comment on column research.finding_sources.added_on is 'The day this source was written down. Empty for those written before this column existed';

alter table research.findings
  add column first_seen_at timestamptz,
  add column amount_usd numeric,
  add column amount_is text check (amount_is in ('exact', 'up_to', 'at_least')),
  add column amount_shared boolean,
  add column money_kind text check (money_kind in ('order', 'shares', 'loan', 'grant', 'takeover', 'investment', 'spending', 'other')),
  add column announced text check (announced ~ '^20[0-9]{2}(-[0-9]{2}){0,2}$'),
  add column retold boolean,
  add column about_price boolean,
  add column expected text,
  add column previous text,
  add column story_id text,
  add column is_new boolean;
comment on column research.findings.first_seen_at is 'The time of the first article in our news feed, in UTC. Never the day we read it, which is found_on';
comment on column research.findings.amount_usd is 'amount in US dollars, at the exchange rate of the day before the news. Not always an amount of the company it names';
comment on column research.findings.amount_is is 'up_to: a ceiling, such as a contract worth up to this much. at_least: a floor. exact: everything else, rounded numbers too';
comment on column research.findings.amount_shared is 'Several companies share this amount, so it is not the size for any one of them';
comment on column research.findings.money_kind is 'What the money is for. order: a customer buys. shares: new shares are sold. grant: awards and tax credits too. spending: own plans';
comment on column research.findings.announced is 'When the deal was first announced, as the article says it: 2026, 2026-10 or 2026-10-14. Empty when it is the news itself or not said';
comment on column research.findings.retold is 'The article only tells an older deal again. Empty when we cannot tell';
comment on column research.findings.about_price is 'Whether it reports a share price or another market price';
comment on column research.findings.expected is 'What was expected before, in the words of the article. Empty when the article does not say';
comment on column research.findings.previous is 'The number before this one, in the words of the article. Empty when the article does not say';
comment on column research.findings.story_id is 'Findings about the same story share it. It never changes';
comment on column research.findings.is_new is 'No finding of the same story in the 30 days before. Decided with earlier days only';
create index findings_story on research.findings (story_id);

create table research.names (
  id text primary key, name text not null, kind text not null check (kind in ('company', 'agency', 'country', 'person', 'other')),
  ticker text, cik text, item_id text references research.items on delete set null, other_names text[] not null default '{}', first_seen_on date);
comment on table research.names is 'Every company, body, country and person that findings name, once, with all the ways it is written';
comment on column research.names.ticker is 'The share it trades as, when it is listed. Empty also when we do not know';
comment on column research.names.cik is 'Its number at the SEC, for companies that file there';
comment on column research.names.item_id is 'The same one in items, when we have it there';
create index names_ticker on research.names (ticker);
create index names_item on research.names (item_id);

create table research.finding_names (
  finding_id text not null references research.findings deferrable initially deferred, name_id text not null references research.names deferrable initially deferred,
  role text not null check (role in ('did', 'other', 'named')), direction text check (direction in ('good', 'bad', 'unclear')), money text check (money in ('gets', 'pays')),
  revenue_usd numeric, revenue_year_end date, revenue_filed_on date, market_value_usd numeric, market_value_on date, share_of_revenue numeric, share_of_value numeric,
  primary key (finding_id, name_id), check (share_of_revenue is null or revenue_usd > 0), check (share_of_value is null or market_value_usd > 0),
  check (revenue_usd is null or revenue_filed_on is not null), check (market_value_usd is null or market_value_on is not null));
comment on table research.finding_names is 'Who is in a finding, one row for each';
comment on column research.finding_names.role is 'did: it did this. other: the other side of it, such as the buyer or the one affected. named: only mentioned';
comment on column research.finding_names.direction is 'Good or bad for this company, from the words of the article alone, never from what its share did. Only for companies';
comment on column research.finding_names.money is 'Whether amount_usd goes to this company or comes from it. Empty when neither or not said';
comment on column research.finding_names.revenue_usd is 'Revenue of the last full year that was public before the news';
comment on column research.finding_names.market_value_usd is 'Shares times the closing price of the last trading day before the news';
comment on column research.finding_names.share_of_revenue is 'amount_usd of the finding against this revenue: 0.5 is half a year of sales';
create index finding_names_name on research.finding_names (name_id);

create table research.finding_ties (
  finding_id text not null references research.findings deferrable initially deferred, from_id text not null references research.names deferrable initially deferred,
  tie text not null check (tie in ('supplies', 'buys_from', 'invests_in', 'buys', 'competes', 'partners')), to_id text not null references research.names deferrable initially deferred,
  primary key (finding_id, from_id, tie, to_id), check (from_id <> to_id));
comment on table research.finding_ties is 'What two companies are to each other, where an article says so. buys: takes over';
create index finding_ties_from on research.finding_ties (from_id);
create index finding_ties_to on research.finding_ties (to_id);

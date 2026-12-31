-- The brief of each day, and the pieces of news in it.
create table research.briefs (day date primary key, news_day date, title text not null, lead text, words int not null);
create table research.brief_notes (
  brief_day date not null references research.briefs deferrable initially deferred, position int not null, part text not null check (part in ('update', 'new')),
  title text not null, says text not null, about text[] not null, fact_ids text[] not null, primary key (brief_day, position));
comment on table research.briefs is 'One brief a day, at most 500 words. news_day: the day its news is from, where that is another day';
comment on table research.brief_notes is 'The pieces of news in a brief. update: a change in something followed already. new: seen for the first time';
comment on column research.brief_notes.about is 'Items it concerns, as in research.items';
comment on column research.brief_notes.fact_ids is 'The facts it was written from, as in research.facts';

-- The text of a brief leads on to what it mentions, and says apart from the facts what they may mean.
alter table research.briefs add column text_readings text[] not null default '{}';
comment on column research.briefs.text_readings is 'What each part of the text may mean, in the order of text_heads. A reading, not a fact. Empty where there is none';
create table research.brief_links (
  brief_day date not null references research.briefs deferrable initially deferred, paragraph int not null, position int not null,
  words text not null, leads_to text, url text, primary key (brief_day, paragraph, position), check ((leads_to is null) <> (url is null)));
comment on table research.brief_links is 'Words in the text of a brief that lead somewhere. paragraph counts text_heads from 0';
comment on column research.brief_links.leads_to is 'An item or fact, as in research.items';

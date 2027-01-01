-- Which findings the site shows. Nothing shows until a check says so.
alter table research.findings
  add column show boolean not null default false,
  add column held_back text,
  add column news_on date,
  add constraint findings_shown_or_held check (not (show and held_back is not null));
comment on column research.findings.show is 'Passed the last check, so the site may show it';
comment on column research.findings.held_back is 'Why it is not shown';
comment on column research.findings.news_on is 'The day its first article came out, for putting the newest first. Filled by itself. found_on is the day we read it';
update research.findings f set news_on = (select min(a.published_on) from research.finding_sources s join research.articles a on a.id = s.article_id where s.finding_id = f.id);
-- themes by the names they have in research.themes: theme_oil_gas is oil-gas
update research.findings set themes = (select array_agg(replace(regexp_replace(t, '^theme_', ''), '_', '-') order by n) from unnest(themes) with ordinality x(t, n)) where themes::text like '%theme\_%';
update research.articles set themes = (select array_agg(replace(regexp_replace(t, '^theme_', ''), '_', '-') order by n) from unnest(themes) with ordinality x(t, n)) where themes::text like '%theme\_%';
create index findings_shown on research.findings (news_on desc nulls last, id) where show;
create index findings_shown_kind on research.findings (kind, news_on desc nulls last, id) where show;
create index findings_shown_themes on research.findings using gin (themes) where show;

-- what the site reads: only what is shown and still stands, with its first source
create view research.shown_findings as
  select f.*, s.quote, a.title as article_title, a.url as article_url, a.site as article_site,
    (select count(*)::int from research.finding_sources n where n.finding_id = f.id) as sources
  from research.findings f
  left join lateral (select x.quote, x.article_id from research.finding_sources x where x.finding_id = f.id order by x.is_first desc, x.article_id limit 1) s on true
  left join research.articles a on a.id = s.article_id
  where f.show and f.state not in ('replaced', 'withdrawn');
comment on view research.shown_findings is 'The findings the site may show, each with the source it was first read in';
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'research_writer') then grant select on research.shown_findings to research_writer; end if;
end $$;

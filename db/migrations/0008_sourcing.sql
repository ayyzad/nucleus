-- How well each finding is sourced. Empty until the nightly reading fills it, and then the site shows a label.
alter table research.findings
  add column sourcing text check (sourcing in ('official', 'confirmed', 'one_source', 'opinion')),
  add column sourcing_why text check (length(sourcing_why) between 1 and 300),
  add constraint findings_views_are_opinions check (kind not in ('forecast', 'view') or sourcing = 'opinion');
comment on column research.findings.sourcing is 'official: the source is the filing, agency or company itself. confirmed: two sites that did their own reporting. one_source: reported once. opinion: somebody''s view or forecast, never a fact';
comment on column research.findings.sourcing_why is 'One short sentence on why it has this label, in everyday words. The site shows it';
alter table research.finding_sources
  add column role text check (role in ('official', 'own_reporting', 'copy')),
  add column origin text check (length(origin) between 1 and 80);
comment on column research.finding_sources.role is 'What this article is for the finding. A copy is no second source';
comment on column research.finding_sources.origin is 'Where a copy comes from, such as Reuters or a press release service';

-- f.* was fixed when the view was made, so it is made again. source_roles is there so that the site notices when only a source changed
drop view research.shown_findings;
create view research.shown_findings as
  select f.*, s.quote, a.title as article_title, a.url as article_url, a.site as article_site,
    (select count(*)::int from research.finding_sources n where n.finding_id = f.id) as sources,
    (select string_agg(concat_ws(':', n.article_id, n.role, n.origin), ' ' order by n.article_id) from research.finding_sources n where n.finding_id = f.id and (n.role is not null or n.origin is not null)) as source_roles
  from research.findings f
  left join lateral (select x.quote, x.article_id from research.finding_sources x where x.finding_id = f.id order by x.is_first desc, x.article_id limit 1) s on true
  left join research.articles a on a.id = s.article_id
  where f.show and f.state not in ('replaced', 'withdrawn');
comment on view research.shown_findings is 'The findings the site may show, each with the source it was first read in';
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'research_writer') then grant select on research.shown_findings to research_writer; end if;
end $$;

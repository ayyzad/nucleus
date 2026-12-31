-- A brief is now a text to read. The pieces of news beside it are one line each.
alter table research.briefs add column text_heads text[] not null default '{}', add column text_says text[] not null default '{}';
alter table research.brief_notes alter column says drop not null;
comment on column research.briefs.text_heads is 'The subjects of the text, in order. text_says holds what it says about each. Empty for briefs written before there was a text';
comment on column research.brief_notes.says is 'Only for briefs without a text of their own';

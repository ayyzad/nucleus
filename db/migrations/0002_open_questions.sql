-- Open questions of every theme in one list, so each says which theme it belongs to and how pressing it is.
alter table research.open_questions
  add column title text,
  add column priority text check (priority in ('high', 'medium', 'low')),
  add column main_theme text references research.themes deferrable initially deferred,
  add column about text[];
comment on column research.open_questions.about is 'Names of what it is about, also of those that have no row of their own yet';
comment on table research.open_questions is 'What we could not answer yet, in every theme. The nuclear ones are copied from public.open_gaps';

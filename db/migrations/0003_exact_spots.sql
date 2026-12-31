-- How good the point of a place is, and where it was read.
alter table research.places
  add column spot text check (spot in ('exact', 'approximate')),
  add column spot_source text;
comment on column research.places.spot is 'exact: the site itself. approximate: near it, such as the middle of a town, a sea or a pipeline';
comment on column research.places.spot_source is 'Web address where latitude and longitude were read';

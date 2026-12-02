-- FEED-01 bounds repair: enforce new writes without rewriting historical saved choices.
-- Owner-applied migration; review invalid legacy rows before separately validating these constraints.
begin;

create schema if not exists feed_prefs_private;
revoke all on schema feed_prefs_private from public, anon, authenticated;
grant usage on schema feed_prefs_private to authenticated, service_role;

create or replace function feed_prefs_private.labels_bounded(labels text[])
returns boolean
language plpgsql immutable
set search_path = ''
as $$
declare
  label text;
begin
  if labels is null or pg_catalog.cardinality(labels) > 3 then return false; end if;
  if pg_catalog.cardinality(labels) = 0 then return true; end if;
  if pg_catalog.array_ndims(labels) <> 1 or pg_catalog.array_lower(labels, 1) <> 1 then return false; end if;
  -- Match JavaScript trim whitespace so whitespace-only direct writes cannot become phantom picks.
  foreach label in array labels loop
    if label is null or pg_catalog.btrim(label, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF') = '' or pg_catalog.char_length(label) > 160 then return false; end if;
  end loop;
  return true;
end;
$$;
revoke all on function feed_prefs_private.labels_bounded(text[]) from public, anon;
grant execute on function feed_prefs_private.labels_bounded(text[]) to authenticated, service_role;

-- NOT VALID preserves legacy data, while PostgreSQL enforces every subsequent INSERT/UPDATE.
-- Do not drop/recreate an existing constraint: reapplication must preserve owner validation.
do $$
begin
  if not exists (select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.user_feed_prefs'::regclass and conname = 'user_feed_prefs_sports_labels_bounded') then
    alter table public.user_feed_prefs add constraint user_feed_prefs_sports_labels_bounded
      check (feed_prefs_private.labels_bounded(sports)) not valid;
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.user_feed_prefs'::regclass and conname = 'user_feed_prefs_schools_labels_bounded') then
    alter table public.user_feed_prefs add constraint user_feed_prefs_schools_labels_bounded
      check (feed_prefs_private.labels_bounded(schools)) not valid;
  end if;
end;
$$;

commit;

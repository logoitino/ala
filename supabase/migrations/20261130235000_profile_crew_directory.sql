-- PROFILE-CREW-01: read-only, registered-account Crew browsing over the existing account-to-athlete graph.
-- Counts remain the existing aggregate graph; this directory contains only identities visible to this caller.
-- Owner applies after the registered-account browsing migration. No edge RLS, write, role or Storage changes.
-- Rollback: revoke this RPC's execution or restore its reviewed predecessor; preserve all existing follows.
create or replace function public.get_profile_crew_directory(
  target_profile_id uuid default null,
  target_athlete_id uuid default null,
  direction text default 'followers',
  search_query text default '',
  page_offset integer default 0,
  page_size integer default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  viewer uuid := public.my_profile_id();
  subject uuid;
  subject_user uuid;
  subject_player uuid;
  subject_relation text;
  linked integer;
  hidden boolean;
  blocked_age boolean;
  take_n integer := greatest(1, least(coalesce(page_size, 30), 50));
  skip_n integer := coalesce(page_offset, 0);
  needle text := lower(left(btrim(coalesce(search_query, '')), 64));
  result jsonb;
begin
  -- Database/service execution is not a substitute for a current registered app account.
  if not public.account_browsing_allowed() or viewer is null then
    raise exception 'ACCOUNT_REQUIRED' using errcode = '42501';
  end if;
  if direction is null or direction not in ('followers', 'following') then
    raise exception 'DIRECTION_REQUIRED' using errcode = '22023';
  end if;
  if skip_n < 0 or skip_n > 5000 or (target_profile_id is null and target_athlete_id is null) then
    return jsonb_build_object('status', 'unavailable', 'rows', '[]'::jsonb, 'has_more', false);
  end if;

  if target_profile_id is not null then
    select p.id, p.user_id, p.player_id, p.hide_from_search, p.age_blocked_at is not null
      into subject, subject_user, subject_player, hidden, blocked_age
      from public.profiles p where p.id = target_profile_id;
    if not found or (target_athlete_id is not null and subject_player is distinct from target_athlete_id) then
      return jsonb_build_object('status', 'unavailable', 'rows', '[]'::jsonb, 'has_more', false);
    end if;
    if subject_player is not null then
      select count(*)::integer into linked from public.profiles p where p.player_id = subject_player;
      if linked <> 1 then
        return jsonb_build_object('status', 'unavailable', 'rows', '[]'::jsonb, 'has_more', false);
      end if;
    end if;
  else
    subject_player := target_athlete_id;
    if not exists (select 1 from public.players p where p.id = subject_player) then
      return jsonb_build_object('status', 'unavailable', 'rows', '[]'::jsonb, 'has_more', false);
    end if;
    -- Never guess which account owns a roster subject when links are ambiguous.
    select count(*)::integer into linked from public.profiles p where p.player_id = subject_player;
    if linked > 1 then
      return jsonb_build_object('status', 'unavailable', 'rows', '[]'::jsonb, 'has_more', false);
    end if;
    select p.id, p.user_id, p.hide_from_search, p.age_blocked_at is not null
      into subject, subject_user, hidden, blocked_age
      from public.profiles p where p.player_id = subject_player;
  end if;

  if subject is not null then
    subject_relation := public.viewer_relationship(subject);
    -- The public view masks incoming blocks, and admin/guardian relationships precede blocks.
    -- Check bilateral blocking directly before either tab can enumerate identities.
    if public.is_blocked_between(viewer, subject) or coalesce(blocked_age, false)
      or (coalesce(hidden, false) and subject_relation not in ('self', 'admin', 'guardian', 'friend'))
      -- Existing separate audiences remain meaningful: Crew governs followers; Friends list governs following.
      or not public.profile_item_visible(subject, case when direction = 'followers' then 'crew' else 'friends_list' end) then
      return jsonb_build_object('status', 'private', 'rows', '[]'::jsonb, 'has_more', false);
    end if;
  end if;

  -- Privacy is applied before literal search and stable paging; neither totals nor skipped hidden rows escape.
  with visible as materialized (
    select p.id as profile_id, v.player_id,
      coalesce(nullif(btrim(v.full_name), ''), nullif(btrim(v.username), '')) as name,
      v.username, v.avatar_url,
      'profile:' || p.id::text as stable_key
    from public.crew_follows f
    join public.profiles p on p.user_id = f.follower_id
    join public.profiles_public v on v.id = p.id
    where direction = 'followers' and subject_player is not null and f.athlete_id = subject_player
      and p.age_blocked_at is null
      and not public.is_blocked_between(viewer, p.id)
      and not public.is_blocked_between(subject, p.id)
      and (not p.account_private or public.viewer_relationship(p.id) in ('self', 'admin', 'guardian', 'friend'))
      and (not p.hide_from_search or public.viewer_relationship(p.id) in ('self', 'admin', 'guardian', 'friend'))
    union all
    select p.id as profile_id, pl.id as player_id,
      case when p.id is null then nullif(btrim(pl.name), '')
        else coalesce(nullif(btrim(v.full_name), ''), nullif(btrim(v.username), '')) end as name,
      v.username, v.avatar_url, 'player:' || pl.id::text as stable_key
    from public.crew_follows f
    join public.players pl on pl.id = f.athlete_id
    left join public.profiles p on p.player_id = pl.id
    left join public.profiles_public v on v.id = p.id
    where direction = 'following' and subject_user is not null and f.follower_id = subject_user
      and not public.player_hidden_from_viewer(pl.id)
      and (select count(*) from public.profiles claimed where claimed.player_id = pl.id) <= 1
      and (p.id is null or (
        p.age_blocked_at is null
        and not public.is_blocked_between(viewer, p.id)
        and not public.is_blocked_between(subject, p.id)
        and (not p.account_private or public.viewer_relationship(p.id) in ('self', 'admin', 'guardian', 'friend'))
        and (not p.hide_from_search or public.viewer_relationship(p.id) in ('self', 'admin', 'guardian', 'friend'))
      ))
  ), page as materialized (
    select * from visible
    -- POSITION is literal: '%' and '_' do not become SQL search wildcards.
    -- Empty public identities cannot be repaired with a private/raw name or be allowed to break the whole page.
    where name is not null and (needle = '' or position(needle in lower(name || ' ' || coalesce(username, ''))) > 0)
    order by lower(coalesce(name, '')) collate "C", stable_key collate "C"
    limit take_n + 1 offset skip_n
  ), numbered as (
    select *, row_number() over (order by lower(coalesce(name, '')) collate "C", stable_key collate "C") as n from page
  )
  select jsonb_build_object(
    'status', 'ready',
    'rows', coalesce(jsonb_agg(jsonb_build_object(
      'profile_id', profile_id, 'player_id', player_id, 'name', name,
      'username', username, 'avatar_url', avatar_url
    ) order by n) filter (where n <= take_n), '[]'::jsonb),
    -- A next-page promise must never point beyond the documented offset bound.
    'has_more', skip_n + take_n <= 5000 and coalesce(bool_or(n > take_n), false)
  ) into result from numbered;
  return result;
end;
$$;

revoke all on function public.get_profile_crew_directory(uuid, uuid, text, text, integer, integer) from public, anon;
grant execute on function public.get_profile_crew_directory(uuid, uuid, text, text, integer, integer) to authenticated, service_role;

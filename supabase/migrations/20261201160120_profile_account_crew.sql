-- PROFILE-CREW-02: any-account follows behind registered-account, privacy-checked RPCs.
-- Apply only after PROFILE-CREW-01. No historical edges are rewritten on deployment.
-- New graph rows are private operational data, not a public API or behavior analytics stream.
-- Unfollow removes both real sources; a follow never creates friendship or changes privacy.
begin;

create table if not exists public.account_follows (
  follower_profile_id uuid not null references public.profiles(id) on delete cascade,
  target_profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(follower_profile_id, target_profile_id),
  constraint account_follows_no_self check(follower_profile_id <> target_profile_id)
);
create index if not exists account_follows_target_idx on public.account_follows(target_profile_id, follower_profile_id);
alter table public.account_follows enable row level security;
drop policy if exists "Closed accounts" on public.account_follows;
create policy "Closed accounts" on public.account_follows as restrictive for all to authenticated
  using ((select public.caller_not_age_blocked())) with check ((select public.caller_not_age_blocked()));
revoke all on table public.account_follows from public, anon, authenticated;
grant select, insert, update, delete on table public.account_follows to service_role;
-- No application policies or raw-edge privileges. Definer RPCs enforce their current actor explicitly.

create schema if not exists profile_crew_private;
revoke all on schema profile_crew_private from public, anon, authenticated;

-- This is identity eligibility, not an audience/friendship grant. Bilateral blocks precede admin/guardian status.
create or replace function profile_crew_private.member_visible(target uuid, subject uuid default null)
returns boolean language sql stable set search_path='' as $$
 select coalesce((select
   p.age_blocked_at is null
   and not public.is_blocked_between(public.my_profile_id(), p.id)
   and not public.is_blocked_between(subject, p.id)
   and (not p.account_private or public.viewer_relationship(p.id) in ('self','admin','guardian','friend'))
   and (not p.hide_from_search or public.viewer_relationship(p.id) in ('self','admin','guardian','friend'))
   and (p.player_id is null or (select count(*) from public.profiles linked where linked.player_id=p.player_id)=1)
 from public.profiles p where p.id=target), false);
$$;
revoke all on function profile_crew_private.member_visible(uuid,uuid) from public,anon,authenticated,service_role;

-- A subscription to a basic public profile is independent of friendship/private item access.
-- Private accounts may publish public posts; subscribing does not admit their private Crew/Friends tabs.
create or replace function profile_crew_private.subject_visible(target uuid)
returns boolean language sql stable set search_path='' as $$
 select coalesce((select p.age_blocked_at is null
   and not public.is_blocked_between(public.my_profile_id(),p.id)
   and (not p.hide_from_search or public.viewer_relationship(p.id) in ('self','admin','guardian','friend'))
   and (p.player_id is null or (select count(*) from public.profiles linked where linked.player_id=p.player_id)=1)
 from public.profiles p where p.id=target), false);
$$;
revoke all on function profile_crew_private.subject_visible(uuid) from public,anon,authenticated,service_role;

-- Indexed source branches suppress cross-source duplicates with anti-joins before search/count/paging.
-- Later-claimed account edges remain real; no migration-time normalization or notification is invented.
create or replace function profile_crew_private.visible_rows(subject uuid, subject_user uuid, subject_player uuid, way text)
returns table(profile_id uuid, player_id uuid, name text, username text, avatar_url text, stable_key text)
language sql stable set search_path='' as $$
 with members as (
   select a.follower_profile_id as id
   from public.account_follows a where way='followers' and subject is not null and a.target_profile_id=subject
   union all
   select p.id
   from public.crew_follows f join public.profiles p on p.user_id=f.follower_id
   where way='followers' and subject_player is not null and f.athlete_id=subject_player
     and not exists(select 1 from public.account_follows a where a.follower_profile_id=p.id and a.target_profile_id=subject)
   union all
   select a.target_profile_id
   from public.account_follows a where way='following' and subject is not null and a.follower_profile_id=subject
 )
 select p.id, p.player_id,
   coalesce(nullif(btrim(v.full_name),''),nullif(btrim(v.username),'')), v.username, v.avatar_url, 'profile:'||p.id::text
 from members m join public.profiles p on p.id=m.id join public.profiles_public v on v.id=p.id
 where p.id is distinct from subject and profile_crew_private.member_visible(p.id,subject)
   and coalesce(nullif(btrim(v.full_name),''),nullif(btrim(v.username),'')) is not null
 union all
 select p.id, pl.id,
   case when p.id is null then nullif(btrim(pl.name),'') else coalesce(nullif(btrim(v.full_name),''),nullif(btrim(v.username),'')) end,
   v.username, v.avatar_url, case when p.id is null then 'player:'||pl.id::text else 'profile:'||p.id::text end
 from public.crew_follows f join public.players pl on pl.id=f.athlete_id
 left join public.profiles p on p.player_id=pl.id left join public.profiles_public v on v.id=p.id
 where way='following' and subject_user is not null and f.follower_id=subject_user
   and not public.player_hidden_from_viewer(pl.id)
   and (select count(*) from public.profiles linked where linked.player_id=pl.id)<=1
   and (p.id is null or (p.id is distinct from subject and profile_crew_private.member_visible(p.id,subject)))
   and not exists(select 1 from public.account_follows a where a.follower_profile_id=subject and a.target_profile_id=p.id)
   and (case when p.id is null then nullif(btrim(pl.name),'') else coalesce(nullif(btrim(v.full_name),''),nullif(btrim(v.username),'')) end) is not null;
$$;
revoke all on function profile_crew_private.visible_rows(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;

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
    select * from profile_crew_private.visible_rows(subject,subject_user,subject_player,direction)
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

revoke all on function public.get_profile_crew_directory(uuid,uuid,text,text,integer,integer) from public,anon;
grant execute on function public.get_profile_crew_directory(uuid,uuid,text,text,integer,integer) to authenticated,service_role;

create or replace function public.get_profile_follow_summary(target_profile_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 viewer uuid := public.my_profile_id();
 subject public.profiles%rowtype;
 followers_n integer;
 following_n integer;
 following_now boolean;
 result jsonb := jsonb_build_object('status','unavailable','followers_count',null,'following_count',null,
   'following',null,'followers_capped',false,'following_capped',false);
begin
 if not public.account_browsing_allowed() or viewer is null then raise exception 'ACCOUNT_REQUIRED' using errcode='42501'; end if;
 select * into subject from public.profiles p where p.id=target_profile_id;
 if not found then return result; end if;
 if subject.player_id is not null and (select count(*) from public.profiles p where p.player_id=subject.player_id)<>1 then return result; end if;
 if not profile_crew_private.subject_visible(subject.id) then return result||jsonb_build_object('status','private'); end if;
 following_now := viewer<>subject.id and (
   exists(select 1 from public.account_follows a where a.follower_profile_id=viewer and a.target_profile_id=subject.id)
   or (subject.player_id is not null and exists(select 1 from public.crew_follows f where f.follower_id=auth.uid() and f.athlete_id=subject.player_id)));
 if public.profile_item_visible(subject.id,'crew') then
   select count(*)::integer into followers_n from (select 1 from profile_crew_private.visible_rows(subject.id,subject.user_id,subject.player_id,'followers') limit 5001) bounded;
 end if;
 if public.profile_item_visible(subject.id,'friends_list') then
   select count(*)::integer into following_n from (select 1 from profile_crew_private.visible_rows(subject.id,subject.user_id,subject.player_id,'following') limit 5001) bounded;
 end if;
 return jsonb_build_object('status','ready','followers_count',case when followers_n is null then null else least(followers_n,5000) end,
   'following_count',case when following_n is null then null else least(following_n,5000) end,
   'following',following_now,'followers_capped',coalesce(followers_n>5000,false),'following_capped',coalesce(following_n>5000,false));
end;
$$;
revoke all on function public.get_profile_follow_summary(uuid) from public,anon;
grant execute on function public.get_profile_follow_summary(uuid) to authenticated,service_role;

create or replace function public.set_profile_follow(target_profile_id uuid, desired boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 viewer uuid := public.my_profile_id();
 subject public.profiles%rowtype;
 linked integer;
 receipt jsonb := jsonb_build_object('status','ready','followers_count',null,'following_count',null,
   'following',false,'followers_capped',false,'following_capped',false);
begin
 if not public.account_browsing_allowed() or viewer is null then raise exception 'ACCOUNT_REQUIRED' using errcode='42501'; end if;
 if desired is null or target_profile_id is null then raise exception 'FOLLOW_ARGUMENT_REQUIRED' using errcode='22023'; end if;
 select * into subject from public.profiles p where p.id=target_profile_id for update;
 if not desired then
   delete from public.account_follows a where a.follower_profile_id=viewer and a.target_profile_id=$1;
   if subject.player_id is not null then delete from public.crew_follows f where f.follower_id=auth.uid() and f.athlete_id=subject.player_id; end if;
   if subject.id is null or not profile_crew_private.subject_visible(subject.id) then return receipt; end if;
   return public.get_profile_follow_summary(subject.id);
 end if;
 if subject.id is null then raise exception 'FOLLOW_UNAVAILABLE' using errcode='22023'; end if;
 if subject.id=viewer then raise exception 'SELF_FOLLOW_DENIED' using errcode='22023'; end if;
 if not profile_crew_private.subject_visible(subject.id) then raise exception 'FOLLOW_PRIVATE' using errcode='42501'; end if;
 if subject.player_id is not null then
   select count(*)::integer into linked from public.profiles p where p.player_id=subject.player_id;
   if linked<>1 then raise exception 'FOLLOW_UNAVAILABLE' using errcode='22023'; end if;
   insert into public.crew_follows(follower_id,athlete_id) values(auth.uid(),subject.player_id) on conflict do nothing;
   delete from public.account_follows a where a.follower_profile_id=viewer and a.target_profile_id=subject.id;
 else
   insert into public.account_follows(follower_profile_id,target_profile_id) values(viewer,subject.id) on conflict do nothing;
 end if;
 return public.get_profile_follow_summary(subject.id);
end;
$$;
revoke all on function public.set_profile_follow(uuid,boolean) from public,anon;
grant execute on function public.set_profile_follow(uuid,boolean) to authenticated,service_role;

-- Only caller-supplied IDs can be projected. The existing view supplies entitlement-masked media.
-- uploaded_by is a PROFILE ID, not auth.uid() and not the athlete tagged on someone else's post.
create or replace function public.get_my_crew_feed_reel_ids(reel_ids uuid[])
returns setof uuid language plpgsql stable security definer set search_path='' as $$
declare viewer uuid := public.my_profile_id();
begin
 if not public.account_browsing_allowed() or viewer is null then raise exception 'ACCOUNT_REQUIRED' using errcode='42501'; end if;
 if reel_ids is null then return; end if;
 if cardinality(reel_ids)>200 or (cardinality(reel_ids)>0 and (array_ndims(reel_ids)<>1 or array_lower(reel_ids,1)<>1)) then
   raise exception 'CREW_FEED_CANDIDATES_INVALID' using errcode='22023';
 end if;
 return query
 select r.id from public.reels_feed r join public.profiles p on p.id=r.uploaded_by
 where r.id=any(reel_ids) and r.is_removed is false and r.is_flagged is false
   and not (auth.uid()=any(coalesce(r.reported_by,'{}'::uuid[])))
   and ((coalesce(r.media_type,'video')='video' and nullif(btrim(r.video_url),'') is not null)
     or (r.media_type='photo_story' and r.photo_count>0 and nullif(btrim(r.cover_path),'') is not null))
   and p.id<>viewer and profile_crew_private.subject_visible(p.id)
   and (exists(select 1 from public.account_follows a where a.follower_profile_id=viewer and a.target_profile_id=p.id)
     or (p.player_id is not null and (select count(*) from public.profiles linked where linked.player_id=p.player_id)=1
       and exists(select 1 from public.crew_follows f where f.follower_id=auth.uid() and f.athlete_id=p.player_id)))
 order by r.id;
end;
$$;
revoke all on function public.get_my_crew_feed_reel_ids(uuid[]) from public,anon;
grant execute on function public.get_my_crew_feed_reel_ids(uuid[]) to authenticated,service_role;

-- Legacy control shape, guards and aggregate get_crew_graph contract stay unchanged.
create or replace function public.toggle_crew_follow(target_athlete_id uuid, should_join boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null then
    raise exception 'Sign in to join the Crew.';
  end if;

  if not exists (select 1 from public.players where id = target_athlete_id) then
    raise exception 'Athlete not found.';
  end if;

  if should_join then
    if public.crew_follow_blocked(target_athlete_id) then
      raise exception 'You can''t join this Crew.';
    end if;
    insert into public.crew_follows (follower_id, athlete_id)
    values (actor, target_athlete_id)
    on conflict (follower_id, athlete_id) do nothing;
  else
    delete from public.crew_follows
    where follower_id = actor
      and athlete_id = target_athlete_id;
    -- Explicit legacy unfollow also clears a later-claimed account edge, only for an unambiguous account link.
    delete from public.account_follows a
    where a.follower_profile_id=public.my_profile_id() and public.account_browsing_allowed()
      and a.target_profile_id in (select p.id from public.profiles p where p.player_id=target_athlete_id)
      and (select count(*) from public.profiles p where p.player_id=target_athlete_id)=1;
  end if;

  return public.get_crew_graph(target_athlete_id);
end;
$$;


commit;

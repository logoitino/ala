-- VAULT-02 metadata-only foundation. Owner decision: docs/agents/VAULT-02.md.
-- Depends on the current registered-account, age, guardian, profile privacy and reel schema.
-- New memberships are NOT legacy subscriptions and confer no playback or media authority.
-- Rollback: first disable vault_library_settings as postgres; archive these new records before
-- dropping the new RPCs, vault_library_private schema and six vault_* tables. Never touch v1.
begin;

create schema if not exists vault_library_private;
revoke all on schema vault_library_private from public, anon, authenticated, service_role;

create table if not exists public.vault_library_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  -- These are immutable readiness facts in this foundation, not activation controls.
  billing_configured boolean not null default false check (not billing_configured),
  media_ready boolean not null default false check (not media_ready)
);
insert into public.vault_library_settings(id) values(true) on conflict(id) do nothing;

create table if not exists public.vault_creator_memberships (
  owner_profile_id uuid primary key references public.profiles(id) on delete cascade,
  status text not null check (status in ('active','inactive','expired','revoked')),
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  constraint vault_creator_finite check (isfinite(starts_at) and isfinite(expires_at) and expires_at > starts_at),
  constraint vault_creator_revocation check (revoked_at is null or isfinite(revoked_at))
);
create table if not exists public.vault_viewer_memberships (
  viewer_profile_id uuid not null references public.profiles(id) on delete cascade,
  owner_profile_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('active','inactive','expired','revoked')),
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  primary key(viewer_profile_id,owner_profile_id),
  -- Self-viewer membership is deliberately separate from ownership, including for owners.
  constraint vault_viewer_finite check (isfinite(starts_at) and isfinite(expires_at) and expires_at > starts_at),
  constraint vault_viewer_revocation check (revoked_at is null or isfinite(revoked_at))
);
create index if not exists vault_viewer_owner_idx on public.vault_viewer_memberships(owner_profile_id);

create table if not exists public.vault_libraries (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid not null unique references public.profiles(id) on delete cascade,
  intro text not null default '' check (char_length(intro) <= 1000),
  revision integer not null default 1 check (revision between 1 and 2147483646),
  published boolean not null default false,
  paused boolean not null default false,
  paused_at timestamptz,
  paused_by uuid references public.profiles(id) on delete set null,
  pause_reason text check (pause_reason is null or char_length(pause_reason) between 5 and 160)
);
create table if not exists public.vault_collections (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null references public.vault_libraries(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  audience text not null default 'private' check (audience in ('private','preview','subscribers')),
  published boolean not null default false,
  pinned boolean not null default false,
  position integer not null check (position between 0 and 19),
  unique(id,library_id),
  unique(library_id,position)
);
create unique index if not exists vault_collections_one_pin_idx on public.vault_collections(library_id) where pinned;
create table if not exists public.vault_items (
  id uuid primary key default gen_random_uuid(),
  library_id uuid not null references public.vault_libraries(id) on delete cascade,
  collection_id uuid not null,
  reel_id uuid not null references public.reels(id) on delete cascade,
  audience text not null default 'private' check (audience in ('private','preview','subscribers')),
  position integer not null check (position between 0 and 49),
  foreign key(collection_id,library_id) references public.vault_collections(id,library_id) on delete cascade,
  unique(collection_id,position),
  unique(collection_id,reel_id)
);

-- No client table grants or permissive policies: all app access is through checked RPCs.
alter table public.vault_library_settings enable row level security;
alter table public.vault_creator_memberships enable row level security;
alter table public.vault_viewer_memberships enable row level security;
alter table public.vault_libraries enable row level security;
alter table public.vault_collections enable row level security;
alter table public.vault_items enable row level security;
revoke all on public.vault_library_settings, public.vault_creator_memberships,
  public.vault_viewer_memberships, public.vault_libraries, public.vault_collections, public.vault_items
  from public, anon, authenticated, service_role;
-- A trusted server may ingest finite memberships; no issuer/ingestion endpoint exists here.
grant select,insert,update,delete on public.vault_creator_memberships,public.vault_viewer_memberships to service_role;
grant select on public.vault_library_settings,public.vault_libraries,public.vault_collections,public.vault_items to service_role;

-- Target eligibility uses the real registered Auth row and known current DB age, not an asserted client role.
create or replace function vault_library_private.eligible(p_profile uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles p join auth.users u on u.id=p.user_id
    where p.id=p_profile and p.age_blocked_at is null
      and coalesce(to_jsonb(u)->>'is_anonymous','false') <> 'true'
      and public.profile_age_band(p.id) in ('adult','teen_13_15','teen_16_17'));
$$;
create or replace function vault_library_private.actor(p_expected uuid)
returns uuid language plpgsql stable security definer set search_path='' as $$
declare me uuid:=public.my_profile_id();
begin
  if auth.role() is distinct from 'authenticated' or not public.account_browsing_allowed()
    or not public.caller_not_age_blocked() or not vault_library_private.eligible(me)
    or me is distinct from p_expected
    or (select count(*) from public.profiles p where p.user_id=auth.uid()) <> 1 then
    raise exception 'VAULT_ACCOUNT_REQUIRED' using errcode='42501';
  end if;
  return me;
end;
$$;
create or replace function vault_library_private.creator_active(p_owner uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select vault_library_private.eligible(p_owner) and exists(select 1 from public.vault_creator_memberships m
    where m.owner_profile_id=p_owner and m.status='active' and m.revoked_at is null
      and m.starts_at<=now() and m.expires_at>now());
$$;
create or replace function vault_library_private.viewer_active(p_viewer uuid,p_owner uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select vault_library_private.eligible(p_viewer) and vault_library_private.eligible(p_owner)
    and exists(select 1 from public.vault_viewer_memberships m where m.viewer_profile_id=p_viewer
      and m.owner_profile_id=p_owner and m.status='active' and m.revoked_at is null
      and m.starts_at<=now() and m.expires_at>now());
$$;
create or replace function vault_library_private.enabled()
returns boolean language sql stable security definer set search_path='' as $$
  select coalesce((select s.enabled from public.vault_library_settings s where s.id),false);
$$;

-- Existing privacy helpers have admin/guardian bypasses; these additional public-profile checks
-- ensure that a paid viewer/admin relationship never turns a private profile into public metadata.
create or replace function vault_library_private.public_profile(p_owner uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select vault_library_private.eligible(p_owner) and exists(select 1 from public.profiles p where p.id=p_owner
    and not p.account_private and not p.hide_from_search
    and p.profile_audience->>'photo'='everyone'
    and public.profile_item_visible(p.id,'photo')
    and not public.is_blocked_between(public.my_profile_id(),p.id)
    and (public.profile_age_band(p.id)='adult' or public.minor_has_consent(p.id,'public_profile')));
$$;

-- Re-evaluated on every read. No reels_feed entitlement CASE, Flash or legacy pass can satisfy this.
-- Attach may store an owned protected reel, but the view cannot release its content ID until later enforcement.
create or replace function vault_library_private.safe_reel(p_reel uuid,p_owner uuid,p_public boolean)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.reels r where r.id=p_reel and r.uploaded_by=p_owner
    and r.is_removed is false and r.is_flagged is false
    and r.attested_at is not null and nullif(btrim(r.rights_version),'') is not null
    and (r.player_id is null or r.tag_status='confirmed')
    and case when r.media_type='photo_story' then r.photo_count>0 and exists(
      select 1 from public.reel_photos ph where ph.reel_id=r.id and nullif(btrim(ph.image_path),'') is not null)
      when r.media_type='video' then nullif(btrim(r.video_url),'') is not null else false end
    and (not p_public or (not r.is_vault_only and not r.is_exclusive
      and vault_library_private.public_profile(p_owner)
      and (r.player_id is null or (not public.player_hidden_from_viewer(r.player_id)
        and (select count(*) from public.profiles p where p.player_id=r.player_id)=1
        and exists(select 1 from public.profiles p where p.player_id=r.player_id
          and vault_library_private.public_profile(p.id)
          and not public.is_blocked_between(p_owner,p.id)))))));
$$;

-- Library-level CAS locks serialize child mutations and caps; no app operation can resume an admin pause.
create or replace function vault_library_private.lock_owner(p_expected uuid,p_owner uuid,p_revision integer,p_operate boolean)
returns public.vault_libraries language plpgsql security definer set search_path='' as $$
declare me uuid:=vault_library_private.actor(p_expected); l public.vault_libraries;
begin
  if me is distinct from p_owner then raise exception 'VAULT_UNAVAILABLE' using errcode='42501'; end if;
  select * into l from public.vault_libraries v where v.owner_profile_id=me for update;
  if not found then raise exception 'VAULT_UNAVAILABLE' using errcode='42501'; end if;
  if l.revision is distinct from p_revision then raise exception 'VAULT_REVISION_CONFLICT' using errcode='40001'; end if;
  if p_operate and (not vault_library_private.enabled() or l.paused
    or not vault_library_private.creator_active(me) or public.profile_age_band(me)<>'adult') then
    raise exception 'VAULT_OPERATING_PERMISSION_REQUIRED' using errcode='42501';
  end if;
  return l;
end;
$$;
create or replace function vault_library_private.admin(p_expected uuid)
returns uuid language plpgsql stable security definer set search_path='' as $$
declare me uuid:=vault_library_private.actor(p_expected);
begin
  if public.current_user_role() is distinct from 'admin' or public.profile_age_band(me)<>'adult' then
    raise exception 'VAULT_ADMIN_REQUIRED' using errcode='42501';
  end if;
  return me;
end;
$$;

-- Metadata getter: every inaccessible/missing target has exactly the same empty shape.
-- Manage is owner recovery only, never playback. Unscoped freeform intro stays manage-only.
-- View revisions are zero, ranks are dense after filtering and manager-only pins are hidden,
-- so editing a private collection/item cannot disclose private activity through the public DTO.
create or replace function public.get_vault_library(p_owner_profile_id uuid,p_manage boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=public.my_profile_id(); l public.vault_libraries; cs jsonb; ca boolean; va boolean;
  empty_result jsonb:=jsonb_build_object('owner_profile_id',p_owner_profile_id,'available',false,'mode','unavailable',
    'library',null,'collections','[]'::jsonb,'creator_active',false,'viewer_active',false,'operating_allowed',false);
begin
  -- Even public-preview metadata requires a registered account. Denial does not query a target's existence.
  if auth.role() is distinct from 'authenticated' or not public.account_browsing_allowed()
    or not vault_library_private.eligible(me) or p_manage is null
    or (select count(*) from public.profiles p where p.user_id=auth.uid())<>1 then return empty_result; end if;
  if p_manage and me is distinct from p_owner_profile_id then return empty_result; end if;
  select * into l from public.vault_libraries v where v.owner_profile_id=p_owner_profile_id;
  if p_manage then
    ca:=vault_library_private.creator_active(me);
    va:=vault_library_private.viewer_active(me,me);
    if not found then return jsonb_build_object('owner_profile_id',me,'available',true,'mode','manage',
      'library',null,'collections','[]'::jsonb,'creator_active',ca,'viewer_active',va,
      'operating_allowed',vault_library_private.enabled() and ca and public.profile_age_band(me)='adult'); end if;
  else
    if not found or not vault_library_private.enabled() or l.paused or not l.published
      or not vault_library_private.public_profile(p_owner_profile_id) then return empty_result; end if;
    ca:=vault_library_private.creator_active(p_owner_profile_id); va:=vault_library_private.viewer_active(me,p_owner_profile_id);
  end if;
  select coalesce(jsonb_agg(x.dto order by x.pinned desc,x.position,x.id),'[]'::jsonb) into cs from (
    select c.id,(p_manage and c.pinned) as pinned,c.position,jsonb_build_object('id',c.id,'title',c.title,'description',c.description,
      'audience',c.audience,'published',c.published,'pinned',p_manage and c.pinned,
      'position',case when p_manage then c.position else (row_number() over(order by c.position,c.id)-1)::integer end,
      'revision',case when p_manage then l.revision else 0 end,
      'items',coalesce((select jsonb_agg(y.dto order by y.position,y.id) from (
        select i.id,i.position,jsonb_build_object('id',i.id,
          'reel_id',case when r.uploaded_by=p_owner_profile_id then i.reel_id else null end,
          'title',case when r.uploaded_by=p_owner_profile_id then left(r.title,120) else null end,
          'audience',i.audience,
          'position',case when p_manage then i.position else (row_number() over(order by i.position,i.id)-1)::integer end,
          'revision',case when p_manage then l.revision else 0 end) dto
        from public.vault_items i left join public.reels r on r.id=i.reel_id
        where i.collection_id=c.id and i.library_id=l.id
          and (p_manage or (c.audience='preview' and i.audience='preview'
            and vault_library_private.safe_reel(i.reel_id,p_owner_profile_id,true)))
        order by i.position,i.id limit 50) y),'[]'::jsonb)) dto
    from public.vault_collections c where c.library_id=l.id
      and (p_manage or (c.published and c.audience<>'private' and (c.audience='preview' or va)))
    order by (p_manage and c.pinned) desc,c.position,c.id limit 20) x;
  if not p_manage and jsonb_array_length(cs)=0 then return empty_result; end if;
  return jsonb_build_object('owner_profile_id',p_owner_profile_id,'available',true,
    'mode',case when p_manage then 'manage' else 'view' end,
    'library',jsonb_build_object('id',l.id,'intro',case when p_manage then l.intro else null end,
      'revision',case when p_manage then l.revision else 0 end,'paused',l.paused,'published',l.published),
    'collections',cs,'creator_active',ca,'viewer_active',va,
    'operating_allowed',p_manage and vault_library_private.enabled() and not l.paused
      and ca and public.profile_age_band(me)='adult');
end;
$$;

-- Exact owner + current paid creator permission, no admin self-grant or implicit library conversion.
create or replace function public.create_vault_library(p_expected_actor_profile_id uuid,p_owner_profile_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=vault_library_private.actor(p_expected_actor_profile_id);
begin
  if me is distinct from p_owner_profile_id or not vault_library_private.enabled()
    or not vault_library_private.creator_active(me) or public.profile_age_band(me)<>'adult' then
    raise exception 'VAULT_OPERATING_PERMISSION_REQUIRED' using errcode='42501'; end if;
  insert into public.vault_libraries(owner_profile_id) values(me) on conflict(owner_profile_id) do nothing;
  return public.get_vault_library(me,true);
end;
$$;
create or replace function public.update_vault_library(p_expected_actor_profile_id uuid,p_owner_profile_id uuid,
  p_expected_revision integer,p_intro text,p_published boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare l public.vault_libraries:=vault_library_private.lock_owner(p_expected_actor_profile_id,p_owner_profile_id,p_expected_revision,true);
begin
  if p_intro is null or char_length(p_intro)>1000 or p_published is null then
    raise exception 'VAULT_INVALID_INPUT' using errcode='22023'; end if;
  update public.vault_libraries set intro=btrim(p_intro),published=p_published,revision=revision+1 where id=l.id;
  return public.get_vault_library(p_owner_profile_id,true);
end;
$$;
create or replace function public.upsert_vault_collection(p_expected_actor_profile_id uuid,p_owner_profile_id uuid,
  p_expected_revision integer,p_collection_id uuid,p_title text,p_description text,p_audience text,
  p_published boolean,p_pinned boolean,p_position integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare l public.vault_libraries:=vault_library_private.lock_owner(p_expected_actor_profile_id,p_owner_profile_id,p_expected_revision,true);
begin
  if p_title is null or char_length(btrim(p_title)) not between 1 and 120
    or p_description is null or char_length(p_description)>1000
    or p_audience is null or p_audience not in ('private','preview','subscribers')
    or p_published is null or p_pinned is null or p_position is null or p_position not between 0 and 19 then
    raise exception 'VAULT_INVALID_INPUT' using errcode='22023'; end if;
  -- One manager pin is replaced atomically under the library CAS lock. A failed/stale request
  -- rolls back the previous unpin too; hidden manager pins are never a viewer ordering signal.
  if p_pinned then
    update public.vault_collections set pinned=false where library_id=l.id and pinned
      and id is distinct from p_collection_id;
  end if;
  if p_collection_id is null then
    insert into public.vault_collections(library_id,title,description,audience,published,pinned,position)
      values(l.id,btrim(p_title),btrim(p_description),p_audience,p_published,p_pinned,p_position);
  else
    update public.vault_collections set title=btrim(p_title),description=btrim(p_description),audience=p_audience,
      published=p_published,pinned=p_pinned,position=p_position where id=p_collection_id and library_id=l.id;
    if not found then raise exception 'VAULT_UNAVAILABLE' using errcode='42501'; end if;
  end if;
  update public.vault_libraries set revision=revision+1 where id=l.id;
  return public.get_vault_library(p_owner_profile_id,true);
end;
$$;
create or replace function public.attach_vault_item(p_expected_actor_profile_id uuid,p_owner_profile_id uuid,
  p_expected_revision integer,p_collection_id uuid,p_reel_id uuid,p_audience text,p_position integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare l public.vault_libraries:=vault_library_private.lock_owner(p_expected_actor_profile_id,p_owner_profile_id,p_expected_revision,true);
begin
  if p_audience is null or p_audience not in ('private','preview','subscribers')
    or p_position is null or p_position not between 0 and 49 then raise exception 'VAULT_INVALID_INPUT' using errcode='22023'; end if;
  if not exists(select 1 from public.vault_collections c where c.id=p_collection_id and c.library_id=l.id)
    or not vault_library_private.safe_reel(p_reel_id,p_owner_profile_id,false) then
    raise exception 'VAULT_UNAVAILABLE' using errcode='42501'; end if;
  insert into public.vault_items(library_id,collection_id,reel_id,audience,position)
    values(l.id,p_collection_id,p_reel_id,p_audience,p_position);
  update public.vault_libraries set revision=revision+1 where id=l.id;
  return public.get_vault_library(p_owner_profile_id,true);
end;
$$;

-- Narrow recovery: removal/unpublish is available after lapse/off/pause, never publish, conversion or playback.
create or replace function public.remove_vault_metadata(p_expected_actor_profile_id uuid,p_owner_profile_id uuid,
  p_expected_revision integer,p_kind text,p_target_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare l public.vault_libraries:=vault_library_private.lock_owner(p_expected_actor_profile_id,p_owner_profile_id,p_expected_revision,false);
begin
  if p_kind='item' then
    delete from public.vault_items where id=p_target_id and library_id=l.id;
  elsif p_kind='collection' then
    delete from public.vault_collections where id=p_target_id and library_id=l.id;
  elsif p_kind='library' then
    update public.vault_libraries set published=false where id=l.id and id=p_target_id;
  else raise exception 'VAULT_INVALID_INPUT' using errcode='22023'; end if;
  if not found then raise exception 'VAULT_UNAVAILABLE' using errcode='42501'; end if;
  update public.vault_libraries set revision=revision+1 where id=l.id;
  return public.get_vault_library(p_owner_profile_id,true);
end;
$$;

-- Admin review is bounded metadata/counts, not a viewer entitlement or membership/activation UI.
create or replace function public.admin_list_vault_libraries(p_expected_actor_profile_id uuid,
  p_limit integer default 30,p_after_owner_profile_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=vault_library_private.admin(p_expected_actor_profile_id); rows_json jsonb; next_id uuid;
begin
  if p_limit is null or p_limit not between 1 and 50 then raise exception 'VAULT_INVALID_INPUT' using errcode='22023'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('owner_profile_id',v.owner_profile_id,'id',v.id,
    'revision',v.revision,'paused',v.paused,'published',v.published,
    'collections_count',(select count(*) from public.vault_collections c where c.library_id=v.id),
    'items_count',(select count(*) from public.vault_items i where i.library_id=v.id),
    'creator_active',vault_library_private.creator_active(v.owner_profile_id),
    'paused_at',v.paused_at,'pause_reason',v.pause_reason) order by v.owner_profile_id),'[]'::jsonb) into rows_json
  from (select l.* from public.vault_libraries l where p_after_owner_profile_id is null or l.owner_profile_id>p_after_owner_profile_id
    order by l.owner_profile_id limit p_limit+1) v;
  if jsonb_array_length(rows_json)>p_limit then
    rows_json:=rows_json-p_limit; next_id:=(rows_json->(p_limit-1)->>'owner_profile_id')::uuid;
  end if;
  return jsonb_build_object('enabled',vault_library_private.enabled(),'billing_configured',false,'media_ready',false,
    'libraries',rows_json,'next_owner_profile_id',next_id);
end;
$$;
-- Pause only; works even feature-off. Actor/time/reason are stored, but no billing resume can be requested.
create or replace function public.admin_pause_vault_library(p_expected_actor_profile_id uuid,p_owner_profile_id uuid,
  p_expected_revision integer,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=vault_library_private.admin(p_expected_actor_profile_id); l public.vault_libraries;
begin
  if p_reason is null or char_length(btrim(p_reason)) not between 5 and 160 then raise exception 'VAULT_INVALID_INPUT' using errcode='22023'; end if;
  select * into l from public.vault_libraries v where v.owner_profile_id=p_owner_profile_id for update;
  if not found then raise exception 'VAULT_UNAVAILABLE' using errcode='42501'; end if;
  if l.revision is distinct from p_expected_revision then raise exception 'VAULT_REVISION_CONFLICT' using errcode='40001'; end if;
  update public.vault_libraries set paused=true,paused_at=now(),paused_by=me,pause_reason=btrim(p_reason),revision=revision+1 where id=l.id;
  return jsonb_build_object('owner_profile_id',p_owner_profile_id,'id',l.id,'revision',l.revision+1,'paused',true);
end;
$$;

-- Explicit grants also defeat Supabase's inherited default privileges on a repeated migration.
revoke all on all functions in schema vault_library_private from public,anon,authenticated,service_role;
revoke all on function public.get_vault_library(uuid,boolean), public.create_vault_library(uuid,uuid),
  public.update_vault_library(uuid,uuid,integer,text,boolean),
  public.upsert_vault_collection(uuid,uuid,integer,uuid,text,text,text,boolean,boolean,integer),
  public.attach_vault_item(uuid,uuid,integer,uuid,uuid,text,integer),
  public.remove_vault_metadata(uuid,uuid,integer,text,uuid),
  public.admin_list_vault_libraries(uuid,integer,uuid),public.admin_pause_vault_library(uuid,uuid,integer,text)
  from public,anon,authenticated,service_role;
grant execute on function public.get_vault_library(uuid,boolean), public.create_vault_library(uuid,uuid),
  public.update_vault_library(uuid,uuid,integer,text,boolean),
  public.upsert_vault_collection(uuid,uuid,integer,uuid,text,text,text,boolean,boolean,integer),
  public.attach_vault_item(uuid,uuid,integer,uuid,uuid,text,integer),
  public.remove_vault_metadata(uuid,uuid,integer,text,uuid),
  public.admin_list_vault_libraries(uuid,integer,uuid),public.admin_pause_vault_library(uuid,uuid,integer,text)
  to authenticated;
commit;

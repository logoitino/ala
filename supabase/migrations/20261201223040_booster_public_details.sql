-- BOOSTER-DETAILS-01: explicit admin-reviewed public business destinations and exact account mapping.
-- Existing public SELECT/self-insert/admin-update and restrictive account/age policies remain unchanged.
-- Pause hides app presentation; it does not withdraw stored public contacts. Clear fields to withdraw links.
begin;
alter table public.sponsorships
 add column if not exists website_url text,
 add column if not exists contact_email text,
 add column if not exists contact_phone text,
 add column if not exists public_profile_id uuid;

do $$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.sponsorships'::regclass and conname='sponsorships_website_public_safe') then
  alter table public.sponsorships add constraint sponsorships_website_public_safe check (
   website_url is null or (char_length(website_url)<=2048
    and website_url ~ '^https://[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*(:[0-9]{1,5})?([/?#][^[:space:][:cntrl:]<>"\\]*)?$'
    and substring(website_url from '^https://([^/:?#]+)') like '%.%'
    and substring(website_url from '^https://([^/:?#]+)') !~* '^(0x[0-9a-f]+|[0-9]+)(\.(0x[0-9a-f]+|[0-9]+)){0,3}$'
    and substring(website_url from '^https://([^/:?#]+)') !~* '(^|\.)(localhost|local|internal|home|lan|corp|test|invalid|example|onion)$|\.home\.arpa$'
    and website_url !~* '%0[ad]'
    and case when substring(website_url from '^https://[^/:?#]+:([0-9]+)') is null then true
     when char_length(substring(website_url from '^https://[^/:?#]+:([0-9]+)'))<=5
     then substring(website_url from '^https://[^/:?#]+:([0-9]+)')::integer<=65535 else false end));
 end if;
 if not exists(select 1 from pg_constraint where conrelid='public.sponsorships'::regclass and conname='sponsorships_email_public_safe') then
  alter table public.sponsorships add constraint sponsorships_email_public_safe check (
   contact_email is null or (char_length(contact_email)<=254 and char_length(split_part(contact_email,'@',1))<=64
    and contact_email ~* '^[a-z0-9._%+-]+@[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,63}$'
    and contact_email !~ '\.\.' and contact_email !~ '(^\.|\.@)' and contact_email !~* '%0[ad]' and contact_email !~ '[[:cntrl:]]'));
 end if;
 if not exists(select 1 from pg_constraint where conrelid='public.sponsorships'::regclass and conname='sponsorships_phone_public_safe') then
  alter table public.sponsorships add constraint sponsorships_phone_public_safe check (
   contact_phone is null or (char_length(contact_phone)<=40 and contact_phone=btrim(contact_phone)
    and contact_phone ~ '^\+?[0-9(). -]+$' and contact_phone !~ '[[:cntrl:]]'
    and char_length(regexp_replace(contact_phone,'[^0-9]','','g')) between 7 and 15));
 end if;
 if not exists(select 1 from pg_constraint where conrelid='public.sponsorships'::regclass and conname='sponsorships_public_profile_fk') then
  alter table public.sponsorships add constraint sponsorships_public_profile_fk foreign key(public_profile_id) references public.profiles(id) on delete set null;
 end if;
end $$;

create schema if not exists booster_details_private;
revoke all on schema booster_details_private from public,anon,authenticated,service_role;
create or replace function booster_details_private.guard_public_details()
returns trigger language plpgsql security definer set search_path='' as $$
declare fields_changed boolean; deletion_unlink boolean:=false; mapped_user uuid;
begin
 if tg_op='INSERT' then
  fields_changed:=new.website_url is not null or new.contact_email is not null or new.contact_phone is not null or new.public_profile_id is not null;
 else
  fields_changed:=new.website_url is distinct from old.website_url or new.contact_email is distinct from old.contact_email
   or new.contact_phone is distinct from old.contact_phone or new.public_profile_id is distinct from old.public_profile_id;
  -- Referential profile deletion may unlink only this now-absent profile, preserving every other public field.
  deletion_unlink:=old.public_profile_id is not null and new.public_profile_id is null
   and new.website_url is not distinct from old.website_url and new.contact_email is not distinct from old.contact_email
   and new.contact_phone is not distinct from old.contact_phone and new.sponsor_user_id is not distinct from old.sponsor_user_id
   and (to_jsonb(new)-'public_profile_id')=(to_jsonb(old)-'public_profile_id')
   and not exists(select 1 from public.profiles p where p.id=old.public_profile_id);
 end if;
 if fields_changed and not deletion_unlink and not coalesce(public.current_user_role()='admin' or auth.role()='service_role',false) then
  raise exception 'Only an admin may publish or change public booster details.' using errcode='42501';
 end if;
 if new.public_profile_id is not null then
  select p.user_id into mapped_user from public.profiles p where p.id=new.public_profile_id;
  if not found then raise exception 'The reviewed booster profile does not exist.' using errcode='23503'; end if;
  if new.sponsor_user_id is not null and mapped_user is distinct from new.sponsor_user_id then
   raise exception 'The reviewed profile must belong to the existing sponsor account.' using errcode='23514';
  end if;
 end if;
 return new;
end $$;
revoke all on function booster_details_private.guard_public_details() from public,anon,authenticated,service_role;
drop trigger if exists sponsorships_public_details_guard on public.sponsorships;
create trigger sponsorships_public_details_guard before insert or update on public.sponsorships
 for each row execute function booster_details_private.guard_public_details();
commit;

#!/usr/bin/env node
/** VAULT-02 adversarial full-schema replay: synthetic local PostgreSQL only, no provider/hosted IO.
 * Uses the separately pinned PGlite0.5.9 runtime and Supabase stand-ins without editing old assertions.
 * Frozen baseline and migration digests verify both consolidated appends without allowing a rewritten v1 schema.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { SUPABASE_STUBS } from './supabase-stubs.mjs';
const dist=process.argv[2];
if(!dist) throw new Error('usage: node scripts/replay/vault-library-replay.mjs <PGlite0.5.9 dist>');
const {PGlite}=await import(pathToFileURL(path.join(dist,'index.js')).href);
const {pgcrypto}=await import(pathToFileURL(path.join(dist,'contrib/pgcrypto.js')).href);
const version=JSON.parse(fs.readFileSync(path.join(dist,'../package.json'),'utf8')).version;
assert.equal(version,'0.5.9','use the same pinned engine as CI');
const db=new PGlite({extensions:{pgcrypto}});
const migrationPath='supabase/migrations/20261201231000_vault_library_foundation.sql';
const baselineHash='c1748fbcd33f7b964033762b9a9269b2ce918fc6496ea115b01a629ca4f88adc';
// CONSOLIDATE-01 retains the separately reviewed earlier migration before the Vault append.
const boosterMigrationPath='supabase/migrations/20261201223040_booster_public_details.sql';
const boosterMigrationHash='f2955f2b00743f29400f3fce223b4ba1dbc4ca99071e5e8073c418e51e0e77b6';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const uuid=n=>`02000000-0000-4000-8000-${n.toString(16).padStart(12,'0')}`;
const query=async(sql,args=[]) => (await db.query(sql,args)).rows;
const rpc=async(name,args=[]) => (await query(`select public.${name}(${args.map((_,i)=>`$${i+1}`).join(',')}) as r`,args))[0].r;
const reset=()=>db.exec('reset role; reset request.jwt.claims;');
const actor=async(a,role='authenticated',extra={})=>{
 await reset();
 await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role,...(a?{sub:a.user}:{}),...extra})]);
 await db.exec(`set role ${role}`);
};
const fixtures=async(run)=>{
 await reset();
 await db.exec("select set_config('app.tapuai_privacy_write','on',false);select set_config('app.tapuai_age_write','on',false);");
 try{return await run();}finally{await db.exec("select set_config('app.tapuai_privacy_write','off',false);select set_config('app.tapuai_age_write','off',false);");}
};
let passed=0;
const check=async(name,run)=>{await run();passed++;console.log(`PASS ${name}`);};
const denied=async(work,code='42501')=>assert.rejects(work,e=>e.code===code);
const get=(a,manage=false)=>rpc('get_vault_library',[a.profile,manage]);
const unavailable=(owner)=>({owner_profile_id:owner.profile,available:false,mode:'unavailable',library:null,collections:[],creator_active:false,viewer_active:false,operating_allowed:false});
const ownerCreate=(a)=>rpc('create_vault_library',[a.profile,a.profile]);
const update=(a,s,intro='Owner-only intro',published=true)=>rpc('update_vault_library',[a.profile,a.profile,s.library.revision,intro,published]);
const collection=(a,s,id,title,audience='private',published=false,pinned=false,position=0,description='Bounded description')=>rpc('upsert_vault_collection',[a.profile,a.profile,s.library.revision,id,title,description,audience,published,pinned,position]);
const attach=(a,s,c,reel,audience='private',position=0)=>rpc('attach_vault_item',[a.profile,a.profile,s.library.revision,c,reel,audience,position]);
const remove=(a,s,kind,id)=>rpc('remove_vault_metadata',[a.profile,a.profile,s.library.revision,kind,id]);
const creator=async(a,status='active',expiry="now()+interval '1 day'",revoked=false,starts="now()-interval '1 day'")=>query(`insert into public.vault_creator_memberships(owner_profile_id,status,starts_at,expires_at,revoked_at) values($1,$2,${starts},${expiry},${revoked?'now()':'null'}) on conflict(owner_profile_id) do update set status=excluded.status,starts_at=excluded.starts_at,expires_at=excluded.expires_at,revoked_at=excluded.revoked_at`,[a.profile,status]);
const viewer=async(a,o,status='active',expiry="now()+interval '1 day'",revoked=false,starts="now()-interval '1 day'")=>query(`insert into public.vault_viewer_memberships(viewer_profile_id,owner_profile_id,status,starts_at,expires_at,revoked_at) values($1,$2,$3,${starts},${expiry},${revoked?'now()':'null'}) on conflict(viewer_profile_id,owner_profile_id) do update set status=excluded.status,starts_at=excluded.starts_at,expires_at=excluded.expires_at,revoked_at=excluded.revoked_at`,[a.profile,o.profile,status]);
async function account(n,birth=2000){
 const user=uuid(n);
 await query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3::jsonb)',[user,`synthetic-${n}@example.invalid`,JSON.stringify(birth?{birth_year:birth,birth_month:1}:{})]);
 await query("update public.profiles set full_name=$1,username=$2,account_private=false,hide_from_search=false,profile_audience=jsonb_set(profile_audience,'{photo}','\"everyone\"'),age_check_required=true where user_id=$3",[`Synthetic ${n}`,`synthetic${n}`,user]);
 return {user,profile:(await query('select id from public.profiles where user_id=$1',[user]))[0].id};
}
async function reel(n,a,protectedItem=false,player=null){
 const id=uuid(1000+n);
 await query("insert into public.reels(id,uploaded_by,video_url,title,attested_at,rights_version,is_vault_only,is_exclusive,player_id) values($1,$2,$3,$4,now(),'synthetic-rights',$5,$5,$6)",[id,a.profile,`https://media.example.invalid/${id}.mp4`,`Synthetic reel ${n}`,protectedItem,player]);
 return id;
}
// Compare every pre-existing public function/view and table grants/policies, not just named v1 examples.
const legacyCatalog=()=>query(`select 'function' as kind,p.oid::regprocedure::text as name,pg_get_functiondef(p.oid) as definition,p.proacl::text as acl
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f' and p.proname not in ('get_vault_library','create_vault_library','update_vault_library','upsert_vault_collection','attach_vault_item','remove_vault_metadata','admin_list_vault_libraries','admin_pause_vault_library')
 union all select 'view',c.relname,pg_get_viewdef(c.oid),c.relacl::text from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='v'
 union all select 'table',c.relname,c.relrowsecurity::text,c.relacl::text from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','storage') and c.relkind='r' and c.relname not like 'vault_%'
 union all select 'policy',schemaname||'.'||tablename||'.'||policyname,coalesce(qual,'')||'|'||coalesce(with_check,'')||'|'||permissive,roles::text from pg_policies where tablename not like 'vault_%'
 order by 1,2`);
let own,second,viewerOnly,creatorOnly,none,admin,teen,unknown,closed,anonymous,guardian;
let publicReel,privateReel,otherReel,playerReel,player,main,other,previewId,subscriberId,privateId;
try{
 const schema=fs.readFileSync('apps/mobile/src/backend/db/schema.sql');
 const migration=fs.readFileSync(migrationPath);
 await check('exact consolidated migration appends and frozen preexisting canonical prefix',async()=>{
  const boosterMigration=fs.readFileSync(boosterMigrationPath);
  assert.equal(sha(boosterMigration),boosterMigrationHash);
  const appends=Buffer.concat([Buffer.from('\n\n'),boosterMigration,migration]);
  assert.ok(schema.subarray(-appends.length).equals(appends));
  assert.equal(schema.length-appends.length,1881429);
  assert.equal(sha(schema.subarray(0,-appends.length)),baselineHash);
 });
 await db.exec(SUPABASE_STUBS);
 await db.exec(schema.subarray(0,-migration.length).toString());
 const before=await legacyCatalog();
 await check('migration applies twice with every legacy function/view/policy/grant unchanged',async()=>{
  await db.exec(migration.toString());assert.deepEqual(await legacyCatalog(),before);
  await db.exec(migration.toString());assert.deepEqual(await legacyCatalog(),before);
 });
 await fixtures(async()=>{
  await db.exec('alter table auth.users add column is_anonymous boolean not null default false;');
  own=await account(1);second=await account(2);viewerOnly=await account(3);creatorOnly=await account(4);none=await account(5);
  admin=await account(6);teen=await account(7,2010);unknown=await account(8,null);closed=await account(9);anonymous=await account(10);guardian=await account(11);
  await query("update public.profiles set role='admin',is_admin=true where id=$1",[admin.profile]);
  await query('update public.profiles set age_blocked_at=now() where id=$1',[closed.profile]);
  await query('update auth.users set is_anonymous=true where id=$1',[anonymous.user]);
  player=uuid(500);await query("insert into public.players(id,name,guardian_id) values($1,'Synthetic athlete',$2)",[player,guardian.profile]);
  await query("update public.profiles set player_id=$1,role='athlete',verification_status='verified' where id=$2",[player,second.profile]);
  publicReel=await reel(1,own);privateReel=await reel(2,own,true);otherReel=await reel(3,second);playerReel=await reel(4,own,false,player);
  // A confirmed tag fixture requires trusted source, not a client-admin grant.
  await query("update public.reels set tag_status='confirmed' where id=$1",[playerReel]);
 });
 await check('singleton defaults off; no billing/media readiness can be configured in foundation',async()=>{
  assert.deepEqual((await query('select * from public.vault_library_settings'))[0],{id:true,enabled:false,billing_configured:false,media_ready:false});
  await denied(query('insert into public.vault_library_settings(id) values(false)'),'23514');
  await denied(query('update public.vault_library_settings set billing_configured=true'),'23514');
  await denied(query('update public.vault_library_settings set media_ready=true'),'23514');
  await actor(own);await denied(ownerCreate(own));assert.deepEqual(await get(own),unavailable(own));await reset();
 });
 await check('all six tables RLS; clients including admin have no raw reads/writes, private helpers or service grant',async()=>{
  const tables=['vault_library_settings','vault_creator_memberships','vault_viewer_memberships','vault_libraries','vault_collections','vault_items'];
  assert.equal((await query("select count(*)::int as n from pg_class where relname=any($1::text[]) and relrowsecurity",[tables]))[0].n,6);
  for(const a of [own,admin]){
   await actor(a);
   for(const table of tables){
    for(const operation of ['select','insert','update','delete']) assert.equal((await query('select has_table_privilege(current_user,$1,$2) as ok',[`public.${table}`,operation]))[0].ok,false);
    await denied(query(`select * from public.${table}`));await denied(query(`insert into public.${table} default values`));await denied(query(`delete from public.${table}`));
   }
   await denied(query('select vault_library_private.creator_active($1)',[own.profile]));
   // PGlite session_user is postgres even after SET ROLE; assert the real API-role membership,
   // not superuser-session ability to switch roles, which an authenticated API session never has.
   assert.equal((await query("select pg_has_role('authenticated','service_role','MEMBER') as allowed"))[0].allowed,false);
  }
  await reset();
  const funcs=await query("select p.proname,p.proconfig,has_function_privilege('anon',p.oid,'execute') as anon,has_function_privilege('service_role',p.oid,'execute') as service from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='vault_library_private' or p.proname in ('get_vault_library','create_vault_library','update_vault_library','upsert_vault_collection','attach_vault_item','remove_vault_metadata','admin_list_vault_libraries','admin_pause_vault_library')");
  assert.ok(funcs.length>=16);for(const f of funcs){assert.deepEqual(f.proconfig,['search_path=""']);assert.equal(f.anon,false);assert.equal(f.service,false);}
 });
 await check('missing, claimless, unknown/under-age, anonymous JWT/record and service actor read same unavailable',async()=>{
  for(const [a,role,extra] of [[null,'anon',{}],[null,'authenticated',{}],[unknown,'authenticated',{}],[closed,'authenticated',{}],[anonymous,'authenticated',{}],[own,'authenticated',{is_anonymous:true}],[{user:uuid(999)},'authenticated',{}],[null,'service_role',{}]]){
   await actor(a,role,extra);
   if(role==='anon'||role==='service_role'){await denied(get(own));continue;}
   assert.deepEqual(await get(own,true),unavailable(own));assert.deepEqual(await get(own),unavailable(own));
   await denied(ownerCreate(own));
  }
  await reset();
 });
 await check('own manage setup is available without probing another owner or fabricating memberships',async()=>{
  await actor(own);assert.deepEqual(await get(own,true),{...unavailable(own),available:true,mode:'manage'});
  assert.deepEqual(await get(second,true),unavailable(second));
  assert.deepEqual(await get({profile:uuid(888)}),unavailable({profile:uuid(888)}));
  await reset();await creator(own);await creator(second);await creator(creatorOnly);await viewer(viewerOnly,own);await viewer(viewerOnly,second);await viewer(own,second);
  await query('update public.vault_library_settings set enabled=true');
 });
 await check('creator membership permits only exact current actor/profile, not viewer or no plan',async()=>{
  await actor(viewerOnly);await denied(ownerCreate(viewerOnly));await denied(rpc('create_vault_library',[viewerOnly.profile,own.profile]));
  await actor(none);await denied(ownerCreate(none));
  await actor(own);await denied(rpc('create_vault_library',[second.profile,own.profile]));await denied(rpc('create_vault_library',[null,own.profile]));
  main=await ownerCreate(own);assert.equal(main.library.revision,1);assert.equal(main.library.published,false);assert.equal(main.creator_active,true);assert.equal(main.viewer_active,false);assert.equal(main.operating_allowed,true);
  assert.equal((await ownerCreate(own)).library.id,main.library.id);
  await actor(second);other=await ownerCreate(second);await actor(creatorOnly);await ownerCreate(creatorOnly);
  await actor(own);
  main=await collection(own,main,null,'Preview','preview',true,false,0);previewId=main.collections[0].id;
  main=await collection(own,main,null,'Subscriber metadata','subscribers',true,false,1);subscriberId=main.collections.find(c=>c.position===1).id;
  main=await collection(own,main,null,'PRIVATE SECRET','private',true,true,2);privateId=main.collections.find(c=>c.position===2).id;
  main=await attach(own,main,previewId,publicReel,'preview',0);
  main=await attach(own,main,previewId,privateReel,'subscribers',1);
  main=await attach(own,main,subscriberId,publicReel,'subscribers',0);
  main=await attach(own,main,privateId,publicReel,'preview',0);
  main=await update(own,main,'PRIVATE INTRO SENTINEL',true);await reset();
 });
 await check('one manager pin replaces atomically, clears explicitly and rejects stale/failed retries',async()=>{
  await actor(own);main=await get(own,true);
  const original=main;
  main=await collection(own,main,previewId,'Preview','preview',true,true,0);
  assert.deepEqual(main.collections.filter(c=>c.pinned).map(c=>c.id),[previewId]);
  await denied(collection(own,original,subscriberId,'Subscriber metadata','subscribers',true,true,1),'40001');
  assert.deepEqual(await get(own,true),main);
  main=await collection(own,main,subscriberId,'Subscriber metadata','subscribers',true,true,1);
  assert.deepEqual(main.collections.filter(c=>c.pinned).map(c=>c.id),[subscriberId]);
  const beforeFailed=main;
  await denied(collection(own,main,null,'Collision','private',false,true,0),'23505');
  assert.deepEqual(await get(own,true),beforeFailed); // failed INSERT must restore the old pin too
  await reset();
  await denied(query("insert into public.vault_collections(library_id,title,audience,pinned,position) values($1,'Second raw pin','private',true,4)",[main.library.id]),'23505');
  await actor(own);main=await collection(own,main,subscriberId,'Subscriber metadata','subscribers',true,false,1);
  assert.equal(main.collections.filter(c=>c.pinned).length,0);
  main=await collection(own,main,privateId,'PRIVATE SECRET','private',true,true,2);
  await reset();
 });
 await check('view revisions zero, dense visible ranks and pinned false hide private edits and pin activity byte-for-byte',async()=>{
  await actor(own);main=await get(own,true);
  main=await collection(own,main,previewId,'Preview','preview',true,false,5);
  main=await collection(own,main,subscriberId,'Subscriber metadata','subscribers',true,false,9);
  const oldPublic=main.collections.find(c=>c.id===previewId).items.find(i=>i.reel_id===publicReel);
  main=await remove(own,main,'item',oldPublic.id);
  main=await attach(own,main,previewId,publicReel,'preview',7);
  assert.equal(main.library.revision>0,true);
  assert.equal(main.collections.find(c=>c.id===previewId).position,5);
  assert.equal(main.collections.find(c=>c.id===previewId).items.find(i=>i.reel_id===publicReel).position,7);
  const viewers=[none,viewerOnly];const snapshots=[];
  for(const a of viewers){await actor(a);const s=await get(own);
   assert.equal(s.library.revision,0);
   assert.deepEqual(s.collections.map(c=>c.position),s.collections.map((_,i)=>i));
   for(const c of s.collections){assert.equal(c.revision,0);assert.equal(c.pinned,false);
    assert.deepEqual(c.items.map(i=>i.position),c.items.map((_,i)=>i));for(const i of c.items)assert.equal(i.revision,0);}
   snapshots.push(JSON.stringify(s));
  }
  const sameView=async()=>{for(let n=0;n<viewers.length;n++){await actor(viewers[n]);assert.equal(JSON.stringify(await get(own)),snapshots[n]);}};
  await actor(own);main=await collection(own,main,privateId,'PRIVATE EDIT SENTINEL','private',true,false,2,'Private revised description');await sameView();
  await actor(own);main=await collection(own,main,previewId,'Preview','preview',true,true,5);await sameView();
  await actor(own);main=await collection(own,main,privateId,'PRIVATE EDIT SENTINEL','private',true,true,2,'Private revised description');await sameView();
  // Pinning a hidden collection atomically clears a visible manager pin, but changes no view bit/order.
  assert.equal(main.collections.find(c=>c.id===previewId).pinned,false);
  await actor(own);main=await collection(own,main,null,'SECOND PRIVATE PIN','private',true,true,3);
  const hiddenCollection=main.collections.find(c=>c.position===3).id;await sameView();
  let hiddenReel,visibleReel;await fixtures(async()=>{hiddenReel=await reel(5,own,true);visibleReel=await reel(6,own);});
  await actor(own);main=await attach(own,main,previewId,hiddenReel,'private',3);await sameView();
  const hiddenItem=main.collections.find(c=>c.id===previewId).items.find(i=>i.reel_id===hiddenReel).id;
  await actor(own);main=await remove(own,main,'item',hiddenItem);await sameView();
  await actor(own);main=await remove(own,main,'collection',hiddenCollection);await sameView();
  await actor(own);main=await update(own,main,'PRIVATE INTRO EDIT',true);await sameView();
  await actor(own);main=await collection(own,main,previewId,'Visible title changed','preview',true,false,5);
  await actor(none);assert.notEqual(JSON.stringify(await get(own)),snapshots[0]);
  await actor(own);main=await collection(own,main,previewId,'Preview','preview',true,false,5);await sameView();
  await actor(own);main=await attach(own,main,previewId,visibleReel,'preview',12);
  await actor(none);const withVisible=await get(own);assert.deepEqual(withVisible.collections[0].items.map(i=>i.position),[0,1]);assert.notEqual(JSON.stringify(withVisible),snapshots[0]);
  await actor(own);const visibleItem=main.collections.find(c=>c.id===previewId).items.find(i=>i.reel_id===visibleReel).id;
  main=await remove(own,main,'item',visibleItem);await sameView();
  await actor(own);main=await collection(own,main,previewId,'Preview','preview',true,false,0);
  main=await collection(own,main,subscriberId,'Subscriber metadata','subscribers',true,false,1);
  main=await collection(own,main,privateId,'PRIVATE SECRET','private',true,true,2);
  main=await update(own,main,'PRIVATE INTRO SENTINEL',true);await reset();
 });
 await check('operating_allowed is exact owner/adult/feature/creator/unpaused, not recovery or playback',async()=>{
  await actor(own);let s=await get(own,true);assert.equal(s.operating_allowed,true);
  await reset();await query('update public.vault_library_settings set enabled=false');
  await actor(own);s=await get(own,true);assert.equal(s.available,true);assert.equal(s.creator_active,true);assert.equal(s.operating_allowed,false);
  await reset();await query('update public.vault_library_settings set enabled=true');
  await actor(teen);assert.equal((await get(teen,true)).operating_allowed,false);
  await actor(creatorOnly);assert.equal((await get(creatorOnly,true)).operating_allowed,true);
  await reset();
 });
 await check('single library CAS rejects stale updates/attach/removal/collection before any side effect',async()=>{
  await actor(own);const beforeState=await get(own,true);const stale={...main,library:{...main.library,revision:1}};
  await denied(update(own,stale),'40001');await denied(collection(own,stale,previewId,'stale'),'40001');
  await denied(attach(own,stale,previewId,playerReel,'preview',3),'40001');await denied(remove(own,stale,'library',main.library.id),'40001');
  assert.deepEqual(await get(own,true),beforeState);await reset();
 });
 await check('no plan sees exact owner preview only; private pin cannot widen, intro not exposed',async()=>{
  await actor(none);const v=await get(own);assert.equal(v.mode,'view');assert.equal(v.creator_active,true);assert.equal(v.viewer_active,false);assert.equal(v.operating_allowed,false);
  assert.equal(v.library.intro,null);assert.deepEqual(v.collections.map(c=>c.id),[previewId]);
  assert.deepEqual(v.collections[0].items.map(i=>i.reel_id),[publicReel]);
  const text=JSON.stringify(v);for(const secret of [privateId,subscriberId,privateReel,'PRIVATE SECRET','PRIVATE INTRO SENTINEL','https://','video_url','poster','cover_path'])assert.ok(!text.includes(secret),secret);
  await reset();
 });
 await check('viewer-only plan sees exact subscribed owner; independent private/item audiences still apply',async()=>{
  await actor(viewerOnly);const v=await get(own);assert.equal(v.viewer_active,true);assert.deepEqual(new Set(v.collections.map(c=>c.id)),new Set([previewId,subscriberId]));
  assert.ok(!JSON.stringify(v).includes(privateReel));assert.ok(!JSON.stringify(v).includes(privateId));
  assert.equal(v.collections.find(c=>c.id===subscriberId).items.length,0);
  assert.deepEqual(v.collections.find(c=>c.id===previewId).items.map(i=>i.reel_id),[publicReel]);
  await denied(ownerCreate(viewerOnly));await denied(rpc('update_vault_library',[viewerOnly.profile,own.profile,main.library.revision,'bad',true]));await reset();
 });
 await check('ownership/creator plan is not a viewer subscription even to own library',async()=>{
  await actor(own);let v=await get(own);assert.equal(v.viewer_active,false);assert.deepEqual(v.collections.map(c=>c.id),[previewId]);
  await actor(creatorOnly);assert.equal((await get(own)).viewer_active,false);await reset();
  await viewer(own,own);await actor(own);v=await get(own);assert.equal(v.viewer_active,true);assert.equal(v.collections.length,2);await reset();
  await query('delete from public.vault_viewer_memberships where viewer_profile_id=$1 and owner_profile_id=$1',[own.profile]);
 });
 await check('wrong-target viewer membership does not unlock queried library; unavailable flags never reveal it',async()=>{
  await viewer(none,second);await actor(none);assert.equal((await get(own)).viewer_active,false);
  assert.deepEqual(await get(second),unavailable(second));assert.deepEqual(await get(second,true),unavailable(second));
  await reset();
 });
 await check('expired, not-started, inactive and revoked viewer memberships denied using DB time',async()=>{
  for(const [status,expiry,revoked,starts] of [['active','now()',false,"now()-interval '1 day'"],['revoked',"now()+interval '1 day'",false,"now()-interval '1 day'"],['active',"now()+interval '1 day'",true,"now()-interval '1 day'"],['inactive',"now()+interval '1 day'",false,"now()-interval '1 day'"],['active',"now()+interval '2 day'",false,"now()+interval '1 day'"]]){
   await reset();await viewer(viewerOnly,own,status,expiry,revoked,starts);await actor(viewerOnly);const v=await get(own);assert.equal(v.viewer_active,false);assert.equal(v.collections.length,1);
  }
  await reset();await viewer(viewerOnly,own);
  await denied(viewer(viewerOnly,own,'unknown'),'23514');await denied(viewer(viewerOnly,own,'active',"'infinity'::timestamptz"),'23514');await denied(creator(own,'active',"'infinity'::timestamptz"),'23514');
 });
 await check('creator expiry/revoke stops operating but preserves published eligible metadata and owner recovery',async()=>{
  for(const [status,expiry,revoked] of [['active','now()',false],['revoked',"now()+interval '1 day'",false],['active',"now()+interval '1 day'",true]]){
   await reset();await creator(own,status,expiry,revoked);await actor(viewerOnly);const viewState=await get(own);
   assert.equal(viewState.mode,'view');assert.equal(viewState.creator_active,false);assert.equal(viewState.viewer_active,true);
   assert.deepEqual(new Set(viewState.collections.map(c=>c.id)),new Set([previewId,subscriberId]));
   assert.equal(viewState.collections.find(c=>c.id===subscriberId).items.length,0);assert.ok(!JSON.stringify(viewState).includes(privateReel));
   await actor(own);const s=await get(own,true);assert.equal(s.available,true);assert.equal(s.collections.length,3);assert.equal(s.creator_active,false);assert.equal(s.operating_allowed,false);await denied(update(own,s));
  }
  await reset();await creator(own);
 });
 await check('no foreign library/reel attachment or cross-library collection update; FK guards even postgres',async()=>{
  await actor(second);other=await collection(second,other,null,'Other private','private',false,false,0);const foreignC=other.collections[0].id;
  await actor(own);main=await get(own,true);
  await denied(attach(own,main,foreignC,publicReel));await denied(attach(own,main,previewId,otherReel));
  await denied(collection(own,main,foreignC,'Cross library'));
  await reset();await denied(query('insert into public.vault_items(library_id,collection_id,reel_id,audience,position) values($1,$2,$3,\'preview\',9)',[main.library.id,foreignC,publicReel]),'23503');
 });
 await check('bounded inputs and DB slots enforce20collections×50items, null inputs fail closed',async()=>{
  await actor(own);main=await get(own,true);
  for(const args of [[null,'private',false,false,3],['x'.repeat(121),'private',false,false,3],['Title',null,false,false,3],['Title','private',null,false,3],['Title','private',false,null,3],['Title','private',false,false,20]])await denied(collection(own,main,null,...args),'22023');
  await denied(collection(own,main,null,'Title','private',false,false,3,'x'.repeat(1001)),'22023');
  await denied(update(own,main,'x'.repeat(1001)),'22023');await denied(update(own,main,null),'22023');await denied(update(own,main,'ok',null),'22023');
  await denied(attach(own,main,previewId,playerReel,'preview',50),'22023');await denied(attach(own,main,previewId,playerReel,null,2),'22023');
  await reset();
  await denied(query("insert into public.vault_collections(library_id,title,position) values($1,'out of bounds',20)",[main.library.id]),'23514');
  await denied(query("insert into public.vault_items(library_id,collection_id,reel_id,position) values($1,$2,$3,50)",[main.library.id,previewId,playerReel]),'23514');
 });
 await check('current public reel becoming removed/flagged/protected is omitted even from active subscriber',async()=>{
  for(const col of ['is_removed','is_flagged','is_vault_only','is_exclusive']){
   await fixtures(()=>query(`update public.reels set ${col}=true where id=$1`,[publicReel]));
   await actor(viewerOnly);let v=await get(own);assert.ok(!JSON.stringify(v).includes(publicReel));
   await actor(own);main=await get(own,true);assert.ok(JSON.stringify(main).includes(publicReel));
   if(col==='is_removed'||col==='is_flagged')await denied(attach(own,main,previewId,publicReel,'preview',3));
   await fixtures(()=>query(`update public.reels set ${col}=false where id=$1`,[publicReel]));
  }
 });
 await check('withdrawn rights/media/current ownership also suppress IDs and titles, not a DTO signing path',async()=>{
  for(const [col,value,restore] of [['rights_version','', 'synthetic-rights'],['video_url','',`https://media.example.invalid/${publicReel}.mp4`],['uploaded_by',second.profile,own.profile]]){
   await fixtures(()=>query(`update public.reels set ${col}=$1 where id=$2`,[value,publicReel]));
   await actor(viewerOnly);assert.ok(!JSON.stringify(await get(own)).includes(publicReel));
   if(col==='uploaded_by'){await actor(own);assert.ok(!JSON.stringify(await get(own,true)).includes(publicReel));}
   await fixtures(()=>query(`update public.reels set ${col}=$1 where id=$2`,[restore,publicReel]));
  }
 });
 await check('private/hidden/photo-private owner and bilateral blocks yield missing-equivalent result',async()=>{
  for(const [column,value,restore] of [['account_private',true,false],['hide_from_search',true,false],['profile_audience',JSON.stringify({photo:'only_me'}),null]]){
   await fixtures(()=>query(`update public.profiles set ${column}=$1 where id=$2`,[value,own.profile]));
   await actor(viewerOnly);assert.deepEqual(await get(own),unavailable(own));
   await fixtures(()=>query(`update public.profiles set ${column}=${column==='profile_audience'?"jsonb_set(profile_audience,'{photo}','\"everyone\"')":'$1'} where id=${column==='profile_audience'?'$1':'$2'}`,column==='profile_audience'?[own.profile]:[restore,own.profile]));
  }
  for(const [a,b] of [[own,viewerOnly],[viewerOnly,own],[own,admin],[own,guardian]]){
   await fixtures(()=>query('insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)',[a.profile,b.profile]));await actor(b);assert.deepEqual(await get(a),unavailable(a));
   await fixtures(()=>query('delete from public.user_blocks where blocker_id=$1 and blocked_id=$2',[a.profile,b.profile]));
  }
 });
 await check('tagged-athlete current private/block/rejected/duplicate identity suppresses referenced content',async()=>{
  await actor(own);main=await get(own,true);main=await attach(own,main,previewId,playerReel,'preview',2);
  await actor(viewerOnly);assert.ok(JSON.stringify(await get(own)).includes(playerReel));
  await fixtures(()=>query('update public.profiles set account_private=true where id=$1',[second.profile]));
  await actor(viewerOnly);assert.ok(!JSON.stringify(await get(own)).includes(playerReel));
  await fixtures(()=>query('update public.profiles set account_private=false where id=$1',[second.profile]));
  await fixtures(()=>query('insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)',[viewerOnly.profile,second.profile]));
  await actor(viewerOnly);assert.ok(!JSON.stringify(await get(own)).includes(playerReel));
  await fixtures(()=>query('delete from public.user_blocks where blocker_id=$1 and blocked_id=$2',[viewerOnly.profile,second.profile]));
  await fixtures(()=>query("update public.reels set tag_status='rejected' where id=$1",[playerReel]));
  await actor(viewerOnly);assert.ok(!JSON.stringify(await get(own)).includes(playerReel));
  await fixtures(()=>query("update public.reels set tag_status='confirmed' where id=$1",[playerReel]));
  await fixtures(()=>query('update public.profiles set player_id=$1 where id=$2',[player,none.profile]));
  await actor(viewerOnly);assert.ok(!JSON.stringify(await get(own)).includes(playerReel));
  await fixtures(()=>query('update public.profiles set player_id=null where id=$1',[none.profile]));
  await actor(viewerOnly);assert.ok(JSON.stringify(await get(own)).includes(playerReel));
 });
 await check('known-age teen can read public preview, unknown cannot operate; no new minor paid creator authority',async()=>{
  await actor(teen);assert.equal((await get(own)).mode,'view');
  await reset();await creator(teen);await actor(teen);await denied(ownerCreate(teen));
  await actor(unknown);assert.deepEqual(await get(own),unavailable(own));
  await fixtures(()=>query('update public.profiles set birth_year=null,birth_month=null,age_check_required=true where id=$1',[own.profile]));
  await actor(viewerOnly);assert.deepEqual(await get(own),unavailable(own));
  await fixtures(()=>query('update public.profiles set birth_year=2000,birth_month=1 where id=$1',[own.profile]));
 });
 await check('teen owner requires current guardian public-profile consent, not a membership bypass',async()=>{
  await fixtures(()=>query('update public.profiles set birth_year=2010,birth_month=1,account_private=false where id=$1',[own.profile]));
  await actor(viewerOnly);assert.deepEqual(await get(own),unavailable(own));
  const linkId=uuid(901),consentId=uuid(902);
  await fixtures(async()=>{
   await query("insert into public.guardian_links(id,minor_id,guardian_id,source,confirmed_at) values($1,$2,$3,'invite',now())",[linkId,own.profile,guardian.profile]);
   await query("insert into public.guardian_consents(id,link_id,minor_id,guardian_id,form_version,form_sha256,signer_name,relationship,allows_donations,allows_public_profile) values($1,$2,$3,$4,public.guardian_consent_form_version(),public.guardian_consent_form_sha256(),'Synthetic Guardian','parent',false,true)",[consentId,linkId,own.profile,guardian.profile]);
   await query("update public.profiles set account_private=false,profile_audience=jsonb_set(profile_audience,'{photo}','\"everyone\"') where id=$1",[own.profile]);
  });
  await actor(viewerOnly);assert.equal((await get(own)).mode,'view');
  await actor(guardian);assert.deepEqual(await get(own,true),unavailable(own));
  await fixtures(()=>query('update public.guardian_consents set revoked_at=now() where id=$1',[consentId]));
  await actor(viewerOnly);assert.deepEqual(await get(own),unavailable(own));
  await fixtures(()=>query('update public.profiles set birth_year=2000,birth_month=1,account_private=false,profile_audience=jsonb_set(profile_audience,\'{photo}\',\'"everyone"\') where id=$1',[own.profile]));
 });
 await check('admin bounded review/pause is exact-actor only, not grant/resume/activation',async()=>{
  await actor(none);await denied(rpc('admin_list_vault_libraries',[none.profile,30,null]));
  await actor(admin);await denied(rpc('admin_list_vault_libraries',[own.profile,30,null]));
  await denied(rpc('admin_list_vault_libraries',[admin.profile,51,null]),'22023');
  const list=await rpc('admin_list_vault_libraries',[admin.profile,1,null]);assert.equal(list.libraries.length,1);assert.ok(list.next_owner_profile_id);
  const next=await rpc('admin_list_vault_libraries',[admin.profile,50,list.next_owner_profile_id]);assert.ok(!next.libraries.some(l=>l.owner_profile_id===list.libraries[0].owner_profile_id));assert.equal(list.billing_configured,false);assert.equal(list.media_ready,false);
  const text=JSON.stringify(list);for(const bad of ['https://','receipt','user_id','expires_at','reel_id','PRIVATE INTRO'])assert.ok(!text.includes(bad));
  await reset();await query('update public.vault_library_settings set enabled=false');await actor(admin);
  const state=await rpc('admin_list_vault_libraries',[admin.profile,30,null]);const row=state.libraries.find(l=>l.owner_profile_id===own.profile);
  await denied(rpc('admin_pause_vault_library',[admin.profile,own.profile,row.revision,'x']),'22023');
  await denied(rpc('admin_pause_vault_library',[admin.profile,own.profile,row.revision,'x'.repeat(161)]),'22023');
  await denied(rpc('admin_pause_vault_library',[admin.profile,own.profile,1,'Review hold']),'40001');
  const result=await rpc('admin_pause_vault_library',[admin.profile,own.profile,row.revision,'Review hold']);assert.equal(result.paused,true);assert.equal(result.revision,row.revision+1);
  await denied(query('update public.vault_libraries set paused=false'));await denied(query('update public.vault_library_settings set enabled=true'));
  await reset();const stored=(await query('select paused_by,pause_reason,paused_at from public.vault_libraries where owner_profile_id=$1',[own.profile]))[0];assert.equal(stored.paused_by,admin.profile);assert.equal(stored.pause_reason,'Review hold');assert.ok(stored.paused_at);
 });
 await check('feature off/pause preserves metadata; only owner remove/unpublish recovery after creator lapse',async()=>{
  await actor(viewerOnly);assert.deepEqual(await get(own),unavailable(own));
  await actor(own);main=await get(own,true);assert.equal(main.library.paused,true);assert.equal(main.collections.length,3);assert.equal(main.operating_allowed,false);await denied(update(own,main));
  await reset();await creator(own,'expired','now()');await actor(own);main=await get(own,true);
  const item=main.collections.find(c=>c.id===previewId).items.find(i=>i.reel_id===privateReel);
  main=await remove(own,main,'item',item.id);assert.ok(!JSON.stringify(main).includes(privateReel));
  main=await remove(own,main,'collection',privateId);assert.equal(main.collections.length,2);
  main=await remove(own,main,'library',main.library.id);assert.equal(main.library.published,false);assert.equal(main.library.paused,true);
  await denied(remove(own,main,'resume',main.library.id),'22023');
  await actor(admin);await denied(rpc('remove_vault_metadata',[admin.profile,own.profile,main.library.revision,'library',main.library.id]));await reset();
 });
 await check('every mutation rejects delayed/wrong actor and wrong owner without changing owned state',async()=>{
  await actor(own);const s=await get(own,true);
  const calls=[
   ['update_vault_library',[second.profile,own.profile,s.library.revision,'bad',true]],
   ['upsert_vault_collection',[second.profile,own.profile,s.library.revision,previewId,'bad','','preview',true,false,0]],
   ['attach_vault_item',[second.profile,own.profile,s.library.revision,previewId,publicReel,'preview',4]],
   ['remove_vault_metadata',[second.profile,own.profile,s.library.revision,'library',s.library.id]],
   ['update_vault_library',[own.profile,second.profile,s.library.revision,'bad',true]],
   ['remove_vault_metadata',[own.profile,second.profile,s.library.revision,'library',s.library.id]]
  ];
  for(const [name,args] of calls)await denied(rpc(name,args));
  assert.deepEqual(await get(own,true),s);await reset();
 });
 await check('actual20collection/50item ceilings, code-point bounds and identical child CAS revisions',async()=>{
  await query('update public.vault_library_settings set enabled=true');
  await actor(creatorOnly);let cap=await get(creatorOnly,true);
  const exactTitle='😀'.repeat(120),exactDescription='d'.repeat(1000);
  cap=await collection(creatorOnly,cap,null,exactTitle,'private',false,false,0,exactDescription);
  const capCollection=cap.collections[0].id;assert.equal(Array.from(cap.collections[0].title).length,120);
  for(let position=1;position<20;position++)cap=await collection(creatorOnly,cap,null,`Collection ${position}`,'private',false,false,position);
  assert.equal(cap.collections.length,20);
  await denied(collection(creatorOnly,cap,null,'Over cap','private',false,false,19),'23505');
  await denied(collection(creatorOnly,cap,null,'Over cap','private',false,false,20),'22023');
  await denied(collection(creatorOnly,cap,capCollection,'😀'.repeat(121),'private',false,false,0),'22023');
  const capReels=[];await fixtures(async()=>{for(let n=0;n<50;n++)capReels.push(await reel(100+n,creatorOnly));});
  await actor(creatorOnly);
  for(let position=0;position<50;position++)cap=await attach(creatorOnly,cap,capCollection,capReels[position],'private',position);
  assert.equal(cap.collections.find(c=>c.id===capCollection).items.length,50);
  await denied(attach(creatorOnly,cap,capCollection,capReels[0],'private',50),'22023');
  await denied(attach(creatorOnly,cap,capCollection,capReels[0],'private',0),'23505');
  for(const c of cap.collections){assert.equal(c.revision,cap.library.revision);for(const i of c.items)assert.equal(i.revision,cap.library.revision);}
  await reset();
 });
 await check('legacy one-time v1 subscriptions, feed/Storage/toggle functions and existing grants stay unchanged',async()=>{
  assert.deepEqual(await legacyCatalog(),before);
  await query("insert into public.subscriptions(subscriber_id,athlete_id,status) values($1,$2,'active')",[viewerOnly.user,player]);
  const old=(await query('select * from public.subscriptions where subscriber_id=$1 and athlete_id=$2',[viewerOnly.user,player]))[0];
  await actor(viewerOnly);assert.deepEqual(await get(own),unavailable(own));await reset();
  assert.deepEqual((await query('select * from public.subscriptions where id=$1',[old.id]))[0],old);
  await db.exec(migration.toString());assert.deepEqual(await legacyCatalog(),before);
  assert.deepEqual((await query('select * from public.subscriptions where id=$1',[old.id]))[0],old);
  assert.equal((await query('select paused,published from public.vault_libraries where owner_profile_id=$1',[own.profile]))[0].paused,true);
 });
 console.log(JSON.stringify({passed,engine:`PGlite${version}`,migration_sha256:sha(migration),canonical_sha256:sha(schema),prefix_sha256:baselineHash,hosted:false}));
}catch(error){
 console.error(`FAIL after ${passed} checks: ${error.message}; SQLSTATE=${error.code??'n/a'}`);
 if(error.detail)console.error(`DETAIL ${error.detail}`);
 process.exitCode=1;
}finally{await db.close();}

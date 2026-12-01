#!/usr/bin/env node
/** Full canonical-schema account Crew replay. Synthetic local actors/media only; no hosted requests. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SUPABASE_STUBS } from './supabase-stubs.mjs';
const dist=process.argv[2];
if(!dist) throw new Error('usage: node scripts/replay/profile-account-crew.mjs <pglite dist>');
const {PGlite}=await import(pathToFileURL(path.join(dist,'index.js')).href);
const {pgcrypto}=await import(pathToFileURL(path.join(dist,'contrib/pgcrypto.js')).href);
const db=new PGlite({extensions:{pgcrypto}});
const migrationPath='supabase/migrations/20261201160120_profile_account_crew.sql';
const uuid=n=>`20000000-0000-4000-8000-${n.toString(16).padStart(12,'0')}`;
const query=async(sql,args=[]) => (await db.query(sql,args)).rows;
const actor=async(user,role='authenticated',extra={})=>{
 await db.exec('reset role; reset request.jwt.claims;');
 await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role,...(user?{sub:user}:{}),...extra})]);
 await db.exec(`set role ${role}`);
};
const reset=()=>db.exec('reset role; reset request.jwt.claims;');
const fixtures=async(run)=>{
 await reset();
 await db.exec("select set_config('app.tapuai_privacy_write','on',false);select set_config('app.tapuai_age_write','on',false);");
 try{return await run();}finally{await db.exec("select set_config('app.tapuai_privacy_write','off',false);select set_config('app.tapuai_age_write','off',false);");}
};
const summary=async(id)=>(await query('select public.get_profile_follow_summary($1) as r',[id]))[0].r;
const follow=async(id,desired=true)=>(await query('select public.set_profile_follow($1,$2) as r',[id,desired]))[0].r;
const directory=async(id,player=null,way='followers',search='',offset=0,size=30)=>(await query('select public.get_profile_crew_directory($1,$2,$3,$4,$5,$6) as r',[id,player,way,search,offset,size]))[0].r;
const feed=async(ids)=>(await query('select public.get_my_crew_feed_reel_ids($1) as id',[ids])).map(r=>r.id);
const audience=JSON.stringify({photo:'everyone',crew:'everyone',friends_list:'everyone'});
let passed=0;
const check=async(name,run)=>{await run();passed++;console.log(`PASS ${name}`);};
async function account(n,name,player=null,privateAccount=false,hidden=false){
 const user=uuid(n);
 await db.query("insert into auth.users(id,email,raw_user_meta_data) values($1,$2,'{\"birth_year\":2000,\"birth_month\":1}'::jsonb)",[user,`account-${n}@example.invalid`]);
 await db.query('update public.profiles set full_name=$1,username=$2,player_id=$3,role=$4,account_private=$5,hide_from_search=$6,profile_audience=$7::jsonb where user_id=$8',[name,`handle${n}`,player,player?'athlete':'fan',privateAccount,hidden,audience,user]);
 return {user,profile:(await query('select id from public.profiles where user_id=$1',[user]))[0].id,player};
}
try{
 await db.exec(SUPABASE_STUBS);
 const schema=fs.readFileSync('apps/mobile/src/backend/db/schema.sql','utf8');
 const migration=fs.readFileSync(migrationPath,'utf8');
 assert.ok(schema.endsWith(migration),'canonical exact append required');
 await db.exec(schema.slice(0,-migration.length));
 await check('migration applies twice and canonical exact append preserves prior source',async()=>{await db.exec(migration);await db.exec(migration);});
 const player=uuid(500),roster=uuid(501),laterPlayer=uuid(502);
 let own,fan,athlete,priv,hidden,blocked,other,later,admin;
 await fixtures(async()=>{
  await db.query("insert into public.players(id,name) values($1,'Athlete Name'),($2,'Roster Name'),($3,'Later Name')",[player,roster,laterPlayer]);
  own=await account(1,'Own Fan');fan=await account(2,'Public Fan');athlete=await account(3,'Athlete Name',player);
  priv=await account(4,'Private Fan',null,true);hidden=await account(5,'Hidden Fan',null,false,true);
  blocked=await account(6,'Blocked Fan');other=await account(7,'Other Fan');later=await account(8,'Later Fan');admin=await account(9,'Admin');
  await db.query("update public.profiles set role='admin',is_admin=true where id=$1",[admin.profile]);
 });
 await check('raw graph is not an app API; only checked RPCs are app-callable',async()=>{
  await actor(own.user);
  for(const sql of ['select * from public.account_follows','insert into public.account_follows(follower_profile_id,target_profile_id) values($1,$2)','delete from public.account_follows'])
   await assert.rejects(db.query(sql,sql.includes('$1')?[own.profile,fan.profile]:[]),e=>e.code==='42501');
  await assert.rejects(db.query('select profile_crew_private.member_visible($1)',[fan.profile]),e=>e.code==='42501');
  await reset();
  const grants=(await query("select has_table_privilege('authenticated','public.account_follows','select') as app,has_table_privilege('service_role','public.account_follows','select') as service"))[0];
  assert.deepEqual(grants,{app:false,service:true});
  assert.equal((await query("select relrowsecurity from pg_class where oid='public.account_follows'::regclass"))[0].relrowsecurity,true);
  assert.equal((await query("select permissive from pg_policies where schemaname='public' and tablename='account_follows' and policyname='Closed accounts'"))[0].permissive,'RESTRICTIVE');
  await actor(null,'service_role');
  await db.query('insert into public.account_follows(follower_profile_id,target_profile_id) values($1,$2)',[other.profile,fan.profile]);
  await assert.rejects(db.query('insert into public.account_follows(follower_profile_id,target_profile_id) values($1,$1)',[other.profile]),e=>e.code==='23514');
  await db.query('delete from public.account_follows where follower_profile_id=$1',[other.profile]);await reset();
 });
 await check('guest, claimless authenticated, anonymous and service-without-actor cannot call app graph RPCs',async()=>{
  for(const [user,role,extra] of [[null,'anon',{}],[null,'authenticated',{}],[own.user,'authenticated',{is_anonymous:true}],[null,'service_role',{}]]){
   await actor(user,role,extra);
   for(const work of [()=>summary(fan.profile),()=>follow(fan.profile),()=>directory(fan.profile),()=>feed([])]) await assert.rejects(work(),e=>e.code==='42501');
  }
  await reset();
 });
 await check('a fan follows another fan idempotently with real directory/counts and no friendship side effect',async()=>{
  await actor(own.user);let s=await follow(fan.profile);assert.equal(s.following,true);assert.equal(s.followers_count,1);
  assert.equal((await follow(fan.profile)).followers_count,1);
  assert.deepEqual((await directory(own.profile,null,'following')).rows.map(r=>r.profile_id),[fan.profile]);
  assert.deepEqual((await directory(fan.profile)).rows.map(r=>r.profile_id),[own.profile]);
  await reset();assert.equal((await query('select count(*)::int as n from public.account_follows')).at(0).n,1);
  assert.equal((await query('select count(*)::int as n from public.friendships')).at(0).n,0);
 });
 await check('summary/directory never return auth IDs, emails, or raw private graph columns',async()=>{
  await actor(own.user);
  const result=await directory(fan.profile);assert.deepEqual(Object.keys(result.rows[0]).sort(),['avatar_url','name','player_id','profile_id','username']);
  assert.ok(!JSON.stringify(result).includes(own.user));assert.ok(!JSON.stringify(result).includes('example.invalid'));
  assert.deepEqual(Object.keys(await summary(fan.profile)).sort(),['status','followers_count','following_count','following','followers_capped','following_capped'].sort());await reset();
 });
 await check('claimed athlete writes stay in legacy crew_follows and preserve old control responses',async()=>{
  await actor(own.user);assert.equal((await follow(athlete.profile)).following,true);await reset();
  assert.equal((await query('select count(*)::int as n from public.crew_follows where follower_id=$1 and athlete_id=$2',[own.user,player]))[0].n,1);
  assert.equal((await query('select count(*)::int as n from public.account_follows where target_profile_id=$1',[athlete.profile]))[0].n,0);
  await actor(own.user);const old=(await query('select public.toggle_crew_follow($1,true) as r',[player]))[0].r;
  assert.equal(old.following,true);assert.ok('crew_count' in old);await reset();
 });
 await check('own fan Following includes real fan accounts and claimed/unclaimed athlete rows',async()=>{
  await fixtures(()=>db.query('insert into public.crew_follows(follower_id,athlete_id) values($1,$2)',[own.user,roster]));
  await actor(own.user);const result=await directory(own.profile,null,'following');
  assert.deepEqual(new Set(result.rows.map(r=>r.profile_id??r.player_id)),new Set([fan.profile,athlete.profile,roster]));
  assert.equal((await summary(own.profile)).following_count,3);
  assert.deepEqual((await directory(null,roster)).rows.map(r=>r.profile_id),[own.profile]);
  assert.deepEqual((await directory(null,roster,'following')).rows,[]);await reset();
 });
 await check('hidden, self, missing and null follow inputs fail closed',async()=>{
  await actor(own.user);
  for(const id of [hidden.profile])await assert.rejects(follow(id),e=>e.code==='42501');
  await assert.rejects(follow(own.profile),e=>e.code==='22023');await assert.rejects(follow(uuid(9999)),e=>e.code==='22023');
  await assert.rejects(follow(null),e=>e.code==='22023');await assert.rejects(follow(fan.profile,null),e=>e.code==='22023');
  assert.equal((await summary(priv.profile)).status,'ready');assert.equal((await summary(uuid(9999))).status,'unavailable');await reset();
 });
 await check('private basic-profile subscriptions do not grant friendship or private list access',async()=>{
  await actor(own.user);const s=await follow(priv.profile);assert.equal(s.following,true);assert.equal(s.followers_count,null);assert.equal(s.following_count,null);
  assert.equal((await directory(priv.profile)).status,'private');await reset();
  assert.equal((await query('select count(*)::int as n from public.friendships'))[0].n,0);
  await actor(own.user);assert.equal((await follow(priv.profile,false)).following,false);await reset();
 });
 await check('existing friendship admits a private account without changing its privacy',async()=>{
  await fixtures(()=>db.query("insert into public.friendships(requester_id,addressee_id,status) values($1,$2,'accepted')",[own.profile,priv.profile]));
  await actor(own.user);assert.equal((await follow(priv.profile)).following,true);await reset();
  assert.equal((await query('select account_private from public.profiles where id=$1',[priv.profile]))[0].account_private,true);
 });
 await check('private member and hidden identity filters apply before directory search/count',async()=>{
  await fixtures(()=>db.query('insert into public.account_follows(follower_profile_id,target_profile_id) values($1,$4),($2,$4),($3,$4)',[priv.profile,hidden.profile,blocked.profile,fan.profile]));
  await actor(other.user);const s=await summary(fan.profile);assert.equal(s.followers_count,2);
  assert.equal((await directory(fan.profile,null,'followers','handle4')).rows.length,0);
  assert.equal((await directory(fan.profile,null,'followers','handle5')).rows.length,0);await reset();
 });
 await check('member avatar privacy and wholly blank names stay filtered without private fallbacks',async()=>{
  await fixtures(()=>db.query("update public.profiles set avatar_url='https://image.invalid/private.jpg',profile_audience=jsonb_set(profile_audience,'{photo}','\"only_me\"') where id=$1",[own.profile]));
  await actor(other.user);assert.equal((await directory(fan.profile)).rows.find(r=>r.profile_id===own.profile).avatar_url,null);await reset();
  await fixtures(()=>db.query("update public.profiles set full_name=' ',username='',player_id='20000000-0000-4000-8000-0000000001f5' where id=$1",[blocked.profile]));
  await actor(other.user);assert.equal((await directory(fan.profile)).rows.some(r=>r.profile_id===blocked.profile),false);await reset();
  await fixtures(()=>db.query('update public.profiles set full_name=$1,username=$2,player_id=null where id=$3',['Blocked Fan','handle6',blocked.profile]));
 });
 await check('tab audiences hide only their own counts; an own follow relation remains available',async()=>{
  await fixtures(()=>db.query("update public.profiles set profile_audience=jsonb_set(profile_audience,'{friends_list}','\"only_me\"') where id=$1",[fan.profile]));
  await actor(own.user);let s=await summary(fan.profile);assert.equal(s.followers_count,3);assert.equal(s.following_count,null);assert.equal(s.following_capped,false);assert.equal(s.following,true);
  assert.equal((await directory(fan.profile,null,'following')).status,'private');await reset();
  await fixtures(()=>db.query("update public.profiles set profile_audience=jsonb_set($1::jsonb,'{crew}','\"only_me\"') where id=$2",[audience,fan.profile]));
  await actor(own.user);s=await summary(fan.profile);assert.equal(s.followers_count,null);assert.equal(s.following_count,0);await reset();
  await actor(fan.user);assert.equal((await summary(fan.profile)).followers_count,2);await reset();
  await fixtures(()=>db.query('update public.profiles set profile_audience=$1::jsonb where id=$2',[audience,fan.profile]));
 });
 await check('bilateral blocks deny interaction even for admin/guardian priority and remove member rows',async()=>{
  await fixtures(()=>db.query('insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)',[fan.profile,own.profile]));
  await actor(own.user);await assert.rejects(follow(fan.profile),e=>e.code==='42501');assert.equal((await summary(fan.profile)).status,'private');assert.equal((await directory(fan.profile)).status,'private');await reset();
  await actor(other.user);assert.equal((await directory(fan.profile)).rows.some(r=>r.profile_id===own.profile),false);await reset();
  await fixtures(()=>db.query('insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)',[fan.profile,admin.profile]));
  await actor(admin.user);await assert.rejects(follow(fan.profile),e=>e.code==='42501');await reset();
  await fixtures(async()=>{await db.query('update public.players set guardian_id=$1 where id=$2',[own.profile,player]);await db.query('insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)',[athlete.profile,own.profile]);});
  await actor(own.user);await assert.rejects(follow(athlete.profile),e=>e.code==='42501');await reset();
  await fixtures(()=>db.exec('delete from public.user_blocks'));
 });
 await check('unfollow is idempotent and succeeds without disclosing a newly inaccessible target',async()=>{
  await fixtures(()=>db.query('update public.profiles set account_private=true,hide_from_search=true where id=$1',[fan.profile]));
  await actor(own.user);const result=await follow(fan.profile,false);assert.deepEqual(result,{status:'ready',followers_count:null,following_count:null,following:false,followers_capped:false,following_capped:false});
  assert.deepEqual(await follow(fan.profile,false),result);assert.deepEqual(await follow(uuid(9999),false),result);await reset();
  await fixtures(()=>db.query('update public.profiles set account_private=false,hide_from_search=false where id=$1',[fan.profile]));
 });
 await check('closed actors/members and persisted anonymous Auth accounts cannot gain interactions',async()=>{
  await fixtures(()=>db.query('update public.profiles set age_blocked_at=now() where id=$1',[own.profile]));
  await actor(own.user);for(const work of [()=>follow(fan.profile),()=>summary(own.profile),()=>directory(own.profile),()=>feed([])])await assert.rejects(work(),e=>e.code==='42501');await reset();
  await fixtures(async()=>{await db.query('update public.profiles set age_blocked_at=null where id=$1',[own.profile]);await db.query('update public.profiles set age_blocked_at=now() where id=$1',[fan.profile]);});
  await actor(own.user);await assert.rejects(follow(fan.profile),e=>e.code==='42501');await reset();
  await fixtures(()=>db.query('update public.profiles set age_blocked_at=null where id=$1',[fan.profile]));
  await db.exec('alter table auth.users add column if not exists is_anonymous boolean default false');
  await db.query('update auth.users set is_anonymous=true where id=$1',[own.user]);await actor(own.user);await assert.rejects(follow(fan.profile),e=>e.code==='42501');await reset();
  await db.query('update auth.users set is_anonymous=false where id=$1',[own.user]);
 });
 await check('later-claimed direct edges merge with legacy duplicates and unfollow removes both sources',async()=>{
  await actor(own.user);await follow(later.profile);await reset();
  await fixtures(async()=>{await db.query("update public.profiles set player_id=$1,role='athlete' where id=$2",[laterPlayer,later.profile]);await db.query('insert into public.crew_follows(follower_id,athlete_id) values($1,$2)',[own.user,laterPlayer]);});
  await actor(own.user);assert.equal((await directory(later.profile)).rows.filter(r=>r.profile_id===own.profile).length,1);
  assert.equal((await directory(own.profile,null,'following')).rows.filter(r=>r.profile_id===later.profile).length,1);
  assert.equal((await summary(later.profile)).followers_count,1);assert.equal((await follow(later.profile,false)).following,false);await reset();
  assert.equal((await query('select count(*)::int as n from public.account_follows where target_profile_id=$1',[later.profile]))[0].n,0);
  assert.equal((await query('select count(*)::int as n from public.crew_follows where athlete_id=$1',[laterPlayer]))[0].n,0);
 });
 await check('explicit legacy athlete unfollow removes a later-claimed account-only edge',async()=>{
  await fixtures(()=>db.query('insert into public.account_follows(follower_profile_id,target_profile_id) values($1,$2)',[own.profile,later.profile]));
  await actor(own.user);assert.equal((await summary(later.profile)).following,true);
  assert.equal((await query('select public.toggle_crew_follow($1,false) as r',[laterPlayer]))[0].r.following,false);
  assert.equal((await summary(later.profile)).following,false);await reset();
 });
 await check('ambiguous links/mismatched targets do not guess account identities',async()=>{
  let duplicate;await fixtures(async()=>{duplicate=await account(10,'Duplicate',player);});
  await actor(own.user);assert.equal((await summary(athlete.profile)).status,'unavailable');
  assert.equal((await directory(athlete.profile)).status,'unavailable');assert.equal((await directory(null,player)).status,'unavailable');
  assert.equal((await directory(own.profile,player)).status,'unavailable');await assert.rejects(follow(athlete.profile),e=>['42501','22023'].includes(e.code));await reset();
  await fixtures(()=>db.query('update public.profiles set player_id=null where id=$1',[duplicate.profile]));
 });
 await check('literal search, offset ceilings, page-size cap and stable ordering preserve directory bounds',async()=>{
  await actor(own.user);await follow(fan.profile);let result=await directory(fan.profile,null,'followers','%',0,500);assert.deepEqual(result.rows,[]);
  assert.deepEqual((await directory(fan.profile,null,'followers','_',0,30)).rows,[]);
  assert.equal((await directory(fan.profile,null,'followers','',5001,30)).status,'unavailable');
  assert.equal((await directory(fan.profile,null,'followers','',-1,30)).status,'unavailable');
  assert.equal((await directory(fan.profile,null,'followers','',5000,30)).has_more,false);
  await assert.rejects(directory(fan.profile,null,'unknown'),e=>e.code==='22023');await reset();
 });
 await check('visible candidate feed matches actual followed uploader, never another account tagging an athlete',async()=>{
  const ownReel=uuid(700),fanReel=uuid(701),athleteReel=uuid(702),otherTag=uuid(703),vault=uuid(704),flagged=uuid(705),removed=uuid(706),photo=uuid(707),reported=uuid(708);
  await fixtures(async()=>{
   const putReel=(id,uploader,playerId=null,extra={})=>db.query("insert into public.reels(id,uploaded_by,player_id,video_url,title,tag_status,is_vault_only,is_flagged,is_removed,reported_by,media_type,photo_count) values($1,$2,$3,$4,'synthetic', $5,$6,$7,$8,$9,$10,$11)",[id,uploader,playerId,extra.url??'https://video.invalid/mock.mp4',playerId?'confirmed':'pending',extra.vault??false,extra.flagged??false,extra.removed??false,extra.reported??[],extra.media??'video',extra.count??0]);
   await putReel(ownReel,own.profile);await putReel(fanReel,fan.profile);await putReel(athleteReel,athlete.profile,player);
   await putReel(otherTag,other.profile,player);await putReel(vault,fan.profile,null,{vault:true});
   await putReel(flagged,fan.profile,null,{flagged:true});await putReel(removed,fan.profile,null,{removed:true});
   await putReel(photo,fan.profile,null,{media:'photo_story',count:1,url:''});await db.query("insert into public.reel_photos(reel_id,position,image_path) values($1,0,'https://image.invalid/mock.jpg')",[photo]);await db.query('update public.reels set photo_count=1 where id=$1',[photo]);
   await putReel(reported,fan.profile,null,{reported:[own.user]});
  });
  await actor(own.user);const candidates=[ownReel,fanReel,athleteReel,otherTag,vault,flagged,removed,photo,reported];
  assert.deepEqual(new Set(await feed(candidates)),new Set([fanReel,athleteReel,photo]));
  assert.deepEqual(await feed([fanReel,fanReel]),[fanReel]);assert.deepEqual(await feed([]),[]);assert.deepEqual(await feed(null),[]);
  await assert.rejects(feed(Array.from({length:201},()=>fanReel)),e=>e.code==='22023');
  await assert.rejects(feed([[fanReel]]),e=>e.code==='22023');
  await assert.rejects(db.query(`select public.get_my_crew_feed_reel_ids('[0:0]={${fanReel}}'::uuid[])`),e=>e.code==='22023');
  assert.deepEqual(await feed([uuid(9999)]),[]);await reset();
  await fixtures(()=>db.query('insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)',[fan.profile,own.profile]));
  await actor(own.user);assert.deepEqual(await feed([fanReel,photo]),[]);await reset();await fixtures(()=>db.exec('delete from public.user_blocks'));
 });
 await check('private subscriptions include only public or entitled media, never a masked Vault candidate',async()=>{
  const publicPost=uuid(709),maskedPost=uuid(710);
  await fixtures(async()=>{
   await db.query('update public.profiles set account_private=true where id=$1',[later.profile]);
   await db.query("insert into public.reels(id,uploaded_by,video_url,title,is_vault_only) values($1,$3,'https://video.invalid/public.mp4','Public synthetic',false),($2,$3,'https://video.invalid/vault.mp4','Vault synthetic',true)",[publicPost,maskedPost,later.profile]);
  });
  await actor(own.user);assert.equal((await follow(later.profile)).following,true);
  assert.deepEqual(await feed([publicPost,maskedPost]),[publicPost]);await reset();
  await fixtures(()=>db.query('update public.profiles set account_private=false where id=$1',[later.profile]));
 });
 await check('profile and Auth erasure cascade new account edges without retaining raw identities',async()=>{
  let erased;await fixtures(async()=>{erased=await account(11,'Erased Account');await db.query('insert into public.account_follows(follower_profile_id,target_profile_id) values($1,$2),($2,$3)',[own.profile,erased.profile,fan.profile]);});
  await fixtures(()=>db.query('delete from auth.users where id=$1',[erased.user]));
  assert.equal((await query('select count(*)::int as n from public.account_follows where follower_profile_id=$1 or target_profile_id=$1',[erased.profile]))[0].n,0);
  assert.equal((await query('select count(*)::int as n from public.profiles where id=$1',[erased.profile]))[0].n,0);
  let profileOnly;await fixtures(async()=>{profileOnly=await account(12,'Profile Erased');await db.query('insert into public.account_follows(follower_profile_id,target_profile_id) values($1,$2)',[own.profile,profileOnly.profile]);await db.query('delete from public.profiles where id=$1',[profileOnly.profile]);});
  assert.equal((await query('select count(*)::int as n from public.account_follows where target_profile_id=$1',[profileOnly.profile]))[0].n,0);
 });
 await check('count cap5000 is explicit and directory next-page promises stop at the offset ceiling',async()=>{
  await fixtures(async()=>{
   const bulk=Array.from({length:5001},(_,i)=>({user:uuid(10000+i),profile:uuid(20000+i),username:`bulk${String(i).padStart(5,'0')}`}));
   await db.exec('alter table auth.users disable trigger user');
   // Local synthetic bulk setup bypasses Auth profile-creation triggers; real profiles are inserted explicitly.
   await db.query("insert into auth.users(id,email) select (j->>'user')::uuid,'bulk@example.invalid' from jsonb_array_elements($1::jsonb) j",[JSON.stringify(bulk)]);
   await db.query("insert into public.profiles(id,user_id,full_name,username,account_private,profile_audience) select (j->>'profile')::uuid,(j->>'user')::uuid,'Bulk Name',j->>'username',false,$2::jsonb from jsonb_array_elements($1::jsonb) j",[JSON.stringify(bulk),audience]);
   await db.query("insert into public.account_follows(follower_profile_id,target_profile_id) select (j->>'profile')::uuid,$2 from jsonb_array_elements($1::jsonb) j",[JSON.stringify(bulk),fan.profile]);
   await db.query("insert into public.account_follows(follower_profile_id,target_profile_id) select $2,(j->>'profile')::uuid from jsonb_array_elements($1::jsonb) j",[JSON.stringify(bulk),own.profile]);
   await db.exec('alter table auth.users enable trigger user');
  });
  await actor(other.user);const s=await summary(fan.profile);assert.equal(s.followers_count,5000);assert.equal(s.followers_capped,true);
  assert.equal((await directory(fan.profile,null,'followers','',0,999)).rows.length,50);
  const first=await directory(fan.profile,null,'followers','',0,2),second=await directory(fan.profile,null,'followers','',2,2);
  assert.equal(first.rows.some(a=>second.rows.some(b=>a.profile_id===b.profile_id)),false);
  assert.equal((await directory(fan.profile,null,'followers','',5000,2)).has_more,false);await reset();
  await actor(own.user);const ownSummary=await summary(own.profile);assert.equal(ownSummary.following_count,5000);assert.equal(ownSummary.following_capped,true);await reset();
 });
 await check('whole canonical reapplication preserves new edges, legacy controls and invoker helper isolation',async()=>{
  const before=(await query('select count(*)::int as n from public.account_follows'))[0].n;
  await db.exec(schema);assert.equal((await query('select count(*)::int as n from public.account_follows'))[0].n,before);
  assert.equal((await query("select prosecdef from pg_proc where oid='profile_crew_private.visible_rows(uuid,uuid,uuid,text)'::regprocedure"))[0].prosecdef,false);
 });
 console.log(`${passed} account Crew checks passed; synthetic local database only.`);
}catch(error){console.error(`FAIL account Crew replay: ${error.message} (${error.code??'assertion'})`);process.exitCode=1;}finally{await db.close();}

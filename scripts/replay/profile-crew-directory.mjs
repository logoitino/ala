#!/usr/bin/env node
/** Local full-schema Crew directory replay: exact migration inclusion, real privacy, blocking and API grants, using only synthetic PGlite data. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SUPABASE_STUBS } from './supabase-stubs.mjs';

const dist = process.argv[2];
if (!dist) throw new Error('usage: node scripts/replay/profile-crew-directory.mjs <pglite dist>');
const { PGlite } = await import(pathToFileURL(path.join(dist, 'index.js')).href);
const { pgcrypto } = await import(pathToFileURL(path.join(dist, 'contrib/pgcrypto.js')).href);
const db = new PGlite({ extensions: { pgcrypto } });
const migrationPath = 'supabase/migrations/20261130235000_profile_crew_directory.sql';
const signature = 'public.get_profile_crew_directory(uuid,uuid,text,text,integer,integer)';
let passed = 0;
const check = (name, run) => Promise.resolve().then(run).then(() => { passed++; console.log(`PASS ${name}`); });
const uuid = n => `10000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
const actor = async (user, role = 'authenticated', extra = {}) => {
  await db.exec('reset role; reset request.jwt.claims;');
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ role, ...(user ? { sub: user } : {}), ...extra })]);
  await db.exec(`set role ${role}`);
};
const reset = () => db.exec('reset role; reset request.jwt.claims;');
const list = async (subject = null, player = null, direction = 'followers', query = '', offset = 0, size = 30) =>
  (await db.query('select public.get_profile_crew_directory($1,$2,$3,$4,$5,$6) as result', [subject, player, direction, query, offset, size])).rows[0].result;
const audience = JSON.stringify({ photo: 'everyone', crew: 'everyone', friends_list: 'everyone' });
async function account(n, name, username, player = null, privateAccount = false, hidden = false) {
  const user = uuid(n);
  await db.query('insert into auth.users (id,email) values ($1,$2)', [user, `synthetic-${n}@example.invalid`]);
  await db.query(`update public.profiles set full_name=$1,username=$2,player_id=$3,role=$4,account_private=$5,hide_from_search=$6,
    profile_audience=$7::jsonb where user_id=$8`, [name, username, player, player ? 'athlete' : 'fan', privateAccount, hidden, audience, user]);
  const profile = (await db.query('select id from public.profiles where user_id=$1', [user])).rows[0].id;
  return { user, profile, player };
}

try {
  await db.exec(SUPABASE_STUBS);
  const schema = fs.readFileSync('apps/mobile/src/backend/db/schema.sql', 'utf8');
  await db.exec(schema);
  await check('new RPC is present in the real canonical schema', async () => {
    assert.equal((await db.query('select to_regprocedure($1) is not null as present', [signature])).rows[0].present, true);
  });
  const migration = fs.readFileSync(migrationPath, 'utf8');
  await check('canonical SQL includes exact migration and migration reapplication is idempotent', async () => {
    assert.ok(schema.includes(migration));
    await db.exec(migration); await db.exec(migration);
  });
  await check('the whole canonical schema re-applies over the new RPC', async () => {
    await db.exec(schema);
  });
  await db.exec("select set_config('app.tapuai_privacy_write','on',false)");
  const mainPlayer = uuid(500), secondPlayer = uuid(501), rosterPlayer = uuid(502);
  await db.query("insert into public.players(id,name) values($1,'Ana Athlete'),($2,'Molly Athlete'),($3,'Unclaimed Roster')", [mainPlayer, secondPlayer, rosterPlayer]);
  const own = await account(1, 'Ana Athlete', 'ana', mainPlayer);
  const fan = await account(2, 'Quinn Gray', 'quinn');
  const priv = await account(3, 'Private Pat', 'private_pat', null, true);
  const hidden = await account(4, 'Hidden Hale', 'hidden_hale', null, false, true);
  const blocked = await account(5, 'Blocked Beau', 'blocked_beau');
  const other = await account(6, 'Molly Athlete', 'molly', secondPlayer);
  const admin = await account(7, 'Admin Account', 'admin_replay');
  await db.query("update public.profiles set role='admin',is_admin=true where id=$1", [admin.profile]);
  await db.query('insert into public.crew_follows(follower_id,athlete_id) values($1,$5),($2,$5),($3,$5),($4,$5)', [fan.user, priv.user, hidden.user, blocked.user, mainPlayer]);
  await db.query('insert into public.crew_follows(follower_id,athlete_id) values($1,$2),($1,$3),($4,$2)', [own.user, secondPlayer, rosterPlayer, fan.user]);
  await db.query('insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)', [blocked.profile, own.profile]);

  await check('guest execution privilege is revoked and claimless/anonymous users are denied', async () => {
    const grants = (await db.query("select has_function_privilege('anon',$1,'execute') as guest,has_function_privilege('authenticated',$1,'execute') as member", [signature])).rows[0];
    assert.deepEqual(grants, { guest: false, member: true });
    await actor(null, 'anon'); await assert.rejects(list(own.profile), /permission denied/);
    await actor(null); await assert.rejects(list(own.profile), /ACCOUNT_REQUIRED/);
    await actor(fan.user, 'authenticated', { is_anonymous: true }); await assert.rejects(list(own.profile), /ACCOUNT_REQUIRED/);
    await actor(null, 'service_role'); await assert.rejects(list(own.profile), /ACCOUNT_REQUIRED/);
    await reset();
  });
  await check('owner followers show only eligible privacy-filtered accounts without auth IDs or email', async () => {
    await actor(own.user);
    const result = await list(own.profile);
    assert.equal(result.status, 'ready'); assert.equal(result.has_more, false);
    assert.deepEqual(result.rows.map(r => r.name), ['quinn']);
    assert.deepEqual(Object.keys(result.rows[0]).sort(), ['avatar_url','name','player_id','profile_id','username']);
    assert.equal(result.rows[0].profile_id, fan.profile);
    assert.ok(!JSON.stringify(result).includes(fan.user)); assert.ok(!JSON.stringify(result).includes('example.invalid'));
    await reset();
  });
  await check('own fan followers are empty and Following uses the fan, not a favorite athlete owner', async () => {
    await actor(fan.user);
    assert.deepEqual((await list(fan.profile)).rows, []);
    const result = await list(fan.profile, null, 'following');
    assert.deepEqual(result.rows.map(r => r.player_id), [mainPlayer, secondPlayer]);
    await reset();
  });
  await check('owner Following includes claimed and unclaimed actual roster subjects', async () => {
    await actor(own.user);
    const result = await list(own.profile, null, 'following');
    assert.deepEqual(result.rows.map(r => r.name), ['Molly Athlete', 'Unclaimed Roster']);
    assert.equal(result.rows[1].profile_id, null); assert.equal(result.rows[1].avatar_url, null);
    await reset();
  });
  await check('member photos use their own privacy rule, including a hidden photo on a visible identity', async () => {
    const photo='https://image.invalid/synthetic-quinn.jpg';
    await db.query("update public.profiles set avatar_url=$1,profile_audience=jsonb_set(profile_audience,'{photo}','\"only_me\"') where id=$2",[photo,fan.profile]);
    await actor(own.user); assert.equal((await list(own.profile)).rows[0].avatar_url,null); await reset();
    await db.query('update public.profiles set profile_audience=$1::jsonb where id=$2',[audience,fan.profile]);
    await actor(own.user); assert.equal((await list(own.profile)).rows[0].avatar_url,photo); await reset();
  });
  await check('blank public names use a visible username; wholly nameless identities are omitted before paging', async () => {
    await db.query("update public.profiles set full_name=' ',username='molly' where id=$1",[other.profile]);
    await db.query("update public.players set name=' ' where id=$1",[rosterPlayer]);
    await actor(own.user);
    assert.deepEqual((await list(own.profile,null,'following')).rows.map(r => r.name),['molly']); await reset();
    await db.query("update public.profiles set username='' where id=$1",[other.profile]);
    await actor(own.user);
    assert.deepEqual(await list(own.profile,null,'following'),{status:'ready',rows:[],has_more:false}); await reset();
    await db.query("update public.profiles set full_name='Molly Athlete',username='molly' where id=$1",[other.profile]);
    await db.query("update public.players set name='Unclaimed Roster' where id=$1",[rosterPlayer]);
  });
  await check('age-blocked caller or member and persisted anonymous Auth user fail closed', async () => {
    await db.query('update public.profiles set age_blocked_at=now() where id=$1',[fan.profile]);
    await actor(fan.user); await assert.rejects(list(fan.profile),/ACCOUNT_REQUIRED/); await reset();
    await actor(own.user); assert.deepEqual((await list(own.profile)).rows,[]); await reset();
    await db.query('update public.profiles set age_blocked_at=null where id=$1',[fan.profile]);
    await db.exec('alter table auth.users add column if not exists is_anonymous boolean default false');
    await db.query('update auth.users set is_anonymous=true where id=$1',[fan.user]);
    await actor(fan.user); await assert.rejects(list(fan.profile),/ACCOUNT_REQUIRED/); await reset();
    await db.query('update auth.users set is_anonymous=false where id=$1',[fan.user]);
  });
  await check('unclaimed roster subject has real followers without a guessed account Following list', async () => {
    await db.query('insert into public.crew_follows(follower_id,athlete_id) values($1,$2)',[fan.user,rosterPlayer]);
    await actor(own.user);
    assert.ok((await list(null,rosterPlayer)).rows.some(row => row.profile_id === fan.profile));
    assert.deepEqual(await list(null,rosterPlayer,'following'),{status:'ready',rows:[],has_more:false}); await reset();
    await db.query('delete from public.crew_follows where follower_id=$1 and athlete_id=$2',[fan.user,rosterPlayer]);
  });
  await check('Crew and Friends-list audiences control their own tabs independently', async () => {
    await db.query("update public.profiles set profile_audience=jsonb_set(profile_audience,'{friends_list}','\"only_me\"') where id=$1", [own.profile]);
    await actor(fan.user);
    assert.equal((await list(own.profile,null,'followers')).status,'ready');
    assert.deepEqual(await list(own.profile,null,'following'),{status:'private',rows:[],has_more:false});
    await reset();
    await db.query("update public.profiles set profile_audience=jsonb_set($1::jsonb,'{crew}','\"only_me\"') where id=$2", [audience, own.profile]);
    await actor(fan.user);
    assert.deepEqual(await list(own.profile,null,'followers'),{status:'private',rows:[],has_more:false});
    assert.equal((await list(own.profile,null,'following')).status,'ready'); await reset();
    await db.query('update public.profiles set profile_audience=$1::jsonb where id=$2', [audience, own.profile]);
  });
  await check('bilateral subject block denies even admin and guardian-priority relationships', async () => {
    await db.query('insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)', [own.profile, admin.profile]);
    await actor(admin.user); assert.equal((await list(own.profile)).status,'private'); await reset();
    await db.query('delete from public.user_blocks where blocked_id=$1', [admin.profile]);
    await db.query('update public.players set guardian_id=$1 where id=$2',[fan.profile,mainPlayer]);
    await db.query('insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)',[own.profile,fan.profile]);
    await actor(fan.user); assert.equal((await list(own.profile)).status,'private'); await reset();
    await db.query('delete from public.user_blocks where blocked_id=$1',[fan.profile]);
    await db.query('update public.players set guardian_id=null where id=$1',[mainPlayer]);
  });
  await check('private friend may appear but an incoming member block still removes the row before search', async () => {
    await db.query("insert into public.friendships(requester_id,addressee_id,status) values($1,$2,'accepted')", [own.profile,priv.profile]);
    await actor(own.user); assert.equal((await list(own.profile,null,'followers','Private')).rows.length,1); await reset();
    await db.query('insert into public.user_blocks(blocker_id,blocked_id) values($1,$2)',[priv.profile,own.profile]);
    await actor(own.user); assert.equal((await list(own.profile,null,'followers','Private')).rows.length,0); await reset();
  });
  await check('missing, mismatched and ambiguous subject selection fails closed', async () => {
    await actor(own.user);
    assert.equal((await list(uuid(999))).status,'unavailable');
    assert.equal((await list(own.profile,secondPlayer)).status,'unavailable');
    assert.equal((await list(null,uuid(999))).status,'unavailable');
    assert.equal((await list(null,null)).status,'unavailable'); await reset();
    const duplicate = await account(8,'Duplicate Ana','duplicate_ana',mainPlayer);
    await actor(own.user); assert.equal((await list(null,mainPlayer)).status,'unavailable'); await reset();
    await db.query('update public.profiles set player_id=null where id=$1',[duplicate.profile]);
  });
  await check('literal username search treats SQL wildcard characters literally', async () => {
    await actor(own.user);
    assert.equal((await list(own.profile,null,'followers','QUINN')).rows.length,1);
    assert.equal((await list(own.profile,null,'followers','%')).rows.length,0);
    assert.equal((await list(own.profile,null,'followers','_')).rows.length,0);
    await assert.rejects(list(own.profile,null,'invalid'), /DIRECTION_REQUIRED/); await reset();
  });
  await check('stable paging and bounds hold after privacy filtering, without full graph totals', async () => {
    for (let n=20;n<82;n++) {
      const entry=await account(n,`Entry ${n}`,`entry${n}`);
      await db.query('insert into public.crew_follows(follower_id,athlete_id) values($1,$2)',[entry.user,mainPlayer]);
    }
    await actor(own.user);
    const first=await list(own.profile,null,'followers','entry',0,999), next=await list(own.profile,null,'followers','entry',50,999);
    assert.equal(first.rows.length,50); assert.equal(first.has_more,true); assert.equal(next.rows.length,12); assert.equal(next.has_more,false);
    assert.equal(new Set([...first.rows,...next.rows].map(r=>r.profile_id)).size,62);
    assert.equal((await list(own.profile,null,'followers','entry',0,0)).rows.length,1);
    assert.equal((await list(own.profile,null,'followers','entry',-1)).status,'unavailable');
    assert.equal((await list(own.profile,null,'followers','entry',5001)).status,'unavailable');
    assert.deepEqual(Object.keys(first).sort(), ['has_more','rows','status']); await reset();
  });
  await check('has_more stops at the paging ceiling even when later eligible members exist', async () => {
    // Bulk synthetic identities exercise the actual ceiling, rather than mocking a smaller constant.
    await db.exec(`insert into auth.users(id,email)
      select format('20000000-0000-4000-8000-%s',lpad(to_hex(n),12,'0'))::uuid,'bulk-'||n||'@example.invalid'
      from generate_series(1,5002) n;
      update public.profiles set role='fan',full_name='Bulk member',username='bulk_'||right(user_id::text,12),
        account_private=false,profile_audience='${audience}'::jsonb where user_id::text like '20000000-%';`);
    await db.query('insert into public.crew_follows(follower_id,athlete_id) select id,$1 from auth.users where id::text like $2',[mainPlayer,'20000000-%']);
    await actor(own.user);
    const last=await list(own.profile,null,'followers','bulk',5000,1);
    assert.equal(last.rows.length,1); assert.equal(last.has_more,false); await reset();
  });
  console.log(`Profile Crew directory: ${passed} local checks passed; no hosted SQL or real account changes.`);
} finally { await db.close(); }

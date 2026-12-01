#!/usr/bin/env node
/** Synthetic PostgreSQL proof of label constraints, legacy preservation and existing owner access. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SUPABASE_STUBS } from './supabase-stubs.mjs';
const dist = process.argv[2];
if (!dist) throw new Error('usage: node scripts/replay/feed-prefs-bounds.mjs <pglite dist> [--baseline]');
const baseline = process.argv.includes('--baseline');
const { PGlite } = await import(pathToFileURL(path.join(dist, 'index.js')).href);
const { pgcrypto } = await import(pathToFileURL(path.join(dist, 'contrib/pgcrypto.js')).href);
const db = new PGlite({ extensions: { pgcrypto } });
const migration = fs.readFileSync('supabase/migrations/20261201145909_feed_prefs_label_bounds.sql', 'utf8');
const schema = fs.readFileSync('apps/mobile/src/backend/db/schema.sql', 'utf8');
// Later append-only migrations must not invalidate the legacy-row baseline.
const oldSchema = migration.trim() ? schema.replace(migration, '') : schema;
const owner = '10000000-0000-4000-8000-000000000001';
const other = '10000000-0000-4000-8000-000000000002';
let passed = 0;
const check = async (name, run) => { await run(); passed++; console.log(`PASS ${name}`); };
const put = (sports = [], schools = [], id = owner) => db.query(`insert into public.user_feed_prefs(user_id,sports,schools) values($1,$2,$3)
 on conflict(user_id) do update set sports=excluded.sports,schools=excluded.schools`, [id,sports,schools]);
const actor = async (id, role = 'authenticated') => {
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role,...(id ? {sub:id} : {})})]);
 await db.exec(`set role ${role}`);
};
try {
 await db.exec(SUPABASE_STUBS); await db.exec(oldSchema);
 await db.query('insert into auth.users(id,email) values($1,$3),($2,$4)',[owner,other,'bounds-owner@example.invalid','bounds-other@example.invalid']);
 await put(['x'.repeat(161)]);
 if (!baseline) {
  assert.ok(migration.trim() && schema.includes(migration),'canonical schema must include exact bounds migration');
  await db.exec(migration); await db.exec(migration);
  await check('migration preserves invalid historical choices without automatic rewrites',async () => {
   assert.deepEqual((await db.query('select sports from public.user_feed_prefs where user_id=$1',[owner])).rows[0].sports,['x'.repeat(161)]);
   assert.equal((await db.query("select count(*)::int as n from pg_constraint where conrelid='public.user_feed_prefs'::regclass and conname like 'user_feed_prefs_%_labels_bounded' and not convalidated")).rows[0].n,2);
   await assert.rejects(db.exec('alter table public.user_feed_prefs validate constraint user_feed_prefs_sports_labels_bounded'),e => e.code === '23514');
  });
 }
 for (const [name,sports,schools] of [
  ['oversized sport',['x'.repeat(161)],[]],
  ['oversized school',[],['x'.repeat(161)]],
  ['Unicode 161 characters',['🏈'.repeat(161)],[]],
  ['null label',[null],[]],
  ['blank label',['   '],[]],
  ...['\t','\n','\u00a0','\ufeff'].map((blank,i) => [`Unicode whitespace-only label ${i + 1}`,[blank],[]]),
  ['nested labels',[['Football','Basketball']],[]],
 ]) await check(`rejects ${name}`, () => assert.rejects(put(sports,schools), e => e.code === '23514'));
 await check('rejects nonstandard array bounds', () => assert.rejects(db.exec(`update public.user_feed_prefs set sports='[0:0]={Football}'::text[] where user_id='${owner}'`),e => e.code === '23514'));
 await check('owner accepts 160 Unicode characters, three labels, empty picks and opt-out',async () => {
  await actor(owner); await put(['🏈'.repeat(160),'Football','Soccer'],['East','West','North']);
  await assert.rejects(put(['a','b','c','d']), e => e.code === '23514');
  await put(); await db.query('update public.user_feed_prefs set personalization_on=false where user_id=$1',[owner]);
  assert.equal((await db.query('select personalization_on from public.user_feed_prefs')).rows[0].personalization_on,false);
  await db.exec('reset role');
 });
 await check('other accounts cannot read or change owner choices',async () => {
  await actor(other); assert.equal((await db.query('select * from public.user_feed_prefs where user_id=$1',[owner])).rows.length,0);
  await assert.rejects(put([],[],owner), e => e.code === '42501'); await db.exec('reset role');
 });
 await check('guests have no table or private helper execution',async () => {
  await actor(null,'anon'); await assert.rejects(db.query('select * from public.user_feed_prefs'),e => e.code === '42501');
  await assert.rejects(db.query('select feed_prefs_private.labels_bounded($1)',[['Football']]),e => e.code === '42501'); await db.exec('reset role');
 });
 await check('closed accounts cannot write preferences',async () => {
  await db.exec("select set_config('app.tapuai_age_write','on',false)");
  await db.query('update public.profiles set age_blocked_at=now() where user_id=$1',[owner]);
  await db.exec("select set_config('app.tapuai_age_write','off',false)");
  await actor(owner); await assert.rejects(put(),e => e.code === '42501'); await db.exec('reset role');
  await db.exec("select set_config('app.tapuai_age_write','on',false)");
  await db.query('update public.profiles set age_blocked_at=null where user_id=$1',[owner]);
  await db.exec("select set_config('app.tapuai_age_write','off',false)");
 });
 await check('service-role maintenance is bounded and helper is invoker with fixed search path',async () => {
  await actor(null,'service_role'); await put(['Football']); await assert.rejects(put(['x'.repeat(161)]),e => e.code === '23514'); await db.exec('reset role');
  const fn = (await db.query("select prosecdef,provolatile,proconfig from pg_proc where oid='feed_prefs_private.labels_bounded(text[])'::regprocedure")).rows[0];
  assert.equal(fn.prosecdef,false); assert.equal(fn.provolatile,'i'); assert.ok(fn.proconfig.some(p => p.startsWith('search_path=')));
 });
 await check('reviewed clean rows validate and reapplication preserves validation',async () => {
  await db.exec('alter table public.user_feed_prefs validate constraint user_feed_prefs_sports_labels_bounded; alter table public.user_feed_prefs validate constraint user_feed_prefs_schools_labels_bounded;');
  await db.exec(migration); await db.exec(schema);
  assert.equal((await db.query("select count(*)::int as n from pg_constraint where conrelid='public.user_feed_prefs'::regclass and conname like 'user_feed_prefs_%_labels_bounded' and convalidated")).rows[0].n,2);
 });
 console.log(`${passed} feed preference bounds checks passed; synthetic local database only.`);
} catch (error) {
 console.error(`FAIL feed preference replay: ${error.message} (${error.code ?? 'assertion'})`); process.exitCode = 1;
} finally { await db.close(); }

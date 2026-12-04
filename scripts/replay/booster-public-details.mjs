#!/usr/bin/env node
/** Full canonical local PostgreSQL proof of nullable business details, admin publication and account mapping. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SUPABASE_STUBS } from './supabase-stubs.mjs';
const dist = process.argv[2];
if (!dist) throw new Error('usage: node scripts/replay/booster-public-details.mjs <pglite dist> [--baseline]');
const baseline = process.argv.includes('--baseline');
const { PGlite } = await import(pathToFileURL(path.join(dist, 'index.js')).href);
const { pgcrypto } = await import(pathToFileURL(path.join(dist, 'contrib/pgcrypto.js')).href);
const db = new PGlite({ extensions: { pgcrypto } });
const migration = fs.readFileSync('supabase/migrations/20261201223040_booster_public_details.sql', 'utf8');
const schema = fs.readFileSync('apps/mobile/src/backend/db/schema.sql', 'utf8');
const uuid = n => `30000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
const query = async (sql, args = []) => (await db.query(sql, args)).rows;
const actor = async (id, role = 'authenticated') => {
 await db.exec('reset role;'); await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ role, ...(id ? { sub: id } : {}) })]); await db.exec(`set role ${role}`);
};
let passed = 0;
const check = async (name, run) => { await run(); passed++; console.log(`PASS ${name}`); };
const insert = async (fields = {}) => {
 const entries = Object.entries({ business_name: 'Synthetic business', amount_cents: 0, ...fields });
 return (await query(`insert into public.sponsorships (${entries.map(([key]) => key).join(',')}) values (${entries.map((_, i) => `$${i + 1}`).join(',')}) returning *`, entries.map(([, value]) => value)))[0];
};
try {
 await db.exec(SUPABASE_STUBS);
 await db.exec(migration.trim() ? schema.replace(migration, '') : schema);
 await db.query("insert into auth.users(id,email,raw_user_meta_data) values($1,'booster-admin@example.invalid','{\"birth_year\":2000,\"birth_month\":1}'),($2,'booster-fan@example.invalid','{\"birth_year\":2000,\"birth_month\":1}'),($3,'booster-other@example.invalid','{\"birth_year\":2000,\"birth_month\":1}')", [uuid(1), uuid(2), uuid(3)]);
 await db.query("update public.profiles set role='admin',is_admin=true where user_id=$1", [uuid(1)]);
 const profiles = await query('select id,user_id from public.profiles where user_id=any($1)', [[uuid(1), uuid(2), uuid(3)]]);
 const fanProfile = profiles.find(row => row.user_id === uuid(2)).id, otherProfile = profiles.find(row => row.user_id === uuid(3)).id;
 const legacy = await insert({ sponsor_user_id: uuid(2) });
 if (baseline) await db.exec('alter table public.sponsorships add column if not exists website_url text,add column if not exists contact_email text,add column if not exists contact_phone text,add column if not exists public_profile_id uuid;');
 else {
  assert.ok(migration.trim() && schema.includes(migration), 'canonical contains exact migration bytes');
  await check('migration is idempotent and preserves old nullable rows', async () => {
   await db.exec(migration); await db.exec(migration);
   const row = (await query('select * from public.sponsorships where id=$1', [legacy.id]))[0];
   for (const field of ['website_url','contact_email','contact_phone','public_profile_id']) assert.equal(row[field], null);
  });
 }
 await actor(uuid(1));
 await check('admin publishes valid business details and reviewed profile mapping', async () => {
  const row = await insert({ sponsor_user_id: uuid(2), website_url: 'https://example.com/store', contact_email: 'hello@example.com', contact_phone: '+1 (808) 555-1234', public_profile_id: fanProfile });
  assert.equal(row.public_profile_id, fanProfile);
 });
 for (const [field, value] of [
  ['website_url','javascript:alert(1)'],['website_url','http://example.com'],['website_url','https://user:pass@example.com'],['website_url','https://example.com/\nheader'],['website_url','https://example.com/%0Aheader'],['website_url','https://example.com\\path'],['website_url','https://example.com/'+'x'.repeat(2048)],
  ...['https://localhost','https://127.0.0.1','https://10.0.0.1','https://192.168.1.2','https://169.254.1.2','https://[::1]','https://[2001:db8::1]','https://store.local','https://store.internal','https://store.test','https://store.invalid','https://store.example','https://0x7f.0.0.1','https://127.1','https://8.8.8.8'].map(url=>['website_url',url]),
  ['contact_email','hello@example.com\r\nother'],['contact_email','hello%0aBcc@example.com'],['contact_email','.hello@example.com'],['contact_email','a'.repeat(65)+'@example.com'],['contact_email','hello@-example.com'],['contact_email','x'.repeat(255)],
  ['contact_phone','tel:+18085551234'],['contact_phone','123'],['contact_phone','1'.repeat(16)],['contact_phone','+18085551234\n'],
 ]) await check(`rejects ${field} ${JSON.stringify(value).slice(0,40)}`, () => assert.rejects(insert({ [field]: value }), error => error.code === '23514'));
 await check('mapping cannot mismatch an existing sponsor auth owner or reference missing profile', async () => {
  await assert.rejects(insert({ sponsor_user_id: uuid(2), public_profile_id: otherProfile }), error => error.code === '23514');
  await assert.rejects(insert({ public_profile_id: uuid(999) }), error => error.code === '23503');
  assert.equal((await insert({ public_profile_id: fanProfile })).public_profile_id, fanProfile);
 });
 await actor(uuid(2));
 await check('legacy owner self-insert remains but each new nonnull public field requires admin', async () => {
  assert.equal((await insert({ sponsor_user_id: uuid(2) })).website_url, null);
  for (const fields of [{website_url:'https://example.com'}, {contact_email:'hello@example.com'}, {contact_phone:'18085551234'}, {public_profile_id:fanProfile}])
   await assert.rejects(insert({ sponsor_user_id: uuid(2), ...fields }), error => error.code === '42501');
  assert.equal((await query('update public.sponsorships set website_url=$1 where id=$2 returning id', ['https://changed.example',legacy.id])).length,0);
 });
 await actor(null,'anon');
 await check('anonymous writes and private validation function execution stay denied', async () => {
  await assert.rejects(insert(), error => error.code === '42501');
  await assert.rejects(query('select booster_details_private.guard_public_details()'), error => error.code === '42501');
 });
 await actor(uuid(2),'authenticated');
 await check('anonymous authenticated users fail existing account-required reads', async () => {
  await db.exec('reset role;'); await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({role:'authenticated',sub:uuid(2),is_anonymous:true})]); await db.exec('set role authenticated;');
  assert.equal((await query('select * from public.sponsorships')).length,0);
 });
 await actor(uuid(1));
 const linked = await insert({ public_profile_id: otherProfile, contact_email:'hello@example.com' });
 await actor(null,'service_role');
 await check('trusted account deletion clears only mapping while business record survives', async () => {
  // Auth-user maintenance is a trusted DB fixture operation; API roles get no new auth-table grants.
  await db.exec('reset role;');
  await db.query('delete from auth.users where id=$1',[uuid(3)]);
  const row=(await query('select * from public.sponsorships where id=$1',[linked.id]))[0];
  assert.equal(row.public_profile_id,null); assert.equal(row.contact_email,'hello@example.com');
 });
 await actor(uuid(1)); const narrow = await insert({public_profile_id:fanProfile,contact_phone:'18085551234'});
 await db.exec('reset role;');
 // A local duplicate row without FK enforcement permits direct testing of a now-absent OLD target.
 // The real table FK immediately clears its own mappings, so this fixture does not alter that behavior.
 await db.exec('create temporary table unlink_guard_probe (like public.sponsorships including defaults); alter table unlink_guard_probe add column probe_key integer;');
 await db.exec('create trigger unlink_guard_probe before insert or update on unlink_guard_probe for each row execute function booster_details_private.guard_public_details();');
 await db.query('insert into unlink_guard_probe select s.*,n.key from public.sponsorships s cross join (values(1),(2),(3)) n(key) where s.id=$1',[narrow.id]);
 await actor(uuid(2)); await db.exec('reset role;');
 await check('nonadmin claims can only clear the now-deleted FK, never remap or change a public field', async () => {
  await assert.rejects(db.query('update public.sponsorships set public_profile_id=null where id=$1',[narrow.id]), error=>error.code==='42501');
  await assert.rejects(db.query('update public.sponsorships set contact_phone=null where id=$1',[narrow.id]), error=>error.code==='42501');
  await db.query('delete from public.profiles where id=$1',[fanProfile]);
  const row=(await query('select * from public.sponsorships where id=$1',[narrow.id]))[0];
  assert.equal(row.public_profile_id,null);assert.equal(row.contact_phone,'18085551234');
 });
 await check('direct deletion-unlink trigger permits no simultaneous business or financial row changes', async () => {
  await assert.rejects(db.exec("update unlink_guard_probe set public_profile_id=null,business_name='Changed business' where probe_key=1"), error=>error.code==='42501');
  await assert.rejects(db.exec('update unlink_guard_probe set public_profile_id=null,amount_cents=1 where probe_key=2'), error=>error.code==='42501');
  await db.exec('update unlink_guard_probe set public_profile_id=null where probe_key=3');
  const row=(await query('select public_profile_id,business_name,amount_cents,contact_phone from unlink_guard_probe where probe_key=3'))[0];
  assert.deepEqual(row,{public_profile_id:null,business_name:'Synthetic business',amount_cents:0,contact_phone:'18085551234'});
 });
 console.log(`PASS ${passed} booster details checks; no hosted requests`);
} catch(error) { console.error('FAIL',error.code??'',error.message); process.exitCode=1; }
finally { await db.close(); }

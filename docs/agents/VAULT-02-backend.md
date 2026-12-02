<!-- VAULT-02 backend contract and executed isolated evidence; no pinned-role or hosted acceptance claim. -->
# VAULT-02 — metadata-only backend foundation

## Executor and boundary

Actual executor: outside **native agentcloud engineering session `9ff8b1ed-7fce-4c1d-ac00-cef0a1a7c21e`**, not the repository's pinned Grok BACKEND/BILLING/Security roles. Parent `72e6932c-90ad-445d-b308-0d65d5f2b178` owns all app/admin/SDK/shared documentation/registry/generated maps and full integration gates. Independent source review is assigned by parent to `c020b689`; this document does not claim that review has completed.

Owner-directed Mac: `seiuliian-mbp-JPWGT2L9PX`; checkout `/Users/seiuliian/Documents/Tapuai-Workspace/ala-integration-20261201`, base `7a8f5d3`, committed2026-12-01T22:54:31Z. No branch movement, commits, pushes, hosted requests, production/shared data writes, billing, flags, media bucket, Q&A or chat. Only synthetic in-memory PostgreSQL records were written. Shared concurrent files were not changed by this executor.

Read STATE, AGENTS/CLAUDE, COORD-02, WORK_QUEUE, VAULT-02, conventions, migration and Jev protocols before edits. Exact Expo58 docs were read via public HTTP200. Jev not reached: this checkout's `jev/.env` is absent; no score invented. Early exact RPC/DTO agreement and the conservative audience/lapse refinements were delivered through session messages before parent SDK/admin integration.

## Resources and authority

Migration: `supabase/migrations/20261201231000_vault_library_foundation.sql`, **26,126bytes**, SHA-256 `d843452b29f46a0bd7d4d00a92a6d475172197ab75b2316070bbd7b30054395a`.

Canonical: `apps/mobile/src/backend/db/schema.sql`, **1,907,555bytes**, SHA-256 `e3549fc046f9a97c05e6272d195db8534c1d6b41788b9140fbd1c85886664f84`.

Replay: `scripts/replay/vault-library-replay.mjs`, **41,104bytes**, SHA-256 `525d5451ef7d1f7a3d4fb30ec4cf32e71cc6c276d84b3419d681ea047546655b`.

The prior **1,881,429bytes** are byte-identical: SHA-256 `c1748fbcd33f7b964033762b9a9269b2ce918fc6496ea115b01a629ca4f88adc`. Canonical ends with the exact migration bytes, with no extra separator or prior-source edits. Replay requires both the fixed prefix digest and exact suffix.

Six new public tables, all RLS-enabled with **zero client table privileges and zero permissive client policies**:
- `vault_library_settings`: true-only singleton, `enabled=false`; `billing_configured=false` and `media_ready=false` constrained false. No activation RPC, even for admin. Missing setting fails closed.
- `vault_creator_memberships`: one current trusted finite status/start/expiry/revocation record per exact profile; independent of viewer access and v1 passes.
- `vault_viewer_memberships`: independent current trusted finite record per `(viewer_profile_id,owner_profile_id)`; self-viewer membership is permitted but never inferred from ownership.
- `vault_libraries`: one per profile; manager-only intro≤1000codepoints, global revision1..2147483646, default-unpublished, pause/time/actor/reason≤160.
- `vault_collections`: title1..120trimmedcodepoints, description≤1000, default-private audience, default-unpublished, manager-only pin, unique slot0..19 per library. At most20collections. Partial unique index permits at most one pinned collection per library; the CAS-locked RPC atomically unpins the prior selection when replacing it.
- `vault_items`: owned reel references, audience default-private, unique slot0..49 per collection. Composite `(collection_id,library_id)` FK prevents cross-library attachment. At most50items/collection and1000/library.

Clients (including authenticated admin) cannot grant memberships or mutate any raw table. Only `service_role` receives membership CRUD; no ingestion, purchase, renewal, webhook or paid issuer endpoint is implemented. It has read-only access to the other four tables, no feature activation or app RPC execution. Isolated replay membership fixtures use postgres only. Library/collection/item writes occur through exact-actor definer RPCs; no existing RLS, v1 subscription, reels_feed, Storage, upload, toggle or Flash function is modified.

Private schema `vault_library_private` has no API-role schema/function privileges. Helpers: `eligible(uuid)`, `actor(uuid)`, `creator_active(uuid)`, `viewer_active(uuid,uuid)`, `enabled()`, `public_profile(uuid)`, `safe_reel(uuid,uuid,boolean)`, `lock_owner(uuid,uuid,integer,boolean)`, `admin(uuid)`. All functions pin `search_path=''`. All public RPCs explicitly revoke PUBLIC/anon/authenticated/service_role, then grant EXECUTE only to authenticated; their own checks still require the current registered actor, not merely SQL-role possession.

Existing functions actually inspected/reused: `account_browsing_allowed()`, `caller_not_age_blocked()`, `my_profile_id()`, `profile_age_band(uuid)`, `profile_item_visible(uuid,text)`, `is_blocked_between(uuid,uuid)`, `player_hidden_from_viewer(uuid)`, `minor_has_consent(uuid,text)`, `current_user_role()`. Target eligibility also checks its real `auth.users` row/nonanonymous state. Known-age teens can read eligible public metadata; **paid creator mutations are adult-only** pending an approved paid-guardian policy. Unknown/not-given/closed/anonymous deny. Guardian consent is the existing active confirmed-link public-profile consent, not a new paid consent or admin bypass.

## Exact RPC/DTO contract

```ts
type Audience = 'private' | 'preview' | 'subscribers';
type VaultSnapshot = {
  owner_profile_id: string;
  available: boolean;
  mode: 'unavailable' | 'manage' | 'view';
  operating_allowed: boolean; // only exact own manage + enabled + active adult creator + unpaused
  creator_active: boolean; // queried owner's creator plan, NOT caller's plan
  viewer_active: boolean;  // exact current caller -> queried owner membership
  library: null | { id: string; intro: string | null; revision: number; paused: boolean; published: boolean };
  collections: Array<{
    id: string; title: string; description: string; audience: Audience;
    published: boolean; pinned: boolean; position: number; revision: number;
    items: Array<{ id: string; reel_id: string | null; title: string | null;
      audience: Audience; position: number; revision: number }>;
  }>;
};
```

- `get_vault_library(p_owner_profile_id uuid,p_manage boolean default false) → VaultSnapshot`.
- All unavailable reads return the **same shape**: requested owner ID, availablefalse, modeunavailable, librarynull, collections[], both membership flagsfalse. No inaccessible existence, private IDs/counts, entitlement-positive result or different missing/denied status. Unauthorized guest RPC EXECUTE is denied; authenticated anonymous/unknown callers get the same unavailable result without probing the target.
- Manage is **exact current owner only**, never admin/guardian. It permits bounded own recovery metadata even off/lapsed/paused. Exact eligible own setup may return availabletrue/modemanage/librarynull; this is not an inaccessible guessed target. Intro exists only in manage; view always has intro=null. Required `operating_allowed` is true only in exact own manage with feature enabled, active adult creator membership and no library pause (librarynull permits setup); unavailable/view/off/lapse/teen/pause are false. UI must not infer operating permission from recovery availability or `creator_active` alone.
- View requires feature enabled, published/unpaused library, published eligible collection, current public owner profile, photo audienceeveryone, current guardian public consent when teen, and bilateral blocks absent. Private/hidden profiles have no viewer/admin/guardian bypass. Preview remains registered-account-required. Subscriber collection **metadata** requires the exact viewer membership; private collection metadata is never shown in view. Pins are **management-only in this foundation**: view always emits pinnedfalse and does not sort by a pin. A private pin replacement can therefore atomically clear a visible manager pin without changing any viewer ordering/bit.
- **No private-activity revision/slot signals:** every view library/collection/item revision is0. Real CAS revisions and raw slots exist only in manage/admin. View collection positions and each collection's item positions are sequential0-based among visible rows after all eligibility filtering, sorted by current relative visible raw slot/id. Hidden collection/item edits, hidden pin creation/replacement, manager intro changes and hidden attachments leave both unsubscribed and subscribed viewer snapshots byte-identical. Actual visible metadata/content changes still change the view. Public pinning would need a separate reviewed design; no additional pin state or RPC is introduced.
- **View items are preview-only at BOTH collection and item levels.** All items under subscriber/private collections and subscriber/private items are omitted completely, including their Vault-item IDs, content IDs, captions and positions, even for active subscribers. A protected reel may be stored by the creator but is omitted from view. No URL, poster, Storage path, signed URL, bucket, stream capability or issuer is a DTO field.
- A preview reel ID/title is emitted only for currently owned, nonremoved/nonflagged, rights-attested, confirmed-tag-or-untagged content with current video/photo source. It must not be Vault/exclusive; Flash/old passes do not qualify. Current uploader and exact unambiguous linked athlete public-profile/photo/age/guardian/block rules are re-evaluated every read. A subsequently private/removed/flagged/reassigned/rejected/rights-withdrawn reel disappears from view. Manage nulls reel_id/title after ownership changes.
- Creator lapse stops new create/update/attach/publication but does **not** delete, convert or suppress already-published eligible metadata. Exact viewer membership remains independent; protected items stay absent. Future paid-media/lapse policy remains open.

All mutations return `VaultSnapshot` in manage mode and use these exact parameter names/order:

```text
create_vault_library(p_expected_actor_profile_id uuid,p_owner_profile_id uuid)
update_vault_library(p_expected_actor_profile_id uuid,p_owner_profile_id uuid,
  p_expected_revision integer,p_intro text,p_published boolean)
upsert_vault_collection(p_expected_actor_profile_id uuid,p_owner_profile_id uuid,
  p_expected_revision integer,p_collection_id uuid,p_title text,p_description text,
  p_audience text,p_published boolean,p_pinned boolean,p_position integer)
attach_vault_item(p_expected_actor_profile_id uuid,p_owner_profile_id uuid,
  p_expected_revision integer,p_collection_id uuid,p_reel_id uuid,p_audience text,p_position integer)
remove_vault_metadata(p_expected_actor_profile_id uuid,p_owner_profile_id uuid,
  p_expected_revision integer,p_kind text,p_target_id uuid)
```

`create` idempotently initializes revision1; it does not rewrite an existing library. `upsert` collection IDnull creates, exact existing same-library ID updates. Every non-create mutation locks the exact owner's library and compares its global revision null-safely; stale revision raises SQLSTATE40001/`VAULT_REVISION_CONFLICT`. Successful writes bump exactlyonce, and every manage child DTO revision equals the real current library revision; every view revision is0. No independently writable child revision or scheduled release. Unique slots are explicit; collisions are23505 rather than silent reordering. Manager pin replacement and explicit clearing are atomic under that same lock; a failed INSERT or stale retry never loses the original pin. SQL `btrim` trims **ASCII spaces only**; SDK postconditions must match it, not JS Unicode `.trim()`.

Create/update/collection/attach require feature enabled, unpaused library for non-create operations, current exact actor/owner, adult creator and trusted active creator membership. Membership statusactive, no revocation, finite starts≤DBnow, expiry>DBnow; unknown/expired/revoked/future deny. Ownership/admin status alone never grants these operating rights. `remove` is narrow unpaid recovery: item/collection delete or library **unpublish, not delete**; works off/lapsed/paused, exact actor+CAS still required. It cannot resume, publish, grant or issue playback. Attach validates exact owned safe/attested content; protected references can be stored but cannot become viewer content in this slice. Item edits/reordering use remove/re-attach, not an additional writable endpoint.

Admin contracts (eligible adult registered exact admin only):

```text
admin_list_vault_libraries(p_expected_actor_profile_id uuid,p_limit integer default30,
  p_after_owner_profile_id uuid defaultnull)
→ {enabled,billing_configured:false,media_ready:false,
   libraries:[{owner_profile_id,id,revision,paused,published,collections_count,items_count,
               creator_active,paused_at,pause_reason}],next_owner_profile_id}
admin_pause_vault_library(p_expected_actor_profile_id uuid,p_owner_profile_id uuid,
  p_expected_revision integer,p_reason text)
→ {owner_profile_id,id,revision,paused:true}
```

List limit1..50, stable owner-UUID cursor, exact bounded per-library counts; no subscriber identity/receipt/expiry list or private media export. Pause-only works feature-off, saves server actor/time/reason5..160 and bumpsCAS; no resume, activate, grant, paid price, revenue estimate or playback entitlement. Last pause metadata is not a complete audit-history subsystem.

## Executed local evidence

Node `~/.local/node/bin/node` v24.21.0; runtime `/Users/seiuliian/Documents/Tapuai-Workspace/ala-pglite-0.5.9/package/dist`, actual PGlite0.5.9/Postgres18.6, in-memory. Located by bounded immediate listings; no recursive checkout scan, installs, dependency/node_modules edits or external runtime provision. CI's download pin remains SHA-512 `1a841344c67fa38277b0c5b898b0ed0c518d3a6d71cb9a07fa21c300b5a5977b84458e8e1780529cbd6dec5647d8c970f913dc78306514981269e70eef773810`; local extracted package version was read, not a fresh independent tarball-integrity certificate.

Executed commands:
- `node --check scripts/replay/vault-library-replay.mjs`: PASS.
- `node scripts/replay/vault-library-replay.mjs <dist>`: **30/30 groups, exit0**, completed2026-12-02T14:50:06Z on the hashes above, including operating_allowed and independent-review pin/privacy corrections. Full canonical pre-VAULT schema + shared Supabase stubs, migration twice; all preexisting function/view/policy/grant catalog definitions unchanged; migration reapplied again over populated synthetic records without resetting pause/history/pass rows.
- `node scripts/replay/schema-replay.mjs <dist>`: **123/123, exit0**, same final source, completed2026-12-02T14:50:06Z, canonical rebuild/reapply, allRLS/search_path and existing money/privacy/guardian/Storage assertions;133tables/670functions/369policies. Earlier123pass23:11:46Z,27pass23:12:32Z and28+123pass2026-12-01T23:15:12Z were valid earlier-source receipts but are superseded; none certified the subsequent independent-review fixes.

The30groups include atomic manager-pin replacement/clearing/stale retry/failed INSERT rollback and DB uniqueness, view revisions0/dense visible positions/pinnedfalse with byte-identical no-plan and active-viewer snapshots through hidden/private pin/collection/item/intro edits and meaningful visible changes, direct privilege/CRUD denial for fan and admin, private helper/role membership denial, registered/anonymous/tokenless/missing/unknown/closed actors, exact setup and current actor/owner, operating_allowed versus recovery, independent creator/viewer/wrong-target/none/self viewer, expiry/revoke/inactive/future/infinite/unknownstatus, creator lapse preservation, staleCAS/no side effect, cross-library FK/foreign owner, actual20collection/50item saturation and emoji120/121codepoint caps, all-childCAS, private pins, current content flag/removal/private/ownership/rights/media/tag/athlete ambiguity changes, bilateral admin/guardian blocks, known-age teen reader/creator refusal, actual confirmed guardian consent/revocation, admin cursor/read-only/off-pause with server timestamp, recovery off/lapsed/paused, and byte/catalog/data preservation of legacy v1. Subscriber/private item IDs/titles/positions never appear in view, no URL/path/issuer fields leak. Fixtures are postgres-only and isolated.

Literal initial error at2026-12-01T23:10:10Z: `FAIL after 3 checks: Missing expected rejection.; SQLSTATE=ERR_ASSERTION`. The invalid assertion expected `SET ROLE service_role` to fail inside a **postgres session_user** after SETROLEauthenticated; PostgreSQL correctly retains session-user role-switch authority. Replaced this harness assertion with actual `pg_has_role('authenticated','service_role','MEMBER')=false` plus direct raw grants/CRUD/private-helper checks. No production SQL authorization was relaxed and no old replay assertion changed. Subsequent25/25 and strengthened27/27 passes are actual receipts, not skipped SQL evidence.

## Independent-review correction and outage reconciliation

Parent's actual review continuation2026-12-01T23:17:33Z found: **“SDK requires at most one pinned collection per library”** and **“Viewer DTO exposes private activity via global revision and sparse raw positions.”** An additional indirect signal was identified: pinning a private collection unpins a visible manager pin. The original28/123green replay did not cover these invariants; readiness remained HOLD, not accepted. Parent approved the bounded resolution: unique atomic manager-only pin, view pinnedfalse/no pin sort, every view revision0 and dense filtered ranks. No new RPC/public pin state or shared-file ownership was added. Source fixes and the two new adversarial groups are part of the current30/123same-source pass. Parent c020b689 frozen-source re-review remains a separate acceptance receipt.

The Mac disconnected during the first pin-index edit: literal tool outcome **`lost ... whether the work ran there cannot be established`**; subsequent edits were refused disconnected. Writes stopped, node waits were used, and no replacement host/checkout or preview action was attempted. Stable reconnect arrived2026-12-02T14:47:35Z. Actual readback14:47:51Z verified all four files still matched the original frozen hashes (`23e91ee...`, `3ae06f...`, `33ab15...`, `f8a7d0...`); the uncertain edit had not applied, base7a8f5d3 and the canonical prefix were unchanged. Only after that verification were the agreed edits retried. The new hashes above supersede those old receipts; no earlier replay is described as current after reconnection.

## Remaining gates and limits

Source-bound independent parent reviewer acceptance, root SDK/admin mounted tests, `pnpm check` and governed STATE/schema/Data/Privacy/Infrastructure/layers/Exit/registry/CI integration remain parent-owned. Running the root generators here would violate shared-file ownership; this executor does not claim those gates passed. No participant app or admin-ready declaration follows this backend report alone.

Hosted Supabase migration/parity, PostgREST/Storage implementation, real concurrent multi-connection behavior, native/device/AT, paid server ingestion provenance, prices/cadence/refunds/grandfathering, paid guardian creator policy, media enforcement/streaming and operational billing/recovery retention remain unverified/unimplemented. The protected-content/viewer access path is intentionally **unavailable**, not free or unlocked. Existing one-time v1 rights retain their original behavior; this foundation does not repair/enforce those legacy media paths. Recovery metadata is not complete export/erasure or a revenue/payment history system. Owner retains approval of applying SQL, enabling features, money, sharing and landing.

<!-- App personal-data inventory, including minimal device-local failed-story removal intent; no legal approval claim. -->
# Tapua'i — Data collection map & recommended structure

**Status:** Internal engineering reference, not legal advice, not a Privacy Policy, and not a claim of compliance with any statute. It exists so counsel drafting the real Privacy Policy (`docs/company/COMPANY_PHASES.md` §L4 item 2) has an accurate starting inventory instead of reconstructing one from the schema by hand, and so this repo has one place to re-check whenever a new table, column, or RPC starts collecting something about a real person.

Read with [LEGAL_BRIEFING.md](../legal/LEGAL_BRIEFING.md) (the issue map — COPPA, minors-as-payees, money transmitter, school footage) and [COMPANY_PHASES.md](../company/COMPANY_PHASES.md) (when the real Privacy Policy actually gets drafted, by counsel). This file answers "what do we actually collect today" so that conversation starts from fact, not guesswork.

---

## 1. What we collect, by category

| Category | Where (table / service) | Subject | Notes |
| --- | --- | --- | --- |
| Vault library foundation (VAULT-02, not applied) | `vault_library_settings`, `vault_creator_memberships`, `vault_viewer_memberships`, `vault_libraries`, `vault_collections`, `vault_items` | Owning profile, viewer profile, authorized staff | Independent finite creator/viewer capability records, publication/audience/order and existing-reel metadata references. No card/token/media URL or trusted billing issuer in this slice. RPC-only current-account boundaries; protected item metadata omitted from viewers. Owner metadata recovery separate from paid operation. Profile deletion cascades new membership/library/collection/item records; staff pause identity nulls on deletion. Complete export and retention decisions remain separately scoped before hosted activation; this source does not change existing v1 financial records or private Storage. |
| Notification preferences/inbox (NOTIFY-01, not applied) | `notification_preferences`, `notification_inbox`, `notification_inbox_snapshots`, `notification_account_activations` | Recipient account | All optional category emails start off; security verification/reset uses separate Auth service. Own RPC-only revisioned choices, read/archive timestamps and opaque account-bound mark-all cutoffs. Snapshots expire after1h, bounded to10 active/account; no click/open tracking. Existing Crew/challenge queues have separate controls. Owner-only preferences/inbox/enrollment/snapshots cascade on account deletion; formal export/erasure integration remains P1-01. |
| Notification delivery/audit (NOTIFY-01, not applied) | `notification_config`, `notification_events`, `notification_deliveries`, `notification_delivery_attempts`, `notification_admin_audit` | Recipient and authorized staff | Allowlisted UUID reference/event payload, fixed template, job/lease/provider reference and fixed codes; no arbitrary recipient/HTML in client requests. Verified address is read from Auth at send authorization, not returned in staff jobs. Deleted recipient delivery references becomeNULL; dedup/attempt/audit history retained pending counsel retention policy. No provider, scheduled worker or public unsubscribe endpoint configured; all optional mail blocked. No real mail executed. |
| Payment notification proof preparation (NOTIFY-01, not applied) | `notification_payment_contexts`, `notification_payment_observations` | Donation actor/athlete | Purpose-specific quote/allocation/processor references and verified event observations. Notification authority hard false, trusted runtime adapters and atomic canonical credit/outbox integration absent. Not proof of donation/refund accounting or receipt delivery. Existing client credit writer remains sole writer. Retention/export/deletion requirements need Finance/counsel review before enabling. |
| Payee verification (VERIFY-02, not applied) | `payee_verifications`, `payout_flag_overrides` | Adult athletes and guardians who would receive donations | **No SSN or document is stored**: Stripe collects the SSN / tax ID in its own onboarding; we keep yes/no results, the Stripe reference, reviewer and reason (CHECKs refuse SSN-shaped text). Telemetry strips SSN-shaped text (`lib/redact.ts`); `pnpm security:no-ssn` keeps SSN fields out of code. Retention: counsel / CPA (row AA). Need a place in the export / deletion plan (P1-01). |
| Guardian links, consent and supervision (MINOR-01, not applied) | `guardian_links`, `guardian_invites` (hashed codes), `guardian_invite_attempts`, `guardian_consents`, `guardian_approval_requests`, `supervision_events` | Teens 13–17 and adults who say they are their parent or guardian | No client table access. Consent records keep the typed name, relationship, permissions, form version and text hash, and are kept after account deletion for a period counsel sets (row AA). Retention: events 365 days, codes 30, wrong tries 2, decided approvals 90 (`admin_purge_minor_records`). The teen and the guardian see the same summary (counts, never who). Need a place in the export / deletion plan (P1-01). |
| Workout challenges (CHAL-01 part 1a, not applied) | `challenge_responses`, `challenge_nudges`, `challenge_mutes`, `challenge_badges`, `challenge_athlete_settings`, `challenge_sender_holds`, `challenge_admin_events` | Any signed-in account 13+, including minors and adults; the athlete whose workout it is | Preset responses only (no free text, no list of who responded; counts hidden below 5 and, on a minor athlete's post, shown only to the athlete and their guardian). Invites are Activity-only (never a push) between accepted friends; a dropped invite (mute, block, admin mute) is kept with `delivered = false` only so the limits count it, and the sender's export never shows it. The guardian summary shows a count of invites received in 7 days, never who. No client table access. Retention: invites 30 days (`admin_challenge_retention`), admin records 2 years; responses, mutes, badges and the setting while the account exists. Export: `challenge_export_my_data`; erasure: `admin_challenge_erase` / `challenge_erase_profile` and on-delete cascade (P1-01 should call `challenge_erase_profile`). LEGAL row AB. |
| Friend connections and blocks (PRIV-01, not applied) | `friendships`, `user_blocks` | Any signed-in user, including minors and adults | Visible only to the two parties (a decline is hidden from the requester); admins see counts, never who. Blocks are never shown to the blocked person. Need a place in the export / deletion plan (P1-01). |
| Identity (name, username, avatar, bio, social handles) | `profiles` | Any signed-in user; the avatar URL is also in `profiles_public` (guests) with **no hide switch**, and the `avatars` bucket is public — whether minors' photos should be visible to guests is open (WORK_QUEUE P1-02). Any signed-in user could overwrite any photo until `20261013230000` is applied | `bio`/`social_links` are self-authored, hideable per-field (`profile_visibility`) from other *users*, but the base `profiles` row is still publicly `SELECT`-able at the database layer (see §3). |
| Athlete roster identity (real name, jersey, school, physical measurables) | `players` | **Minors**, usually entered by an operator/admin, not the athlete | No sign-in or attestation required for a `players` row to exist — a minor can be named on the roster with zero account of their own. Publicly `SELECT`-able by design (fans browse rosters). |
| Athlete performance data | `athlete_career_stats`, `athlete_game_logs` | Minors | Tied to `player_id`; same public-read posture as `players`. |
| Video content | `reels` (`video_url`, `uploaded_by`, `player_id`) | Minors (subject), any signed-in user (uploader) | Free Highlights sit in a bucket with a public URL; Vault/Exclusive clips use a private bucket + short-lived signed URL (`reel_vault`, `resolvePlaybackUrl`). Video uploads have no EXIF/metadata stripping — see §3.3 (photo stories are the exception, next row). |
| Photo stories (photos + per-photo descriptions) — *new 2026-10-07, SQL not applied* | `reel_photos` (`image_path` (Storage path, not a URL), `description` ≤ 200 chars, `width`, `height`, `position`), `reels.media_type = 'photo_story'` / `photo_count`; public read through `reel_photos_feed` and `reels_feed.cover_path`; Storage `reels/{uploader uid}/stories/{reel id}/{position}-{timestamp}.jpg` | Minors (tagged athlete **and untagged people in the photo**), uploader | 1–10 photos per story, written only by RPC `set_reel_photos` (owner's own Storage folder, reel not removed). Base-table SELECT is uploader/admin; everyone else reads the view, which drops removed reels and gates `image_path` like `video_url`. **Bucket `reels` is public** — anyone with a URL can open a photo, and v1 offers no Vault photos for that reason. Descriptions are free text and can contain names or places. **Metadata rule:** location/camera data is removed before upload (see §3.3); not yet checked on real devices. Removing a story cascades the rows; the image files in Storage are not deleted by that cascade. Design: `design/PHOTO_STORIES_DESIGN.md`; legal: LEGAL_BRIEFING rows U, V. |
| Financial / payment records | `tips`, `subscriptions`, `sponsorships`, `disbursements`, `shop_orders` | Payer (any age) + minor recipient | Amounts, timestamps, and (for `tips`) *why* a gift happened (`origin`/`entry`/`source_label`). No card data ever touches the app's own tables — that stays with Stripe. |
| Location | `operator_checkins` (`latitude`, `longitude`) | Field operator (adult is not enforced: the demo PIN runs as `anon`; treat as possibly a minor until real operator sign-in) | Collected once per check-in via `expo-location`. Rounded to 2 decimals (~1 km) on the phone and again by a server trigger; the time is set by the server; removed automatically after 30 days (on every insert and every admin read; manual purge, minimum 7). No operator or gig is linked yet. Migration `20261013120000`, not applied. See §3 for the RLS gap fixed alongside this doc. |
| Behavioral / engagement | `reel_hype_votes`, `saved_reels`, `crew_follows`, `crew_push_queue`, `telemetry_logs`, `app_feedback` | Any signed-in user (and, for `telemetry_logs`/`app_feedback`, sometimes anonymous) | `telemetry_logs` rows are not foreign-keyed to a user id, and guests (no account) can insert them on purpose (browse-first). Row shape is bounded by CHECKs (`20260929190000_telemetry_logs_bounds.sql`, applied to staging): known event types, capped durations, text and payload sizes. Many small valid-looking rows are still possible; per-user logging is an open owner decision (`docs/STATE.md` §6 item 1) and needs Terms copy first. |
| Highlights interest picks (FEED-01, applied 2026-11-14 per saved records) | `user_feed_prefs` (`sports`, `schools`, `category_pref`, `personalization_on`) | Signed-in account owner only | Explicit picks used **only** to order that owner's Home Highlights feed. Owner-only RLS (SELECT/INSERT/UPDATE). Local FEED-PREFS-BOUNDS-01 limits future writes to three labels per field,160 Unicode characters each; historical invalid rows retained pending explicit owner review/validation. New migration not hosted-applied. Cascades on account deletion. **Not** used for ads or third-party targeting. Guests never write this table. Phase 2 on-device view/save/hide touches stay in AsyncStorage and stay OFF for ranking until counsel clears minors/retention/third-party/disclosure. Counsel still owes the published Privacy Policy line naming these picks. |
| Consent / age state | `profiles.age_confirmed_13_plus`, `profiles.birth_year` / `birth_month` / `birth_recorded_at` / `age_blocked_at` (MINOR-01, not applied), `players.parental_consent_approved` / `guardian_consent_at` | Minors (subject), parent (actor) | MINOR-01 replaces the self-attested 13+ boolean with birth month and year (no day): seen by the person and admins only (a guardian sees the band); never in public views or telemetry; self-correction only to a younger age, older through support with a reason. An under-13 entry closes the account and queues the sign-in for deletion. Custodial setup separately collects exact athlete DOB in `athlete_birthdates`; see the next row and §4. |
| Custodial identity and approvals | `athlete_birthdates`, `custodial_accounts`, `custodial_withdrawals` | Athlete + linked guardian | Guardian supplies `birth_date` for handover calculations (`guardian_setup_custodial`); `entered_by`/time, guardian link, Stripe account reference, bank-name attestation, withdrawal amount/note and decision are retained. DOB table is separated from public rosters; `custodial_role` gates SELECT to linked guardian, verified athlete or admin. Exact retention and correction procedure need scoping. September SQL is recorded applied to staging only. |
| Verification and school contact | `verification_requests`, `school_confirmers`, `athlete_vouches` | Athlete/requester, school AD/coach, teammates | Claim sport/class/jersey, school contact name/email, token hash and expiry, hashed meeting code/attempts, confirmer identity/decision notes, and teammate-vouch links. School confirmer reads are admin-only; verification request and vouch access must be covered in the export/retention review. |
| Account mentions and content reports | `reel_account_tags`, `reel_reports`, `reels.attested_at` / `rights_version` | Tagged account, uploader, reporter, filmed athlete | Mentions retain profile/clip links, confirmation status and timestamps; confirmed tags are public, pending tags limited to tagged account/uploader via policies and RPCs. Reports retain reporter UUID, reason and time with admin-only SELECT. Account-tag SQL remains unapplied; report SQL exists in canonical schema. |
| Coach-level workout label (SAFETY-01, written 2026-10-16, not applied) | `reels.safety_label`, `beyond_posts.safety_label`, `safety_label_events` | Uploader, filmed athlete, admin actor | The label is public on the clip. The audit row keeps who changed it, the reason and the time. Admin read. RPC writes only. A “Risky without a coach” report uses the existing report row and does not hide the clip. |
| Rally and thank-you records | `rallies`, `donation_thanks` | Athlete, guardian, donor | Goal/story and approval state, donation links, preset thanks and optional clip references. Include these relationships when scoping account export or deletion. September SQL is recorded applied to staging only. |
| Failed photo-story removal intent (app repair, 2026-10-20; cleanup SQL not applied) | AsyncStorage `@tapuai/photo-cleanup/{auth-user-uuid}/{reel-uuid}` = `1`; server `reels.photo_cleanup_pending` | Uploader | PHOTO_STORIES owns this functional queue. Only existing owner/reel IDs; no caption, URI, media or telemetry/session identifiers. Unencrypted on-device; retained across sign-out for that owner only, until server-confirmed removed/already-published or app/device data removal. Up to 25 resumed per Upload open. Failures retain intent; account closure/abandoned accounts and app data loss require separate governed reconciliation. No timed retention job or new telemetry collection. See [repair contract](design/PHOTO_STORIES_DESIGN.md#failed-upload-cleanup-repair--2026-10-20). |
| Existing Connect convenience cache (client repair, 2026-10-20) | AsyncStorage `tapuai.stripeConnect.{auth-user-id}` | Signed-in payee | CONNECT owns the existing account-id/onboarding/transfer-flag cache. Unencrypted device storage; no identity/TIN, bank data, JWT or link URL is written. No timed expiry; existing records remain until overwritten or app/device data removal. Legacy cache rendering requires current account lifetime and matching current-profile Stripe binding; fresh API status may fill a missing profile only within the same account lifetime. Explicit profile booleans win. Cache never waives first-onboarding Terms or authorizes server payouts. IO failures are best-effort. The new account-lifetime guard is memory-only, adds no persisted identifier or telemetry, and is not a server authorization control. |
| Checkout/MFA operation lifetime (UX-13) | Existing session JWT/refresh/session storage, ephemeral matching-token clients and memory-only publication scope | Initiating signed-in account | AUTH/COMMERCE owns captured credentials only in memory; no new credential field, log, collection or database permission. Actor checks before HTTP and private UI publication, guarded existing Auth storage/cookie publication and Auth subscriber admission prevent outgoing operations from adopting another account. Explicitly scoped verified-session GET/user HTTP failures stop before global SDK error parsing can remove an incoming session; ordinary unscoped Auth/sign-out handling remains. Payment already-completed status remains terminal; SDK raw notifications and hosted provider behavior are separate evidence boundaries. |
| Athlete onboarding convenience cache (UX-13) | AsyncStorage `tapuai.athleteOnboarding.{auth-user-id}` (existing base key; exact constant in `lib/teams.ts`) | Signed-in athlete; legacy unowned key is guest-only | AUTH/ATHLETE_VERIFICATION owns school/team/sport/class convenience payload. Configured writes publish own cache after confirmed profile save; a failed attempt retains previous own cache. Signed-in hydration never imports the unowned legacy payload. No new school data field/server retention/export duty; formal device-cache erasure/export remains P1-01. |
| Device-local queue (APP-REPAIR-01) | `AsyncStorage` (`tapuai.offlineQueue`) | Originating signed-in user | Stores `actorUserId`, action id/time and pending Aura/hype-clear/cheer/bookmark/report payload; an Aura `userId` is a distinct award target. Unencrypted. Only the active resolved actor's rows replay; other-account and older unattributed rows are held and never assigned to the next login. No timed expiry; removed on completed/refused replay, replacement/undo, explicit QA device-wide discard or device/app data removal. QA sees current-account targets plus a count of held rows; old account frames/reads are rejected. Session JWTs remain only in the ephemeral request client, never queue storage/logs. Issued original-actor requests may complete; existing RLS applies. Formal export/erasure integration remains open. |
| Device-local cheer choice (APP-REPAIR-01) | `AsyncStorage` (`tapuai.cheerVote.{auth-user-id}.{slug}`) | Signed-in fan | Stores home/away choice per account and poll; stale reads cannot overwrite newer taps. Legacy accountless `tapuai.cheerVote.{slug}` keys are ignored and never adopted by a later sign-in. Unencrypted, no new expiry/automatic erasure; retained until overwritten or app/device data removal. No token or new telemetry field is stored. |

### Public game venues (LOCAL-02, 2026-10-21)

`games.venue`, `venue_school`, `venue_address` and `venue_notes` describe a public sporting
venue for one game. Admins enter/correct/clear them; guests and fans can read them with the
existing game row. They must not contain private homes, attendee whereabouts or operator GPS.
No fan location permission, tracking or new account/location identifier is collected. Venue
information follows existing game retention; no new timed retention process is created.

Get directions sends only the selected public address to Apple Maps (iOS) or Google Maps
(Android/web) on an explicit tap; the provider applies its own location/privacy choices.
Tapua'i does not read that provider's location or route. Existing telemetry may record only
fixed `local_directions` / `local_directions_open_failed` event codes with surface `local`,
never game identity, school/address/note, destination URL or raw provider exception. A tap
records intent, not navigation success or attendance. Hosted delivery/consent remains governed
by existing telemetry rules. Written venue SQL is not hosted activation; see [LOCAL-02](../agents/LOCAL-02.md).

### Telemetry delivery and local health (HEALTH-01)

The 2026-10-13 local repair keeps the existing `TelemetryEvent` / `track*` API and
`telemetry_logs` row fields, database permissions and guest insertion posture unchanged.
`TelemetryManager` still sends supplied `video_id`, `channel`, `step`, durations, attempts and
`payload: Record<string, unknown>`; it does not redact or inspect personal contents in that
payload. Existing SQL CHECKs bound types/text/payload size on the database that has them applied,
not consent or semantic safety. Source owners must avoid personal/private contents under the
[safe-log contract](ENGINEERING_SUPPORT.md#pairing-and-safe-logs). No privacy certification is
established by this delivery repair.

The client holds at most 120 queued-plus-active row reservations and sends batches of at most
15 with a ten-second caller timeout. This bounds row count, not per-row payload bytes. Timed-out
or otherwise uncertain INSERTs are counted and never replayed; they may have committed remotely.
An abort-ignoring request can retain its attempted raw payload until HTTP settlement and blocks
new sends in that instance. The ordinary queue is memory-only; it does not become an encrypted
or durable store. Disposal discards queued rows and requests abort; process exit/singleton
reset loses the local history. `getInstance()` keeps a disposed singleton inert; it does not
automatically replace it while an older transport could still be unresolved.

`getHealth(): TelemetryHealthSnapshot` exposes only frozen counters, fixed phase/failure codes,
capacity/batch/timeout values and local success/failure timestamps. It exposes no event bodies,
queued rows, identifiers, credentials or raw provider error. This diagnostic is process-local,
not a new persisted telemetry table or personal-data export. The existing QA desk samples it
on focus/refresh and after offline replay, recording the local sample time; telemetry digest and
OfflineQueue reads keep separate error/unread states. Two fixed global slots retain only a
pending flag per source across refresh/focus/remount/development reload: no response body,
actor identity or previous result is cached/reused there. A ten-second UI timeout does not
cancel the underlying read or release its slot; only actual settlement does. Old results remain
with their original caller and cannot populate a later generation. Repair writes retain their
locks and show unconfirmed status until actual settlement, without timeout replay. These
controls add no persisted collection or change to existing event payload access. Its counters/timestamps are not
proof of hosted retention, fleet coverage, consent or durable crash recovery. See
[HEALTH-01](../agents/HEALTH-01.md) for actual local checks and DATA_GOVERNANCE's export/reader
impact review. TELEMETRY/BACKEND retain hosted-delivery work; PRIVACY_ENGINEERING and the
owner/counsel retain payload, access, consent and retention decisions.

---

## 2. Who we share data with

**Public sport identity (2026-10-07, prepared):** `profiles_public.athlete_sport` adds the selected sport only for linked athlete accounts, so public hero/Stats/Aura agree. Existing bio/social/stat visibility rules remain; no private numeric stats or financial fields are added. Migration `20261007211500_public_profile_sport.sql` is local and unapplied.

- **Stripe** — email (for Connect account contact), a Supabase-generated user id in metadata, and payment amounts. No name, DOB, or tax id is sent by this app's code (`createStripeAccount.ts`, `createPaymentIntent.ts`, `payouts.ts`). Stripe Connect Express accounts are built as **US individual** accounts — `LEGAL_BRIEFING.md` §5 already flags this as a likely mismatch for a 16-year-old payee; `COMPANY_PHASES.md` §B2 has the parent-as-payee redesign this needs before minors connect their own account.
- **Supabase Storage** — raw video, avatar and image bytes, uploaded verbatim with no metadata stripping, **except photo-story photos**, which are re-encoded and stripped of JPEG metadata first (§3.3). Supabase Auth also holds the sign-in email (password, magic link, or the Apple/Google token exchanged in `apps/mobile/src/frontend/lib/auth.ts`).
- **Apple** — Sign in with Apple requests email and full name, then the identity token is sent to Supabase Auth (`signInWithApple` in that file).
- **Google** — Google sign-in opens Google’s page through Supabase Auth (`signInWithGoogle` in that file).
- No analytics SDK, ad network, or data broker is listed in `apps/mobile/package.json` or `apps/admin-portal/package.json` (checked 2026-10-10). `apps/mobile/app.json` sets `updates.url` to Expo’s update service, and app source does not import `expo-updates`. This check did not confirm that address receives personal data.

---

## 3. Concrete gaps found (2026-09-28 audit; inventory corrected from local code 2026-10-07)

These are structural/engineering facts, not legal conclusions — counsel decides which ones are legally required to fix and on what timeline.

1. **Fixed in SQL, not yet applied:** `operator_checkins` (GPS coordinates) had a policy of `using (true) with check (true)` — no role check at all, weaker than its own sibling table `operator_gigs`. Any signed-in account, not just an operator, could read every check-in's location or write fabricated ones. `supabase/migrations/20261002120000_operator_checkins_role_check.sql` brings it to parity with `operator_gigs`'s existing (already-documented, already-accepted-for-internal-testing) anon/operator/admin check — see `docs/product/ROADMAP.md`'s Phase 5 "First hard blocker" note, which this now matches rather than falls short of. Not applied to any Supabase project yet.
2. **Not fixed, needs a product decision:** `profiles` and `players` both keep a blanket `using (true)` SELECT policy — the entire row, including `profiles.stripe_connect_id`, is publicly readable. This is the same gap `docs/product/ROADMAP.md` Phase 0 item 4 already tracks; the `profiles_public` view added for the bio/social-links feature (Round 34) does **not** close it. `players`' openness is a separate, more defensible case — school rosters are meant to be publicly browsable — but a minor's physical measurables (height/weight/40-yard time) being part of that public row is worth a specific counsel read.
3. **Partly fixed (photos only, 2026-10-07; device check pending):** photo-story photos are stripped before upload — picker `exif: false`, native JPEG re-encoding when available, then `stripJpegMetadata` (`services/MediaUploadService.ts`) drops original APP1–APP13, APP15, comment segments and anything after the image end (EXIF/GPS, camera data, XMP, IPTC, ICC, maker notes), keeping APP0, APP14 (colour) and the image data. If the original EXIF Orientation is not 1, the cleaner writes a minimal APP1 containing only that orientation tag; GPS and camera fields are not retained. A photo that is not a well-formed JPEG is refused rather than uploaded uncleaned. Existing `MediaUploadService.test.ts` cases cover the byte rules, including orientation-only APP1 output. **Gap:** nobody has yet confirmed on real iPhones and Android phones that no location survives and that orientation is still right after stripping (DEVICE_QA). **Still not fixed:** videos and avatars have no EXIF/location stripping — a camera-recorded Highlight can carry embedded GPS in its raw file, uploaded unmodified to a bucket with a public URL for free clips. Stripping video metadata is a bounded engineering task (re-encode or strip server-side, or client-side before upload) whenever it's prioritized.
4. **Not fixed, needs a product + legal decision:** no account-deletion or personal-data-export path exists in the app. Re-checked 2026-10-10: no account-export or account-deletion screen or RPC. Building this is a real feature, not a quick patch, because deletion has to decide what happens to rows a deleted user is linked to that other people depend on (a `tips` row an athlete's accounting relies on, a `players` row other fans follow, a `reels` row tagging someone else). A reasonable shape once scoped: soft-delete/anonymize `profiles` (null out `full_name`/`avatar_url`/`bio`, keep the row for FK integrity) rather than hard-delete, keep financial records (`tips`, `disbursements`) intact for the athlete's own accounting and any tax reporting, and let the requester see exactly what would be kept and why before confirming.
5. **Not fixed, already known:** `players` rows (a minor's name, school, physical stats) can exist with no linked `profiles`/auth account and no attestation of any kind — the 13+ checkbox on `profiles.age_confirmed_13_plus` never applies to a roster entry an operator or admin creates directly.
6. **Not fixed, already known and explicitly out of scope for engineering to build unprompted:** no CSAM/content-moderation vendor pipeline; current app has rights attestations, `reel_reports` reason records, role/threshold-based `reels.is_flagged`, and admin moderation — `docs/legal/LEGAL_BRIEFING.md` and `docs/company/COMPANY_PHASES.md` already say this is "a vendor plus a policy," not a schema change.

---

## 4. Recommended structure (for counsel to review, not a certification)

A product shape for counsel to review. This section does not say which statute applies, and it is not a certification:

1. **Data minimization, current MINOR-01 source** — sign-up uses birth month and year; unknown age denies restricted actions and under-13 is refused/closed. This replaces the earlier self-attested 13+ checkbox; the age claim and guardian link are not independent identity or legal-guardianship proof. Custodial setup collects exact athlete DOB separately to calculate handover age; this is an existing exception, not a new feature. Counsel and PRIVACY / CUSTODIAL must review necessity, access, correction and retention. Prefer booleans wherever they meet the product need.
2. **Separate the athlete's public identity from their account.** A `players` row is roster/public-identity data (name, school, jersey) that the product needs to be public for fans to find and follow. Personal *account* data (email, payment info, consent state) should stay behind the `profiles`/auth boundary it already does — the open item is narrowing what of `profiles` itself is public (§3.2), not making rosters private.
3. **Collect location only for the purpose stated, and only from the role that needs it.** `operator_checkins` is scoped correctly in *purpose* (a gig check-in) — item §3.1 closes the *access* gap; a retention limit (e.g., purge check-ins after a season) is a reasonable next step once a product owner decides how long that data is actually useful. **2026-10-13 (DATA-01-F3):** the master data map shows nothing in the app reads `operator_checkins` at all, so the location is collected with no use yet; OPERATOR and PRIVACY_ENGINEERING decide between a reader with a retention limit and not collecting it ([DATA_GOVERNANCE.md](DATA_GOVERNANCE.md)). **Closed locally the same day:** the Live games desk reads check-ins only through `admin_list_operator_checkins`, which rounds location to two decimals (about 1 km), Direct table reads are closed for every client (insert-only policy). **PRIVACY_ENGINEERING decided 2026-10-13: 30 days, automatic.** The check-in has no current purpose (paid gigs are Wave 3) and operators may be minors, so the database stores location already rounded to two decimals, sets the time itself (a client-sent future date could otherwise dodge expiry), and deletes check-ins older than 30 days on every insert and every admin read through one function, `expire_operator_checkins`; `admin_purge_operator_checkins` clears sooner (minimum 7). Wave 3 should record a server-computed at-venue yes/no rather than coordinates. Migration `20261013120000` is written, not applied (replayed 46/46).
4. **A visible way to export what is held and to delete an account.** Neither path is built (§3.4). Counsel decides whether any statute requires them and what records must be kept. This file does not make that decision.
5. **Strip or avoid collecting metadata the product doesn't need.** EXIF/location in an uploaded video is a byproduct of the phone's camera, not something the product asks for — stripping it (§3.3) removes a category of personal data with no feature cost.
6. **Consent for a minor's data should be a real, re-checkable record, not a single boolean set once.** `players.parental_consent_approved` is already named in `docs/company/COMPANY_PHASES.md` §L4 item 3 as needing to become more than a boolean — this doc adds no new requirement there, just cites it as directly relevant to this same data-map exercise.

---

## 5. Keeping this current

Whenever a new table, column, Storage bucket, or RPC starts holding personal data about a real person, add a row to §1 here in the same pass — mirroring how `docs/product/ROADMAP.md`'s security sweep gets re-run when a new table/RPC/Realtime channel lands. This file and that one should stay siblings: one asks "can this be faked or stolen," the other asks "should we be holding this at all, and for how long."

## CHAL-01 safeguard delta — October15Denver, local implementation

`challenge_response_quota` stores only canonical responder UUID, opaque workout UUID and server last-response time. It enforces50distinct workouts/rolling24h regardless of current response/reel deletion. Own data export includes it; writes/admin retention purge expiry. Privileged support erasure/profile deletion clears it as an explicit exception. Retention is invoked, not a scheduled deployed processor. Trusted audit identity redaction preserves action/time/reason/detail; admin free-text reasons are not promised anonymous or fully erased. All15 public challenge endpoints require caller-captured canonical actor matched against actual nonclosed session; no UUID supplies authority. Admin/client request/access epochs also reject known-closed account data and late actions. No extra behavioral telemetry, fitness/body inference or public responder ranking.

## Beyond the Game private contribution data (BEYOND-01)

New private category/caption/audience/revision and exact media metadata join required rights/safety version/time attestations; pending posts are visible only to exact owner, current eligible reviewer and existing supervision scope. Teens/unknown friends-only; under13/not_given submissions denied. Approved distribution still rechecks current owner privacy, blocks, age/closure and accepted friendship. No arbitrary athlete/payee association, money/chat, body/medical inference or new behavioral telemetry.

Storage keeps immutable auth-user/post/media paths; JWT-pinned operations avoid borrowing another account's token, and caller/request epochs discard outgoing results.60s signed access follows exact server authorization; delivered bytes cannot be recalled. Re-encoding/compression is metadata hygiene, not content consent. Versioned attestation text remains a human counsel/Utah pilot review item.

Removal/report hides distribution immediately. Reports include own reporter/post/reason/time and are protected for review. Own export is bounded/cursored per posts/reports/quota section. Support erasure anonymizes up to50posts per call and retains private object paths until catalog/provider deletion is confirmed; a survivingaccount's privilegedquota reset is an explicit exception. Auth/profile deletion triggers the same path-preserving anonymization. Cleanup is explicit, may partially fail, and requires current-open-admin Storage read/delete capability for removed objects; no participant restored preview.

Drafts expire after24h, quota rows purge after35days on writes/admin retention. Retention is not a deployed processor. Minimal action/time audit retention is not asserted as a legal approval; privileged erasure sanitizes corresponding identity/reasons. Provider bytes, backups, native preprocessing, Content Rights and law/school/guardian rollout remain verification tasks.

Beyond legacy discovery is an actor-bound bounded minimal card read, with both uploader/athlete current privacy and closure checks and applicable teen consent. It returns no media URL/full profile and uses existing profile/support destinations; no new storage or telemetry.
## FUN-01 / QUIZ-01 — closed local pilot data paths

Written/replayed locally; migrations and media API are not deployed. Approved tester lists are empty by default; campaign/testing quiz enable remains explicit and production mode unavailable. [Fan Zone design](design/FAN_ZONE_DESIGN.md) and [Quiz design](design/SPORT_POP_QUIZ_DESIGN.md) define actual boundaries.

| Path | What is gathered / purpose | Access and lifecycle |
| --- | --- | --- |
| Fan entry/media | Canonical account, short chosen alias/caption, filming-rights confirmation, server-reserved revision path, sanitized MP4 digest/bytes/duration and review status | Private owner/active linked guardian/admin review; accepted exact-consented candidates only to approved test audience. No new profile visibility, athlete tagging, school/payee setup or public bucket. Known metadata removal cannot redact depicted people/private conversations; rights/subject permission need content/counsel review. |
| Entry permission | Entrant assent, exact revision/digest/alias/caption/campaign/audience/no-reuse/form scope, guardian actor and specific confirmed link, authoritative events | Generic public-profile/payment consent does not substitute; material changes/withdraw/revoke/end-link deny subsequent authorization. Link is supervision, not independently verified legal guardianship. Immutable receipts; full counsel retention/deletion scope still pending. |
| Ballot/retry | One account/window candidate choice, version, request binding, invalidation rationale and result audit | Own current ballot only to fan; restricted corrective admin data; no public voter identity/running totals. Mutations bounded60/window, retry receipts expire30days after vote close; explicit service cleanup function, no active scheduler. |
| Safety/removal case | Limited report/appeal/deletion text, reporter account if signed in, SHA-256 secret receipt hash/expiry and private staff disposition | Secret access30days; no reporter/case text in public/Growth data. Actual media removal completes only after all entry revisions absent; withdrawal alone is not deletion. Account deletion/orphan storage, full case/consent/audit retention and hosted cleanup/recovery require separate verified release handling. |
| Voluntary service | Own preset reflection/receipt and time | Private, deletable, no beneficiary photos/location/free-text proof; service and posting never required for money or badges. |
| Weekly sport quiz | Approved question version once per account UTC week, optional skip, selected option/explanation/completion request and private Sport Learner badge/correction | Own records; no correct option exposed before own completion; wrong answer still earns noncash completion acknowledgment. No wallet/Aura, public proficiency rank, payment/voting link, push/fingerprinting, extra age/identity enrichment or new Growth tracking. Admin reports aggregate counts and versioned content, not participant answers/identity. |
| Playback/API | Bearer header and authorized bounded video bytes | Server-only service key, no signed/token-query URL, no-store. Browser fetches an owned object URL (released on exit/replacement); native uses headers. Already delivered/saved/buffered bytes cannot be recalled. API origin/deployment/key/ranges/devices/storage/cost/abuse remain release gates. |

Source ownership is in data-ownership.json / generated DATA_MAP, including the private Storage policy helper namespace. Restrictive closed-account policies supplement RPC actor guards. Data export/retention/deletion notices require counsel/user rights scoping before rollout; new collection is not justified by a passing local gate alone.

## QUIZ-03 — trivia play together (written, not applied)

Migration `20261014160000_trivia_play_together.sql`; design [TRIVIA_PLAY_TOGETHER_DESIGN](design/TRIVIA_PLAY_TOGETHER_DESIGN.md) §9. Settings paused, testing-only, empty cohort; `trivia.groups` and `trivia.images` off.

| Path | What is gathered / purpose | Access and lifecycle |
| --- | --- | --- |
| Round items | Per question of a weekly round: question version, issue/deadline time, chosen option, status, correction reason | Own history only (closed items); admin sees counts. Erased with learning history; cascades on account deletion. Exposures still record every issued family. |
| Badges | Trivia Explorer (week), sport explorer (lifetime per sport), Family Challenger (week), Season Learner (quarter); visibility private or groups | Private by default; a member opts a badge in to their own groups' pages. Noncash, no Aura/money/votes. Erased with history; a correction can void. |
| Season recap | Computed from own rounds; nothing new stored | Own data only. |
| Groups and members | Preset group name, optional sport theme, owner, member account ids, join time, removal reason | Members see first names (teens first name only), a played-this-week mark and group totals (facts hidden until 3 members played, then rounded to 5s); the creator gets an opaque per-group reference per member for removal, never a profile id. No search, listing, messaging, answers, times or per-member counts. A closed group or a closed (under-13) account shows no members. Teen rules are re-checked after age corrections, setting changes, unfriends, ended guardian links and on reads (birthdays). Leaving deletes the row; creator/block/admin removal keeps a rejoin bar until the group is purged 35 days after closing. A deleted creator hands the group to the oldest member or it dissolves. |
| Group codes | SHA-256 hash of an 8-character code, 7-day expiry | Plain code shown once to the creator; dies when full, rotates on removal, purged on expiry. |
| Join attempts | Account, group (if the code matched), outcome, refusal reason (`teen_rule`, `blocked`, `full`, `removed`, `closed`) | Rate limits and the admin case view only; joiner always sees one ordinary refusal. Kept through history erasure (like the week guard) so limits and safety evidence survive; purged after 35 days. |
| Group-week sets | Five question versions per group per week, drawn without reading member exposures | Never shown as overlap or replacement; purged at week end + 35 days or when the group dissolves on erasure. |
| Group case log | Reports (fixed reason, reporter account), admin case views with reason, removals, block removals, hand-overs | Admins only, append-only; survives group purge; account deletion nulls the account ids. Retention period for counsel to set (no automatic purge yet). |
| Guardian supervision | Count of a teen's active trivia groups; joined / left events with no detail | Same for teen and guardian (MINOR-01 summary); no group names, members or pages. Events follow MINOR-01's 365-day rule. |
| Image questions (schema only) | Media path, licence, source, attribution, alt text, size, no-person / no-marks / EXIF-stripped attestations, second-admin reviewer and time | Admin desk only; approval refused while `trivia.images` is off or until a different admin records the rights review; no bucket or delivery in this build. |

## QUIZ-04 — Life Playbook and personal progress (written, not applied)

Migrations `20261014180000_life_playbook.sql` and `20261014190000_life_playbook_bank.sql`; design [LIFE_PLAYBOOK_DESIGN](design/LIFE_PLAYBOOK_DESIGN.md) §7 as simplified by §8 (owner, 2026-10-15: simple facts, one-admin approval, four 13+ chapters, no money figures). `trivia.life` starts off; settings stay paused, testing-only, empty cohort. Life questions never ask about the player's own money, income, debts, family or taxes, and answers are stored exactly like other trivia (no extra fields, no financial profiling, no segmentation by answers).

| Path | What is gathered / purpose | Access and lifecycle |
| --- | --- | --- |
| Life opt-in | `life_opt_in`, Life notice version, opt-in time, CAS version on the account's trivia preferences | Private: only the account's own Life reads return it; the trivia snapshot and admin desk never show it per person (admin sees a count only at 10 or more). Kept through history erasure (it is a setting); account deletion cascades. Not audited. |
| Round kinds | `round_kind` on rounds, weekly guards and recovery receipts | Same retention as QUIZ-02/03 records; a guard per kind survives erasure for its 35 days. |
| Levels | Highest level reached per account and per Life chapter, with the time reached | Private to the account; only goes up; removed by history erasure or account deletion. Admin sees level counts with cells under 10 hidden. |
| Life badges | One `<Chapter> Playbook` badge per chapter at Varsity | Always private; cannot be shown on group pages; erased with history. |
| Admin Life statistics | Computed on read: per-question answer counts and share choosing the approved answer, players per age band × chapter, level counts | Aggregate only: per-question numbers need ≥ 20 players; any cell under 10 is hidden; no per-user drill-down, no ids. Age band is the account's current band. The removed reviewer grants and CPA sign-offs (2026-10-15) never stored any data: they were dropped before the migration was applied. |

## QUIZ-05 — fresh questions: fun facts, reports and self-healing (written, not applied)

Migration `20261015210000_trivia_fresh_questions.sql`; design [TRIVIA_FRESH_QUESTIONS_DESIGN](design/TRIVIA_FRESH_QUESTIONS_DESIGN.md) §6. `trivia.athlete_questions` starts off with a 0% share; trivia stays paused, testing-only, empty cohort. **Fun facts are minors' personal data when the athlete is 13–17** (LEGAL row AC).

| Path | What is gathered / purpose | Access and lifecycle |
| --- | --- | --- |
| Fun facts (`quiz_athlete_facts`) | The athlete's short answer to one of six preset prompts (2–40 characters, server-filtered), status, guardian and admin decisions with reason codes, look reasons | Text only in this table; question rows hold `{answer}` / `{name}` and are filled per viewer at read time. Seen by the athlete, their supervising guardian (to decide, under 16), admins (to decide) and viewers the `fun_facts` audience allows (default friends; 13–15 capped at friends; followers or Learn-card starters; never across a block; verified athletes only). Cleared to null at once on withdrawal (athlete only), unlinking, an under-13 block; deleted with the account. Declined text is purged 30 days after the decision by the retention action (the decision and reason code stay; security review 2026-10-15). Never in the audit log; the athlete's export (`quiz_fact_export`) lists every fact and decision. |
| `fun_facts` audience | Per-item audience in `profiles.profile_audience` (PRIV-01) | Set by the account; default friends. |
| Guardian approval | MINOR-01 `guardian_approval_requests` row with `change_key = fun_fact:<id>`; supervision event `approval_requested` / `approval_decided` (detail `fun_fact`, no text) | Same retention as MINOR-01 approvals (365-day events). Supervision summary shows `fun_facts_shared` (a count). |
| Athlete counts | Computed on read: distinct fans per completed month who saw the fact revealed | Buckets 5+ / 10+ / 25+, null under 5; the athlete, guardians, admins and the testing group never counted; never who; never public, on boards or in Aura. |
| Question reports (`sport_quiz_reports`) | Reporter, question, fixed reason, counted / why not | Reporter id cleared at 90 days, row deleted at 180 (`quiz_admin_retention`); erasure removes the reporter's own reports; admins see counts by reason only, never the reporter. |
| Self-heal stats (`sport_quiz_question_stats`) | Per question version: distinct responders, right, time-outs, flags, difficulty, pause state | Aggregates only; responders and percentages shown to admins only from 30 accounts (above the Life ≥ 20 threshold); admins and the author excluded. Kept with the question. |
| Shown order (`sport_quiz_round_items.shown_order`, `answered_position`) | The order the options were shown and the position tapped | Part of the round record: same retention and erasure as QUIZ-03 items. |
| Learn-card athlete (`sport_quiz_attempts.learn_athlete_id`) | Which athlete's card started a personal round | Part of the round record; erased with history; set null if the athlete account is deleted. |
| Bulk imports (`sport_quiz_imports`) | Admin, reason, row totals | Admin content record; no participant data. |


## VERIFY-02 — per-athlete bank setup preparation (2026-10-21, local source only)

Migration `20261021120000_connect_account_context.sql` adds service-only context/save functions,
using existing records and fields. Guardian setup writes only the selected athlete's
`custodial_accounts.stripe_connect_id` and provider capability flag; self setup writes the adult
athlete profile's existing binding/flags. Context rechecks recorded age, ownership, confirmed
link/consent, reviewed relationship and handover; save repeats those checks after provider awaits.
No new table, column, bank details, SSN, documents or telemetry identity is collected. Provider
metadata associates the existing auth actor, payee profile and selected athlete with that account.

Guardian status is memory-only and bound to the account/athlete lifetime. Existing athlete
owner-keyed capability cache and legal acknowledgment keys retain their format. Configured signed
Terms acceptance requires the matching current server record, with cache best-effort only after
confirmation. A changed account's KYC supersession is limited to its prior provider reference;
unrelated guardian accounts remain current. Capability flags are not verified identity/TIN.
Existing retention/export/deletion and legal/CPA gaps above remain; no new retention claim.

SQL execution, hosted grants/providers and real-family operation are unverified. Guardian consent
is draft, so the prepared walkthrough uses synthetic internal fixtures. Payouts stay blocked.
See [payee plan §10](design/PAYEE_VERIFICATION_PLAN.md#10-google-account-to-stripe-test-bank-preparation--2026-10-21-in-progress).

### Any-account Crew (PROFILE-CREW-02, local/unapplied)

Private `account_follows` profile-ID relationships complement existing athlete
`crew_follows`; no raw graph is granted to app roles. Registered-actor RPCs apply
blocking and existing list/item privacy before search, counts and pages. Counts
are capped5000 and marked as a floor; denied counts remain unknown. Explicit
following boosts only already-visible/entitled candidate posts from followed
authors; no follower-behavior collection or ad targeting. Following does not
create friendship or grant private profile/Vault access.

Relationships remain until explicit unfollow or physical profile deletion
(cascading profile/Auth deletion locally tested). App account deletion submits
a staff request, not immediate erasure. Complete personal-data export integration
for account edges is pending with PRIVACY_ENGINEERING and existing staff support;
privacy-filtered Crew pages are not a complete export. No new retention analytics
or push delivery is claimed. Owner staging migration/re-query remain pending.

## PROTOCOL-FLOW-01 — account lifetime and operational limits (2026-12-01)

Database-own-account RLS did not prevent a late feed-preference result from
rendering under a new account. The hook/helper repair binds reads and saves to a
captured current actor, isolates rendered preferences, implicit projection and
prompt state, and ignores departed/serial-stale replies. A failed device prompt
marker must not discard a server-confirmed opt-out. No new collector is activated.

Media upload review extends the same initiating-actor transport rule through
picker, encoding, Storage fallback and profile/reel writes; UI masking alone
cannot bind an HTTP request. Exact source/test acceptance is in the audit; hosted
Storage/RLS/device encoding and public URL revocation remain separate. Authorized
fan/athlete/roster and Crew-row photo previews reuse the masked already-displayed
URI; previously known public URLs are not revoked by UI masking.

Existing optional Phase2 completed-view/save/hide-intent records now use
`tapuai.feedViewTouches.<userId>`, `tapuai.feedSaveTouches.<userId>` and
`tapuai.feedHideAthletes.<userId>` only for a captured current registered account.
Per-key writes serialize and recheck lifetime; missing/anonymous/departed actors
neither read nor dispatch writes. View/save histories retain the existing200-entry
caps; hide demotions retain the existing30-day expiry. Unassigned device-global
legacy keys are never read, migrated, attributed or deleted. Actual Hide-from-feed
storage remains device-wide and separate. The existing server view RPC also binds
to its initiating actor; scheduling is not proof of a counted server view.
Source collection remains default off. Actual Legal/Privacy/Safety activation,
legacy retention, clear/export/erasure and running-environment settings remain open.
Complete own-data export and staff erasure integration remain open; an account
request is not immediate physical deletion or a complete graph export.

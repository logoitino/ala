<!-- All-booster interaction and published business link work; admin checkpoint precedes fan implementation. -->
# BOOSTER-DETAIL-01 — all-booster details and business discovery

**Current disposition:** local source/checks complete; staging migration, business-approved publication and current device acceptance remain with the operator.


## Owner choice and intended flow

Owner reports that Top Aura Boosters opens a popup while ordinary Team boosters do not. Source confirms regular card/search selection only highlights and scrolls the sponsor. Owner then explicitly requests all three additions: existing Ala account profile, Share and public business/contact links, and asks whether this is common sponsorship practice.

All active regular sponsor cards and matching search results will open an accessible detail sheet with current logo/name, published tier and school/team. Eligible real listings may link to their explicitly mapped Ala account, share their listing, open their published HTTPS business website, or initiate contact from validated public business email/phone. School/team poll discovery reuses the current filter and obeys its flag. A short How boosters work explanation connects business visibility with school communities and keeps paid placement distinct from athlete gifts. No return-on-spend, business verification, paid-delivery or new Aura reward is promised.

Top Aura fans and paid business listings keep their existing source meanings. Do not infer a business account from its name or Auth user ID. Demos are labeled samples and cannot acquire real profile/contact/share actions from a fabricated row.

## Assignment and admin-first boundary

Root outside Codex session01a1fa24-77a1-7341-9c2e-28a3fb5cc352 owns BoostersTool, control/portal maps, registry, Local route/card/detail UI and integration docs/tests. Existing outside `profile_crew_backend` owns new nullable SQL/type/validation/admin writer and backend tests/Data map. Existing outside `guest_access_review` independently reviews source, privacy, admin contracts and frozen corrections. These are actual outside executors, not pinned-role, Counsel or formal QA acceptance. Preserve835c59d and all concurrent UX-30–37/Profile repair changes; no provider/role/payment/config publication or live migration.

Full feature enrolled in `feature-admin.json`; no presentation-only exemption is used for new contact/share capability. Backend and actual existing Boosters desk validation/confirmation/control handling must be locally tested and independently reviewed, and the admin-ready CLI checkpoint must pass **before fan UI implementation**. Existing Next Coverage remains read-only; no extra dashboard/collector is added.

## Data and safety contract

Existing sponsorship rows gain nullable public HTTPS website, business email/phone and explicit canonical `profiles.id` mapping; defaults preserve old clients. Raw ordinary sponsorship INSERT must not smuggle public link fields past admin-only review. SQL constraints and a narrow permission trigger enforce public fields, while existing null-field member INSERT remains. Profile FK deletion clears only its mapping without blocking account deletion. Existing registered-access, RLS, role, MFA and public-profile privacy/age/block projection remain authoritative.

No private profile/Auth contact autofill or automatic external fetch. User activation alone opens a validated HTTPS URL or correctly encoded bounded mailto/tel contact. Invalid/local/credential-bearing/control-character targets do not become actions. Current selected row, account lifetime and flags guard retained callbacks; pause/removal/profile deletion and source replacement must invalidate stale actions. Pause hides the Ala listing/detail only: existing public sponsorship SELECT still exposes stored fields until an admin clears them. No recall of previously shared links is promised. Clear fields withdraw individual stored links; no new runtime publication is implied.

Root will reuse existing Local/Boosters/Polls oversight rows and explicitly note the absence of per-control link/contact/share analytics. Canonical Data ownership and generated Data/Exit/Security awareness are updated with actual source/check evidence. Source currency is not proof of hosted application or specialist delivery.

## Verification and next steps

Independent pre-code ordinary-popup review confirmed missing regular-card detail, demo fallback and static-versus-published tier drift. The larger approved link scope adds full admin/data requirements above. Backend/client validation and raw SQL permission/FK tests, Boosters editor field/readback/pause tests, all-tier rail/search/share/profile/link/dismissal/current-row tests and required full checks are pending. No fan implementation or deployed/business-data verification is established at enrollment.

Owner/operator reviews and applies the new staging migration, publishes only approved real business details/account mappings, and tests current web/Android popup, contact/share and private-account denial. Opening a public business listing is common sponsor visibility practice; it does not certify marketing outcomes or the separate sponsored placement/reward contract.

**Enrollment disposition:** enrolled; backend/admin implementation first, fan experience after the tested admin checkpoint.

Jev attempted with a public product-options brief on 2026-12-01; wrapper exited1 because Python `dotenv` is missing. No score was produced. Root chose one reusable sheet and explicit reviewed destinations, preserving independent Aura/payment semantics.

Admin corrections: independent reviewer identified and root fixed ordinary Save reactivating paused listings and expired current requests staying busy; Save preserves status, current expired requests settle with recovery, outgoing lifetimes are discarded. Admin regression now asserts error/spinner settlement, paused explicit clearing and client/read/write expiry. Public DNS syntax validator rejects direct IP, single-label/localreserved hosts; it does not resolve DNS or guarantee later redirects.

## Preserved admin checkpoint — 2026-12-01T22:42:00Z

Actual root `mobile exec jest --runInBand --runTestsByPath` editor/boosterDetails/adminCatalog.boosterDetails suites:3suites57testsPASS (9editor+48backend). Actual root mobile `tsc --noEmit`:exit0. Backend executor fullcanonicalPGlite replay40groupsPASS, exact migration append/idempotence, raw member field denial, explicit mapping and Auth/FK deletion; Data map regeneration0rules. Independent guest_access_review corrected/reviewed the frozen12file operational scope and root matched SHA256 `78ef1bce60d2929f62d18c460f6fb7307307e7cda0b6616df23fe4b2375b1b87` (sortedrelativepath+NUL+bytes+NUL). Three findings—paused-save reactivation, expired-current busy states and local destinations—resolved. No remaining source finding. Admin-aware Coverage maps reviewed; no new telemetry. No fan code existed at this checkpoint. SQL is local written source, not applied; public contacts require explicit business approval. DNS resolution/redirects, actual current devices and formal specialists/release remain separate.

Selected `pnpm feature-admin:check --feature BOOSTER-DETAIL-01 --require admin-ready` returnedexit0 after actual admin/test/review evidence. Before fan implementation, backend is tightening the narrow FK unlink comparison to preserve every other row field; that scope will receive a renewed SQL/review receipt and gate.

Revised FK scope before fan implementation: whole-row equality except `public_profile_id` prevents any simultaneous business/financial change during deletion unlink. Worker observed failing prior predicate then corrected41SQLgroupsPASS. Root independently reran `node scripts/replay/booster-public-details.mjs ../ala-pglite-0.5.9/package/dist`:41checksPASS, no hosted requests. Revised12file root SHA256 `00ec3b1010a52af1e823dcdfab6a734ed15861c7c0cdd06011ba12c043aab802`; independent guest_access_review targeted re-review matched all three changed hashes, the other nine unchanged and renewed12file fingerprint; no remaining findings.

## Fan integration and failure handling

Actual renewed admin gate exited0 before fan code. Regular rail and search selections open every tier; older exact shared/search IDs resolve independently of the newest24 preview with bounded read/loading/error/Retry. Old nullable rows keep basic identity. Optional public fields parse fail-closed; each real action uses an original-actor exact active read and displayed-field fingerprint. Rendered opening epochs refuse old row/viewer/same-ID-reopen callbacks and cancel obsolete modal handoffs. iOS retains its hidden host through onDismiss; Android/web waits for committed hide before the existing sponsorship modal. Existing purchases, amounts, Aura, roles and guest boundaries remain.

Preliminary fan review found rail-window-only resolution, retained callbacks capturing a later scope, unsafe second-Modal ordering and subsequent entry/opening lifetime gaps. Root corrected them and added older-ID, explicit Retry, current expiry, replacement/viewer/identical-reopen and interrupted-dismissal regressions. Root4fan suites49tests and TypeScript pass; final independent freeze and full required gates pending. Backend/admin source is unchanged from renewed checkpoint.

Detection maps local checks and explicit hosted/per-link telemetry gaps in `detection-sensors.json`. SUPPORT/INCIDENT_TRIAGE routes reported failures to SPONSOR_ADS/ADMIN (RLS_SECURITY for permission defects); Boosters corrects public fields/pause, Polls corrects school filtering. Current entry errors are visible, not guaranteed delivered logs. No contacts/account payloads, marketing outcome or click/conversion metrics are added.

## Final fan checkpoint

Root7suites107focusedtestsPASS (9admin+48backend+50fan), mobileTypeScriptexit0; fullcanonical41SQLchecksPASS. Independent guest_access_review froze9fanfiles with no remaining concrete findings; root matches SHA256 `b00ad8d06c532ca34026e75f46d5853d8489ff5c431481ca25d7ce5173b765ea`, fiveproductionhash `a76c484b226452d4ffd2e2426ef8c3bc70bb04f71995ec694e113b34545f1809`. Revised backend/admin source remains unchanged. Required full repository gate is running; actual final result follows. Data map0rules, Exit acknowledged and sourceSecurity refreshed; these are source awareness, not service/device acceptance.

**Next owner:** operator reviews/applies the new migration in the intended staging project, publishes only approved real business fields/canonical mappings, and follows the web/Android/iOS acceptance script. Existing release/provider gates remain. Code is local, uncommitted and not deployed; concurrent other-session edits are preserved. No real business contacts/accounts or marketing outcomes were fabricated.

Required full gate firstattempt2026-12-01T22:58:34Z–22:59:48Z exited1: generateddatabase.types lackedthefournewnullablecolumns and unrelated tab-story-state fixture lacked its newSheetstub/SafeArea provider. Root regeneratedtypesfromfullcanonicalPGlite (only12Row/Insert/Update columnlines), stubbednewSheetinthatunrelatedfixture, and bothaffected2suites18testsPASS. No schema or feature behavior changed; fullgate rerun follows. Previous107focusedtests and frozen9fan/admin scopes unchanged.

Fullgate secondattempt2026-12-01T23:02:07Z–23:03:54Z: allmobile385suites3700tests,217portal andDataMappassed, thenunused-codeguard foundoneunusedDimensions testimport. Removedthatimportonly; independent targeted reviewer confirms new9filehash `dfd9ba2c84127b3229ad7dc622de56ecebb3b6d1cc4996f90ff09021a2dbf22a` and unchangedfiveproductionsources. Generatedtype/teststub supplemental2filehash `83214e0cb5bcda29d9fd314601424836afbc3e8b7100612bdc80b3d7c2904f18` independently reviewed and root matched. Final fullgate rerun follows.

Fullgate thirdattempt23:05:37Z–23:07:50Z passed app/portal/data/detection/agents/credential checks and found only stale Infrastructure Register auth.role()count (124→125). Existing generator refreshed one count; preflight found/refreshed Layers latestmigration/count63→64, with88localroutednotices (delivery/reviewpending). Infrastructure/Exit/Security preflightchecksnowpass. Addedexplicit Coverage rowsfornewRetryanddetail→sponsorshipoptions; TypeScriptexit0 and independenttargetedreview/rootmatching2filehash `b576c77aa5d46d07780192547a9bc4d43f73b29a9f0a82fa9f19d6fc359f5026` no findings. This operational mapping supplement leaves backend/admin behavior and fan sources unchanged; original admin-first checkpoint preserved. Final fullgate rerun follows.

## Required final gate and handoff

Actual fourth/final quality gate runs the full `pnpm check`, through `pnpm detection:scan --only quality-gate --state-dir` for this checkout's private state. It passed2026-12-01T23:09:55.020Z–23:13:53.305Z, exit0/no timeout, including mobile and217portal tests, source/type/docs/copy/security/Data/agents/Layers/Infrastructure/Exit gates and final source ensure. Scanner still correctly marks independent duplicate portal job skipped and runtime sensors/hosted acceptance unverified; the full quality command itself includes portal:test. Source ensure reports sourceCurrenttrue/readyToCutOverfalse/codeVerificationnot-run; source copies are not provider readiness. Root final9file fingerprint remains `dfd9ba2c84127b3229ad7dc622de56ecebb3b6d1cc4996f90ff09021a2dbf22a`; supplemental map/type/register reviews remain preserved above.

Selected app-ready metadata gate exited0 after local fan evidence and will be rerun after this final receipt. Source implementation, independent review, documentation and coordinator functions are complete for this task. Operator acceptance/deployment remains explicit; no git commit/push, hosted SQL, real contacts, purchases or role changes were performed.

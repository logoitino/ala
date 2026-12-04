<!-- Own-profile upload visibility repair; local evidence is separate from hosted and Android acceptance. -->
# PROFILE-UPLOAD-01 — show account uploads in own Profile

## Assignment and observed defect

Owner uploaded a test video through web Profile's Upload a Highlight action. It appeared in Highlights but not the owner's Profile. Source confirms that own Profile queried only `player_id` and skipped fan-self identities; it also did not subscribe to successful uploads.

Root outside Codex session01a1fa24-77a1-7341-9c2e-28a3fb5cc352 owns the existing PROFILE/UPLOAD repair and DOCUMENTATION integration. Outside child `guest_access_review` independently reviews source, actor/data boundaries and corrected tests. No pinned-role/formal QA verdict is implied. Base835c59d and concurrent UX-30–34 work remain intact. This is an ordinary repair of existing publication/profile readers; no new admin capability, provider, schema, collector or feature rollout is introduced.

## Corrected contract

- Own Profile reads the existing authorized `reels_feed` for **canonical `profiles.id` uploader ownership OR the current profile's linked athlete**. `uploaded_by` references `profiles.id`, not Auth user.id; the reviewer caught that identity distinction before production edits. UUID validation protects the combined filter, and every schema fallback retains it.
- The hydrated profile must belong to the current Auth account. Each read captures that account's existing actor client and uses it for feed, attached athletes and Vault signing. Request sequence, account/guard and profile identity prevent old reads from overwriting newer publication or another account.
- Successful matching upload receipts trigger a fresh authorized read. The raw publication receipt is not inserted into the gallery as a privacy/entitlement decision. Caption reconciliation, newest-first ordering, recorded sport filtering, moderation and signed playback remain.
- Loading/refusal and Retry are distinct from successful zero posts. Outgoing errors/rows are masked. A failed current read cannot silently claim an empty Profile.
- A mixed gallery never assigns its profile athlete to an untagged or other-athlete post. Viewer/card/page recipient actions require an exact clip/player match; unresolved Gift actions remain absent. No gift math, role grant or tagging/publication mutation changes.

## Claimed files

Production: `app/(tabs)/profile.tsx`; `lib/reels.ts`; `components/Profile/AthleteProfileView.tsx`; `components/Reels/ReelViewModal.tsx`, `ReelCard.tsx`, `reelCardModel.ts` (all under `apps/mobile`). Tests: own route history/lifetime fixture, new `reelsOwnProfile.test.ts`, new `ReelViewModal.attribution.test.tsx`, existing AthleteProfileView and ReelCard photo-story fixtures. Shared STATE/history/index/queue/coordination/tester and generated Data/Exit currency belong to root integration.

## Verification record — local repair verified

Corrected negative route fixture:2 expected failures/9passes establish missing account posts and upload refresh before the repair. The initial Jest path matched0tests and was corrected to `--runTestsByPath`; initial fixture issues were corrected without product changes. First positive route11tests and expanded8suites50tests passed. Independent review required actor-bound transport, mixed-gallery attribution and explicit failed-read recovery; corrections and regressions are included. Initial typechecks caught an accidental outer variable replacement and later nullable read state, both corrected before final verification. One viewer fixture initially spread React Native lazy exports and invoked unsupported DevMenu; fixed with descriptor-preserving inheritance, no product workaround.

Jev was attempted with a public generic one-query-versus-two-read brief; wrapper failed `ModuleNotFoundError: dotenv`, no score or provider decision. No credentials or account data were sent.

Final focused source coverage:10suites90tests passed; after the retained-Retry guard and fixture typing correction, affected2suites27tests and mobile typecheck passed. Independent final read-only review found no remaining concrete source/test findings. Frozen11file source/test binding (sortedpath NUL bytes NUL SHA256):`49af42f5c8a272c0ed5f1ca310ae9ae2ee8f138da864b8b70009b7ae31d5676e`;6production files:`e7548e55322b44b23d92cb874ebb3c75ac703eb3d86e2bd962edfbb90aa8d04b`.

The first required full check stopped at a stale generated infrastructure security report; it was refreshed, without source or policy changes. Final quality-gate (`pnpm check` with the existing correctly owned relocated private source-sync directory) passed exit0, 2026-12-01T20:28:42.392Z–2026-12-01T20:31:27.645Z. This includes portal tests; the scanner's separate duplicate `portal-tests` job was intentionally not selected, so its overall sensor scan remains incomplete/runtime unverified. Source gate success is not device/hosted acceptance.

 `scripts/data-map.mjs` regenerated the existing resources without rule failures; no new Storage path/table/RPC or own-data export was added. Existing Content moderation and Auth/Support handling remain authoritative.

## Physical handoff and limits

Reload the current web app, open own Profile → Highlights, and verify the already published video appears without uploading it again. Publish one additional permitted test clip from Profile; check immediate refresh, reload persistence, tile playback and its actual athlete identity. Test a fan without an athlete link and a linked athlete; current read refusal must show Retry, and account switching must not show the prior user's posts or errors. Preserve privacy, reports and Exclusive access.

The older installed Android blank screen after Publish remains a separate [UPLOAD-RETURN-01](UPLOAD-RETURN-01.md) investigation. This repair does not prove native compression/dismissal recovery. No EAS build/update, backend mutation, GitHub push/merge or hosted/browser/device acceptance was performed here.

**Disposition:** local source repair verified and claims released; owner web QA follows the matching-source check, UPLOAD/DEVICE_QA continues the separate Android failure.

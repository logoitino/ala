<!-- Any-account Crew extension: admin-first source and explicit local/hosted acceptance. -->
# PROFILE-CREW-02 — any-account Crew

Owner request: profile photo enlargement, searchable Followers/Following popup,
follow any Ala account including fans, and use explicit following to order feed.
Do not place Crew on web sidebar. Existing photo viewer is already integrated;
verify its entry points, preserve separate owner Change photo and privacy.

Primary root implementation/integration: Codex under PROFILE/CREW responsibility.
Backend worker owns only new migration, canonical append and PostgreSQL replay.
Independent source reviewers are outside sessions, not pinned specialist models
or formal hierarchy/QA-last approval. No hosted SQL or administrative grant.

Approved intent: preserve existing athlete/roster follows, add account follows
for fans, one deduplicated Followers/Following browser and separate tab searches.
Private/friends-only audiences and bilateral blocking apply before search/pages.
Follow is a public-profile subscription, not a friendship or private access grant.
Current guest/account restrictions remain. Refuse self, guest, closed-account and
blocked follows; private basic profiles may receive public subscriptions without
opening their private fields or lists; allow owner removal of an existing relationship. No new prompts,
push collection, automatic follows or follower-behavior analytics.

Ranking: existing athlete-follow bonus extends to visible posts from explicitly
followed account authors, once per post. Use bounded candidate reel-ID projection,
not a new public Auth-ID column. Personalization OFF preserves newest-first.
Still allow discovery outside Crew; do not infer interests from followers' activity.

Source plan: private account_follows edges plus existing crew_follows athlete
edges; authenticated summary/write/list/feed RPCs. Use exact registered actor,
privacy filtering, bounded arrays/search/pages, stable ordering and missing/error
states. Counts use the same visible population as lists; private counts unknown.
No bulk public graph. Existing apply history remains unchanged; new migration
is owner-reviewed and unapplied. Roster claims must never duplicate identities.

Admin first: reuse Expo People/Profile privacy/blocking correction, Features
Profile pause, Support fixed read/write failures and Next Product/Control map.
No new audience analytics; graph totals would risk private-information leakage.
Preserve existing account deletion cascade and generic reports. Source revoke
is owner-only emergency rollback, not an in-app admin grant. No new dashboard.

Success: photo tap shows larger current photo; own/public account numbers open
correct tabs; follow/unfollow commits only current actor; lists search both ways;
fan author ranking changes after follow, opt-out stays newest-first; real SQL
privacy/legacy/reapply tests and client stale/recovery tests pass. Stop on schema
ambiguity, forged actor, privacy bypass or regressions. Jev local helper remains
unavailable (missing dotenv verified in prior task); no external request/score.

Alternative: mutate legacy athlete-only schema into polymorphic rows, which risks
existing triggers/notifications and reads. Chosen separate account edges plus
existing athlete source avoids reinterpreting historical relationships. No auto
conversion of friendship to following, no follower-based interest collection.

Enrollment precedes source work. Admin/backend evidence pending; app work waits
for selected admin-ready gate. Hosted deployment and physical device/browser
acceptance remain explicit.

Operational client baseline: missing module RED, then4 failures exposed a prototype
UUID grammar typo; corrected validator and nullable public-name fallback after
independent review. Six RPC client cases passed. Observer isolation test added.
Independent SQL review corrected PostgreSQL least(NULL,5000) fabricating denied
counts; private counts are null. Legacy private subscriptions remain allowed
without friendship, with separate strict directory-member visibility.
Account-follow export integration is pending: paged visibility-filtered directory
is not a complete personal-data export. Staff own explicit export/erasure path;
physical profile/Auth deletion cascade is tested, but DeleteAccountSheet submits
a staff request and does not immediately erase graph data.

## Verified operational source

Pinned local PostgreSQL replay passes25 cases on final exact source; root reran
and matched migration/schema/replay fingerprint
`a3a47678dde19c8d4765858466b714cbd15c8c5db0d88d0d26a6fcfcf94d301c`.
Seven client contract cases and mobile typecheck pass. Data map records private
account edges, all three private helpers and checked public RPCs; temporary
explicit keep decisions preserve operational exports until planned app callers.
Existing People/Features/Support and Next Control map descriptors are synchronized.

Original legacy aggregate get_crew_graph remains unchanged; older clients may
not reflect an account-only follow after a later athlete claim until updated.
New app uses account summaries for every known profile, legacy graph only for
unclaimed roster subjects. Explicit old-client removal of new account edges is
also registered-actor gated. New fan notifications are not built; existing athlete
notifications retain their source. New SQL is unapplied.

## Admin/source checkpoint — 2026-12-01T16:14:36.859Z

Independent outside guest_access_review reports no remaining concrete seven-file
operational findings, root matches sorted-path/source fingerprint
`1ebf5f2c0ca57f545ae9df95d0e0d0c75be45c0e316b98fc39fe8e4a52989c0a`.
This reviews privacy/data/legacy and admin handling locally, not execution of
pinned specialist models, formal hierarchy/QA approval or hosted deployment.
Root25 SQL checks,7 client cases, mobile typecheck and zero-rule-failure data map
pass. Selected admin-ready gate is required before app integration begins.

## App integration and recovery review

Selected admin-ready gate passed before app edits. Numeric Crew/Following now
use known subject account IDs; legacy unclaimed rosters keep existing controls.
The exact public account projection gives fan rows their own profile destination
and permitted photo viewer; claimed athletes keep the sports profile. Each tab
retains its own ephemeral query. Crew is not added to the web sidebar.

Root initial profile/ranking proof passed26 cases; additional hook/profile/Home/
legacy recovery proof passes33 cases. Independent review caught expired actor
reads/writes leaving loading/busy state and confirmed legacy follow caching
failure withholding invalidation. Root fixes settle current errors and preserve
confirmed writes despite optional cache failure; departed scopes still discard
results. Added deferred expiry, old-account reply, same-account notification and
opt-out tests. One test incorrectly checked a React Native host disabled prop;
corrected it to observe actual hook busy state. A mechanical cache replacement
briefly recursed; immediate source inspection corrected it before final replay.
Requested formatter download failed EPERM; installed TypeScript printer provided
formatting without dependency/lockfile changes. Two initially mistyped replay
filenames failed MODULE_NOT_FOUND; corrected to tracked script names, with actual
results recorded below. No hidden green claim follows a failed command.

DOCUMENTATION outside guest_access_docs completed two menu/tester source updates
and386 documentation-link checks. New fan notifications and full own-data export
are not claimed. Staff-request deletion remains distinct from physical deletion.
Root owns remaining checkpoints/maps/full checks/commit; hosted SQL and physical
phone/browser acceptance remain operator/owner QA work.

## App/source checkpoint — 2026-12-01T16:29:34.948Z

Independent outside source review has no remaining Critical/Important/Minor
findings after recovery corrections. Root matches sorted relative path + NUL +
source bytes + NUL hashes:11 product files
`23c917610480154480328aaec6de19e129afd8382280611cf92b3ded751f8be0`,
8 reviewed tests `780955774cca81cff99843d31bc1eb23a7407691bca0ad0e5b6a9d4328093fe8`,
combined19 `0b12000b6f987791187b3b23ddd3d7e77eda3c4bbe646e3c21bdcbb63ee4d28a`.
All three frozen backend hashes remain unchanged. Root observed83 synthetic SQL
cases pass:25 account Crew,18 prior Crew,18 label bounds,13 post edits and9 guest
access. Focused26 initial app/ranking and33 corrected recovery cases pass, prior
photo/desktop suite passes, and current mobile typecheck exits0. Local selected
app-ready checkpoint follows the preserved admin evidence. This is not formal
pinned hierarchy/QA acceptance, actual rendered device proof or hosted release.
Data map has130 tables/views,627 functions,49 unused exports and zero rules;
all six temporary operational-helper keep decisions are removed because actual
app consumers now exist. Final full repository gate remains root work.

## Final local repository verification — 2026-12-01T16:32:37.942Z

Retained `corepack pnpm detection:scan --state-dir` with the existing private
checkout state completed with exit0: mandatory `pnpm check` and separate217
portal tests passed, no skipped checks/failures. Evidence is private local
`.smoke/detection/latest.json`; its bounded quality output no longer retains the
earlier full mobile suite total, so no invented count is supplied.34 operational
sensor gaps remain explicit and runtimeVerified=false. Selected app-ready gate
passes54 registered contracts; it is metadata/source evidence, not a release.
Actual layers/Exit acknowledgements and refreshed infrastructure awareness were
recorded under standing owner authorization; they do not deliver formal review
to named roles or establish provider recovery. Backend and independent19-file
review fingerprints remain unchanged. Source implementation claims are released
to root commit/handoff. Existing private source copies are preserved.

Owner next: commit/push the intended local branch, review the new pending SQL
inventory, then run `corepack pnpm vendors:update --apply --only database` from
`~/Documents/Tapuai-Workspace/ala`. Owner-only staged apply must preserve prior
manual migration history and never reset reports or grant shared Demo Fan admin.
Updated Metro source plus applied SQL is needed for connected lists. QA then
checks current web/Android permitted photo, both numeric entries/searches,
fan/athlete follow and unfollow, actual privacy/block/guest/retry behavior and
personalization OFF. Complete account-edge own-data export remains staff/backend
work before public release; physical profile/Auth deletion cascades are local
proof, not immediate erasure from a user request. No hosted changes or push were
performed by this task.

## Final legacy fallback refinement

After the first full PASS, root identified a remaining confirmed-write boundary:
legacy raw fallback insert/delete succeeded, then a denied count refresh withheld
invalidation. The new real SDK regression failed RED (observer0 instead of1).
Move the single notification after the confirmed edge write/current-actor guard,
before count refresh; all5 crewActor cases then pass. The count error still
surfaces as Retry without fabricating totals; the feed receives the confirmed
relationship change. Other11/8 scope review hashes are historical until the
refreshed review; backend hashes remain frozen. Final full gate is rerun because
product source changed. No new hosted/permission/dependency scope.

Final refinement review — 2026-12-01T16:35:23.635Z: independent reviewer has no remaining
findings. Root matches refreshed11 source hash `d102159f112f496c536602c9a3c39cb0883b17a0de569751e2b2b8adf7ccca16`,
8 test hash `4535c2ce2b45298c00136d301485e5c76c382a730c278c9fb717e9153b8dd59f` and19 combined hash `8290d827cceb0a9cd17cc2f06a0bc205281f401c1ceb9a229251d3433fa5353e`.
Earlier recorded hashes remain historical; only crew source/test changed.
All5 current Crew actor cases pass; current corrected recovery total34.

## Final corrected-source gate — 2026-12-01T16:38:09.675Z

The repeated full retained detection scan exits0 on corrected product source:
mandatory repository check and separate217 portal tests pass again, with no
skipped checks or failures. Runtime acceptance stays false and34 source-declared
operational gaps remain. Refreshed19-file review hash above is current. Root
prepares the reviewed local commit and refreshes its existing private source
receipt; no push/hosted action. Operator, current device/web QA and full own-data
export follow-ups remain as recorded, rather than being falsely closed.

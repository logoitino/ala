<!-- FEED-01 bounded-input repair; local verification is separate from owner-applied SQL. -->
# Highlights preference label bounds

Primary local implementation: Codex, existing HIGHLIGHTS/BACKEND responsibility.
Data/RLS review uses existing ownership and an independent source review; this record
must not imply execution of pinned specialist models or formal CTO/QA acceptance.

End goal: close FEED-01 retrospective item(a) by rejecting oversized new sport/school
labels in both the client and PostgreSQL. Keep existing choices, defaults, RLS and
collection switches. Existing count limits remain three labels per field.

Bounded experiment: 160 Unicode code points per label, generous for existing catalog
names. Reject oversized saves with a recoverable error; legacy reads omit invalid
names rather than truncating them into false catalog matches. New CHECK constraints
are NOT VALID so the migration preserves historical rows. Existing invalid rows need
explicit owner review/correction before VALIDATE; no automatic rewrite or deletion.
Stop if ordinary choices, opt-out, owner isolation or existing schema replay regress.
Alternatives: immediate validation can block rollout on historical data; automatic
truncation changes selected names. Neither is adopted.

Baseline: new PostgreSQL replay failed on accepted161-character sport label;
client regression failed3/4 cases (oversized labels retained/sent). After repair,
24 focused client/ranking/sheet/collector cases pass. The first SQL run passed11
cases before a synthetic profile fixture hit its existing birth-date guard; fixture
setup is being corrected, without changing app authorization. Jev local startup
failed with missing Python dotenv; no score or external request. Independent review
and final gates pending. Hosted policy re-query, teen defaults and deletion/counsel
choices (items b/e/f) remain open. Historical privacy/apply documentation (c/d)
is already corrected; original applied migration header remains historical.

## Corrected-source evidence — 2026-12-01

- New PostgreSQL replay:18 checks pass, including Unicode/blank/multidimensional
  bounds, owner isolation, guests, closed accounts, service maintenance, legacy
  preservation, validation and whole-schema reapplication. Initial fixture failure
  was corrected with the existing local trusted age-write setup, disabled for actors.
- Four focused client/ranking/sheet/collector suites:25 tests pass.
- Existing Crew18 and caption13 PostgreSQL cases pass. Database types remain current.
- Outside-Codex-session independent source review by profile_crew_backend found
  and rechecked both whitespace parity and fixture repairs. Fresh18 SQL/5 client
  checks pass; extra probe covers all25 JavaScript trim characters. This is not
  pinned specialist-model or formal CTO/QA acceptance.
- Root-matching five-file fingerprint:
  `ae04632e4fc36896868c94492e049e6c4ede372b2366bac164583ece82249e7e`.
- Owner standing authorization retained actual layer notice `dd1acfcf13ab` and
  Exit inventory notice `a1fd3ef1a270`; notices are not release approval.

Full retained repository scan is pending. No hosted migration, role change,
report reset, mock publication or provider deployment occurred. After local gates,
the adopt decision closes only FEED-01 item(a) local implementation; staging owner
apply/re-query/legacy validation and counsel decisions remain tracked separately.

Initial retained full scan failed TypeScript on a zero-argument Jest mock whose
call arguments were asserted. The mock signature is corrected; no production
behavior changed. Portal217 tests passed in that scan. A fresh full scan follows.
Guest PostgreSQL regression also passes9 cases (40 existing SQL cases total).

Final test-only typing correction independently verified: mobile TypeScript and
all5 focused bounds tests pass. The four production/replay hashes are unchanged.
Root matches final five-file fingerprint
`17e927946daed06671336ab9b93992932f53138f531c6655911dae0754a71936`.
The earlier fingerprint above records the pre-typing-correction test version.
Offline vendor planning still works; no provider command was executed.

Second retained scan (`2026-12-01T15:07:53.708Z`) passes app/portal/regression
checks but fails final Exit inventory currency after the test-only source edit.
Refresh the actual content acknowledgement under standing owner authorization;
no additional product change is needed. Final scan must pass before completion.

## Local adoption and handoff

Final retained scan started `2026-12-01T15:10:52.253Z`: full `pnpm check`
and separate217 portal tests pass, no skipped command. Declared33 runtime/hosted
sensor gaps remain; runtimeVerified=false. Final Exit content notice is
`ce22bff9b83c` (supersedes the earlier inventory notice); layer `dd1acfcf13ab`.
Source-sync receipt `2026-12-01T15:13:29.848Z` is current, mapValidation passed,
codeVerification not-run and readyToCutOver=false. No Exit drill or cloud restore.

Adopt locally: FEED-01 item(a) implementation is repaired and independently
reviewed against the final fingerprint. Existing40 SQL regressions and new18
replay checks pass. Original applied migration is preserved. Data ownership/map,
admin Support topology, infrastructure and change notices are synchronized.

Owner next: review/apply the new migration in staging via the existing updater's
SQL review step, count historical invalid labels, review any correction, then
validate the constraints using the migrations README. Re-read hosted RLS and
verify real profile/settings journeys before hosted acceptance. No live money,
provider settings, role grants, report resets or mock posts were changed.
Formal hierarchy/model-specific acceptance, counsel choices and device evidence
remain open; local checks do not certify them.

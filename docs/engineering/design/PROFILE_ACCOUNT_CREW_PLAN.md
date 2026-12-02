<!-- Implementation stages follow the verified admin-first checkpoint; no hosted release claim. -->
# Any-account Crew Implementation Plan

> For agentic workers: execute inline with the existing task checkpoints; backend and independent read-only reviewers have explicit ownership in PROFILE-CREW-02. Steps use checkbox tracking.

**Goal:** Any account can view its photo and searchable Followers/Following, with explicit following ranking visible posts.
**Architecture:** Private account edges complement legacy athlete edges. Checked RPCs own authorization; actor-scoped hooks own UI and feed lifetime. Existing profile popup and photo viewer are reused.
**Tech Stack:** Expo SDK58, React Native0.88, TypeScript, Supabase, pinned PGlite0.5.9.
**Spec:** [PROFILE-CREW-02](../../agents/PROFILE-CREW-02.md).

## Global Constraints

- Crew stays off the web sidebar; use existing font/spacing tokens and responsive menus.
- Follow is a public-profile subscription, not friendship or private profile/Vault admission.
- Count cap5000 must show a floor; private counts remain unknown. Search pages30, server ceiling5000.
- Feed candidates at most200 per call, exact visible reel IDs only; personalization OFF is newest-first.
- Preserve original applied migrations, legacy athlete follows, current guest gates and separate owner Change photo.
- Full own-data export, hosted SQL and physical-device acceptance remain explicit gaps.

## Task 1: Operational source and admin contract (completed locally)

Files: new `20261201160120_profile_account_crew.sql`, canonical schema append,
`profileFollow.ts`/client tests, `profile-account-crew.mjs`, adminCoverage and
expoDeskDirectory; ownership/privacy/schema docs. Consumes registered actor and
existing privacy functions; produces checked summary/write/list/candidate RPCs.

- [x] Enroll planned before implementation; establish client missing-module RED.
- [x] Implement pure client DTO checks and SQL source without raw app edge access.
- [x] Run25 PostgreSQL cases,7 client cases, TypeScript and independent source review.
- [x] Pass selected admin-ready gate before app work; preserve earlier evidence.

```ts
const next = await setProfileFollow(profileId, true, capturedClient);
// next.followersCount may be null; next.followersCapped marks a5000 floor.
```

## Task 2: Profile controls and viewer navigation

Create `hooks/useProfileFollow.ts`, `Profile/ProfileAccountCrewControls.tsx`,
`Profile/AccountProfileView.tsx`; modify ProfileStatRow/AthleteProfileView,
ProfileCrewSheet and existing user route. Consumes `fetchProfileFollow`,
`setProfileFollow`, `fetchCrewProfile` and exact privacy-filtered profile IDs.
Produces account-scoped counts, explicit Follow/Unfollow and popup/profile paths.

- [x] Write/run RED for numeric Followers/Following entry, own-follow absence,
  private unknown counts, fan-row profile navigation and stale-account replies.
- [x] Implement render-time scope+mounted/actor guards; refuse late reads/writes,
  serialize writes, publish only confirmed summaries, show fixed Retry errors.
- [x] Reuse existing photo viewer; add profile-kind route selection for fan IDs.
  Pass known public profile ID to athlete view; never borrow viewer's identity.
- [x] Run focused UI/hook/photo tests and TypeScript, independently review corrected source.

```tsx
<ProfileAccountCrewControls profileId={subject.id} name={subject.name} />
// Crew count opens followers; Following opens following. Each query stays in its tab.
```

## Task 3: Explicit followed-author ranking

Modify `data/highlights.ts`, feed index and DesktopHighlightFeed; add ranking
and feed-lifetime cases. Consumes bounded `fetchCrewFeedReelIds(ids, client)` and
successful actor-only invalidation. Produces optional `crewReelIds` in HomeFeedContext.

- [x] Write/run RED: old followed fan post boosts; athlete+author bonus occurs once;
  OFF keeps newest-first and no author signal; reason names actual author/account.
- [x] Read only current loaded candidate IDs with captured client; scope signals
  by actor, candidate key and follow revision; failures use no author boost.
- [x] Notify mounted same-actor subscribers after confirmed follow/unfollow.
  Reuse existing athlete bonus90, preserve discovery and money-never-ranks.
- [x] Run ranking and Home stale-account regressions plus independent review.

```ts
if (athleteFollowed || context.crewReelIds?.has(item.clip.id)) {
  score += 90; // Once, preserving the existing Crew weight.
}
```

## Task 4: Verified handoff

- [x] Add exact app checkpoint after focused proof; selected app-ready metadata gate.
- [x] Regenerate maps/types/actual source acknowledgements; remove temporary export keeps.
- [x] Run all prior SQL regressions; retain failures honestly.
- [x] Finish full retained repository scan (exit0; separate217 portal tests pass).
- [x] Prepare reviewed commit and owner staging instructions; root performs the commit and
  clean private-source verification as final handoff commands.
  No automatic hosted SQL, role grant, mock publication or store submission.

```sh
node scripts/check-feature-admin.mjs --feature PROFILE-CREW-02 --require app-ready
corepack pnpm detection:scan --state-dir '<existing private checkout source directory>'
```

Self-review: all requested controls, preserved privacy, legacy semantics, explicit
ranking/opt-out, error recovery and test/deployment limits map to these tasks.
Root continues inline under existing user authorization; no second execution choice.

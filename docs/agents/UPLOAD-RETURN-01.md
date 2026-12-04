<!-- Bounded local native media repair; older installed Android failure and physical release acceptance remain open. -->
# UPLOAD-RETURN-01 — Android blank screen after Publish

## Outcome and assignment

Publishing must leave a usable screen with navigation. A failed upload must show a readable recovery state without silently republishing. Verify both a small supported video and a representative phone video on the installed Android build. Confirm the post separately from feed visibility; moderation, account scope and filters must remain effective.

Root outside Codex session01a1fa24-77a1-7341-9c2e-28a3fb5cc352 performs UPLOAD/HIGHLIGHTS investigation and DOCUMENTATION integration. Existing child `guest_access_review` performed independent, read-only lifecycle review. These are actual outside executors, not pinned-role or formal QA acceptance. DEVICE_QA/owner supplies installed-build reproduction; UPLOAD owns a source repair once the failing boundary is established. No new collector, provider, Storage path or capability is introduced.

## Observed evidence — 2026-12-01

- Owner reports an **older installed Android EAS app on Samsung S26 Ultra**. Pressing Publish immediately makes the entire screen blank, including navigation; no upload progress appears. Android Back does nothing; the video is missing after closing and reopening Ala.
- Owner reports an **8-second / 15MB** video. Duration is within the45s limit; the reported original exceeds8MiB, but the prepared size is unknown. Installed build ID/source, update ID, format and gallery versus in-app recording remain unknown. The newly reported immediate failure shifts the next investigation toward submit/render/preparation; success-dismissal remains an unproven secondary edge. Missing from Highlights does not establish that no row was committed: visibility and publication require separate evidence.
- Current checkout HEAD is `835c59df1d1eabeeb42737edbf17f1b7b33c1361`; concurrent UX-30 changes and media planning remain separate. No evidence binds this source to the installed APK.
- Current `UploadVideoModal.test.tsx` and `UploadSheetContext.test.tsx`: **2 suites / 38 tests passed**, Node24/Corepack pnpm9.15, `--watchman=false --runInBand`. These mounted tests do not execute Android native dialogs, encoders or playback and do not prove a fix.

Full `pnpm check` ran:370 mobile suites/3510 tests,217 portal tests, typechecks and preceding guards passed; command exited1 at final `exit:sync ensure` because default private state belongs to another repository/target. The relocated checkout has a separately owned private state path; do not adopt or overwrite the default. No whole-command green claim.

## Source findings and limits

1. `UploadVideoModal.tsx` closes the sheet and calls `onUploaded` back-to-back after its success animation. There is no native dismissal acknowledgement before the underlying feed can update. Independent review confirms this ordering, **not** a causal explanation of the blank screen.
2. The same component returns `null` for an account/session-guard identity mismatch before its reset effect runs. Ordinary same-account token refresh keeps the guard stable. Independent review found no permanent nested-picker state lock; native host recovery remains unverified.
3. `MediaUploadService.ts` reads the prepared file into an ArrayBuffer **before** checking the 8MiB limit. Native compression failures fall back to the original URI. This confirms an avoidable large-file allocation risk, **not** an observed out-of-memory crash. Gallery preparation and camera submission take different compression paths.
4. Current `ReelVideoLayer.tsx` already uses Android `textureView`; the composer already avoids video playback inside its page sheet. Do not prescribe those changes as a new fix. Current empty/loading/playback-error states provide UI; a full-screen blank needs native or root-render evidence.

The December1 investigation made no source repair, upload-cap change, EAS build/update, backend mutation, report reset or successful native reproduction. The December2 bounded source repair below supersedes only the no-source-repair status. Existing [compression proposal](../engineering/design/MEDIA_SERVICE_PLAN.md#7-upload-compression-follow-up--2026-12-01-proposal) remains a separate design decision.

## Local bounded repair — 2026-12-02

Root outside Codex owns MediaUploadService and the two service regressions plus the existing mounted UploadVideoModal error case; also performs DOCUMENTATION/Data/SUPPORT integration. Existing `guest_access_review` performs independent read-only native API/allocation/actor review. No role/model/protocol or capability change; no new exported helper, database object, Storage path, transport provider or collector.

- Exact SDK58 reference cache and installed expo-file-system58.0.9 types/native implementation checked. Native prepared videos use lazy-imported `File.open(FileMode.ReadOnly)`; seekable file/content picker URIs are supported by this API. Non-seekable/cloud providers may fail safely; universal content-URI/native acceptance is not claimed.
- Oversize known metadata rejects before byte reading. Unknown/stale metadata reads at most8MiB+1 through <=512KiB transient chunks into one bounded destination. A cap-plus-one sentinel prevents truncated oversize uploads; accepted ArrayBuffer output is separately bounded to8MiB. Native compression-unavailable/failure original-URI fallback passes through the same limit.
- Reviewer identified SDK58 Android zero-padding after a shorter physical read and excessive object overhead from retaining tiny chunks. Both corrected: validate native offset against consumed/returned bytes, check positive known initial/final size against EOF total, and retain one destination. Invalid/empty/provider failure gives a path-free select-again error; handle closes in finally. Original-account checks remain before/after awaits; no Storage/row write on these refusals.
- Existing mounted composer catch/finally retains review/caption/rights, exposes error, unlocks deliberate retry/Close and does not call publication callback on failure. The existing failure case now also runs the size/read recovery messages. Success-dismissal ordering is unchanged and remains a separate native investigation.
- The first oversize admission regression failed on old source (metadata ignored; upload resolved). Corrected four focused suites/120 tests pass (mobile workspace Jest with explicit forceExit); fresh mobile and portal typechecks are included in the successful full gate below. An initial pnpm test flag invocation and a root-directory Jest invocation failed before valid execution; the corrected mobile workspace invocation supplies actual evidence. A premature run with the deferred-read fixture on old source was terminated, without deleting data or changing runtime settings.

This repairs a confirmed avoidable allocation boundary. It does not establish an OOM, reproduce the older APK, raise its upload allowance, make Expo Go encode, or verify S26 Ultra publication/navigation. No EAS/native build, hosted mutation, report reset, mock publication or GitHub push occurred.

## Final local receipt — 2026-12-02

- Four focused suites /120 tests exit0; existing mounted upload failure case expanded to network, size and native-read errors. Native File/handle boundary is mocked; real Supabase SDK/header transport regressions execute against synthetic responses. No device encoder/provider/memory measurement substitutes.
- Independent `guest_access_review` found no remaining concrete source findings after the two corrections. Sorted repository-relative path + NUL + bytes + NUL four-file SHA256: `f0b76f42ebde9d458087c45dd9c2bee1b97636805897a06ab2a52cee6502db67`. Production MediaUploadService SHA256: `f286f9535a6423f385c51d3eb8b854f9025cb20081580f088dce6cfbef4b014f`. Files: service, MediaUploadService.test.ts, MediaUploadService.actorTransport.test.ts, components/Reels/__tests__/UploadVideoModal.test.tsx. Reviewer did not separately rerun the120 tests; source/API review only.
- Full required repository gate, retained through `detection:scan --only quality-gate` with this checkout's private state, **passed exit0 from15:54:51.377Z to15:57:47.853Z**. This includes both typechecks, the complete mobile tests,217 portal tests and source/security/documentation guards. Retained gate output is limited to its final64,000 characters, so no recovered mobile-count claim. The separately selectable portal scan was skipped as intended because the full quality gate already runs it; broader runtime sensor gaps remain unverified.
- Data/Infrastructure/Layers/Exit/Security currency checks pass. Layers plan remains `6c6e254b1bcb`; the authorized Layers acknowledgement is a routed local notice, not a new plan or delivered specialist review. Exit baseline `fbf4ba9bdbf5`,24 components/127 tables/629 parsed functions/3 Edge Functions/17 Auth methods. Data lineage keeps the same media buckets/registered actor/transport; no new RPC/table/export/path.
- Gate source capture at15:57:47.791Z reported sourceCurrent=true, readyToCutOver=false and codeVerification=not-run (capture metadata is separate from the successful repository gate). Final documentation receipt is followed by same-turn documentation/source-currency checks; no deployment/readiness claim.
- Accepted native JS allocation includes one8MiB+1 destination, one <=512KiB read and a final bounded trimmed copy up to8MiB. Native/bridge peak memory and phone performance are not measured. Seekable readable content providers are the API contract; inaccessible/non-seekable providers fail safely.

Local source claims release after synchronized documentation checks; owner/DEVICE_QA retains the installed-build identity, native crash/recovery and no-duplicate publication/navigation acceptance.

## Next reproduction and closure evidence

1. Identify the installed EAS build and any applied update, then bind the test to its SDK/native modules and source. Current source uses SDK58; do not infer the APK version from repository config.
2. Record gallery/camera, duration, bytes, resolution/codec, the last progress/success state and whether the OS reports a crash. Test a small permitted clip once; avoid repeated Publish when commit status is unknown.
3. Reproduce while capturing the app's native crash/error and modal dismissal evidence. Android platform-tools/ADB is absent from this workspace, so no device logs were collected. Keep credentials, signed URLs and post contents out of shared reports; do not clear app data or erase existing device logs as a diagnostic shortcut.
4. Check the initiating account's committed post and Storage result through existing authorized tooling. Do not lift moderation or introduce anonymous reads to make a test video visible.
5. Repair the confirmed boundary, demonstrate a failing regression and its corrected result, obtain independent review, run required repository checks, and retest a matching Android EAS build. Closure requires visible recovery/navigation and no duplicate publication; local JavaScript tests alone cannot close this task.

Independent `guest_access_review` accepted this source/evidence record without findings; this was documentation/source review, not physical acceptance.

**Disposition:** bounded local source repair verified; physical investigation open; next owner DEVICE_QA/owner for installed-build/stage/file evidence, then UPLOAD/HIGHLIGHTS for the supported repair. Required physical acceptance remains open.

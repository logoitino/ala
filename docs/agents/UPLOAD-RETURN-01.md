<!-- Observed installed Android failure and source investigation; no native fix or release acceptance yet. -->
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

No source repair, upload-cap change, EAS build/update, backend mutation, report reset or successful native reproduction occurred in this investigation. Existing [compression proposal](../engineering/design/MEDIA_SERVICE_PLAN.md#7-upload-compression-follow-up--2026-12-01-proposal) remains a separate design decision.

## Next reproduction and closure evidence

1. Identify the installed EAS build and any applied update, then bind the test to its SDK/native modules and source. Current source uses SDK58; do not infer the APK version from repository config.
2. Record gallery/camera, duration, bytes, resolution/codec, the last progress/success state and whether the OS reports a crash. Test a small permitted clip once; avoid repeated Publish when commit status is unknown.
3. Reproduce while capturing the app's native crash/error and modal dismissal evidence. Android platform-tools/ADB is absent from this workspace, so no device logs were collected. Keep credentials, signed URLs and post contents out of shared reports; do not clear app data or erase existing device logs as a diagnostic shortcut.
4. Check the initiating account's committed post and Storage result through existing authorized tooling. Do not lift moderation or introduce anonymous reads to make a test video visible.
5. Repair the confirmed boundary, demonstrate a failing regression and its corrected result, obtain independent review, run required repository checks, and retest a matching Android EAS build. Closure requires visible recovery/navigation and no duplicate publication; local JavaScript tests alone cannot close this task.

Independent `guest_access_review` accepted this source/evidence record without findings; this was documentation/source review, not physical acceptance.

**Disposition:** investigation open; next owner DEVICE_QA/owner for installed-build/stage/file evidence, then UPLOAD/HIGHLIGHTS for the supported repair. Required physical acceptance remains open.

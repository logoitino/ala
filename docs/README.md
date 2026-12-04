<!-- Index current engineering and execution receipts without implying hosted readiness. -->
# Documentation index

Every document in the repo, grouped by who it is for. New here? Read the four entry points in
order, then dip into the folders as you need them.

- [RELEASE-AUDIT-01](agents/RELEASE-AUDIT-01.md) — bounded release basics, confirmed recovery repairs and device/provider acceptance gates.

## Entry points (read in this order)

Current gift-release packet: [COORD-02](agents/COORD-02.md) (whole-team duties),
[counsel packet](legal/GIFT_RELEASE_COUNSEL_PACKET.md), [guardian draft](legal/GIFT_GUARDIAN_CONSENT_DRAFT.md),
[Terms](legal/GIFT_DONATION_TIP_TERMS_DRAFT.md), [store draft](product/APP_STORE_GIFT_DRAFT.md).

| Document | What it answers |
| --- | --- |
| [UPLOAD-RETURN-01](agents/UPLOAD-RETURN-01.md) | Observed installed Android Publish blank screen, source findings, executed tests and required native reproduction. |
| [PROFILE-UPLOAD-01](agents/PROFILE-UPLOAD-01.md) | Own-profile account upload visibility, refresh, recovery and per-clip attribution repair evidence. |
| [COORD-02](agents/COORD-02.md) | Current whole-team Gift/Donation/Tip work order, actual executor receipts and remaining release owners. |
| [Gift counsel packet](legal/GIFT_RELEASE_COUNSEL_PACKET.md) | Source-bound legal decisions and draft review checklist, held for retained counsel. |
| [Guardian consent draft](legal/GIFT_GUARDIAN_CONSENT_DRAFT.md) | Proposed gift clauses and counsel-controlled version/re-ack plan; accepted consent remains intact. |

| Document | What it answers |
| --- | --- |
| [REVIEWER_START_HERE.md](REVIEWER_START_HERE.md) | **Outside engineer:** repo map, read order, `pnpm check` gates vs reports, money/minors locations, staging, scope freeze, who decides. |
| [../README.md](../README.md) | What this is, the repo map, how to run it, how we work. |
| [ONBOARDING.md](ONBOARDING.md) | Full setup (env, auth providers, simulator), your first day, where things are. |
| [GLOSSARY.md](GLOSSARY.md) | Code names vs. product words (`tips` = personal gifts, `reels` = Highlights, …). |
| [STATE.md](STATE.md) | Where the project is **right now** (one-page §0). Known broken §5 · owner decisions §6. |
| [STATE log archive](engineering/STATE_LOG_ARCHIVE.md) | Historical STATE §0 running log (not deleted). |

## engineering/ — how the system is built

[Conversation request audit](engineering/evidence/CONVERSATION_REQUEST_AUDIT_20261130.md) reconciles all owner requests and remaining external steps; [REQUEST-AUDIT-01](agents/REQUEST-AUDIT-01.md) records current repairs and verification.

| Document | What it answers |
| --- | --- |
| [UX-12](agents/UX-12.md) | Readable panels, compact decorative icons, wrapping text and popup spacing; actual local evidence and device/reference limits. |
| [APP-REPAIR-01](agents/APP-REPAIR-01.md) | Native readiness setup, offline reconnect preservation, actual regression/source review and separate undo/account-attribution findings. |
| [Gift/tip rollout](engineering/GIFT_TIP_ROLLOUT.md) | Prerequisite chain, coordinated checkout rollout, zero-cut containment and unverified provider/native gates. |
| [Gift rollout preflight](engineering/evidence/GIFT_ROLLOUT_PREFLIGHT.md) | Source bindings and actual bounded local/hosted read-only observations. |
| [FEED-01 Phase 1 smoke](engineering/evidence/FEED-01-phase1-smoke.md) | Local Jest receipt for Highlights picks, newest-first fallback, and hide. Signed-in device gaps stay open. |
| [FEED-01 go-live](engineering/evidence/FEED-01-go-live.md) | Owner merge order, $0 SQL apply, device smoke, counsel gates for interest feed Phase 1. |
| [FEED-01 counsel send](engineering/evidence/FEED-01-counsel-send.md) | Ready-to-send counsel email for Phase 1 Privacy line + Phase 2 open questions. |
| [FEED-ENDLESS Phase 0 audit](agents/FEED-ENDLESS-AUDIT.md) | Endless Home queue measure-first: pool size, end-of-feed behavior, signals, §0 diffs; Phase 1 design held. |
| [FEED interest Privacy draft](legal/FEED_INTEREST_PRIVACY_DRAFT.md) | Counsel candidate Privacy Policy line for Highlights picks; not accepted policy. |
| [PORTABLE_INTEGRATIONS](engineering/PORTABLE_INTEGRATIONS.md) | Shared app connection contract, matching target profiles and local installed-SDK compatibility tests. |
| [**Exit reading home**](engineering/exit/README.md) | **One folder** for Redundancy & Exit: charter, generated map/security report, migration runbooks, plans. Runnable code stays under `infrastructure/`. |
| [Portable connection plan](engineering/design/PORTABLE_CONNECTION_IMPLEMENTATION_PLAN.md) | REDUNDANCY-06 executable local portability plan and scoped specialist assignments. |
| [REDUNDANCY-06](agents/REDUNDANCY-06.md) | Actual local portability/client/profile/test execution and final verification custody. |
| [REDUNDANCY-07](agents/REDUNDANCY-07.md) | Actual Security/VP/Documentation execution, source fixes and final verification custody. |

| Document | What it answers |
| --- | --- |
| [Media service plan](engineering/design/MEDIA_SERVICE_PLAN.md) | Current video/photo contracts and proposed quality/compression/resumable follow-up§7; native/web gaps, byte-budget tradeoffs and device acceptance. Long videos off until measured costs, live deferred. |
| [Lovable UI/UX plan](engineering/design/LOVABLE_UI_UX_PLAN.md) | Whole-app design standard (owner 2026-11-04): tokens, Kit components, surface patterns, rollout status, what is not imported. |
| [Expo web app parity](engineering/design/WEB_APP_PARITY.md) | Same Expo Router app on web: Phase 1 Stripe.js + phone-column shell; later auth/upload/hosting phases. |
| [WEB-DESKTOP-AUDIT](agents/WEB-DESKTOP-AUDIT.md) | Phase 0 measure: width waste table, existing `WebAppShell`, panel inventory, Lovable zip gap. |
| [WEB-DESKTOP-01](agents/WEB-DESKTOP-01.md) | Facebook-style three-panel desktop design proposal; owner W1–W4 before Lovable / repo build. |
| [UI density audit](engineering/design/DENSITY_AUDIT.md) | 2026-11-08 tighten pass: TYPE/space before→after, Local + upload report, hard stops. |
| [Athlete story UI plan](engineering/design/ATHLETE_STORY_UX_IMPROVEMENT_PLAN.md) | Existing Calm Island story/tab scope, accessibility criteria and verification boundaries. |
| [UX-07](agents/UX-07.md) | Actual presentation exemption, source reviews, implementation and local UI verification receipts. |
| [ARCHITECTURE.md](engineering/ARCHITECTURE.md) | How the apps, Supabase, Stripe and Edge Functions fit together. |
| [SYSTEM_OVERVIEW.md](engineering/SYSTEM_OVERVIEW.md) | Executive summary, tech stack, directory map, feature tracker. |
| [BUILD_LAYERS.md](engineering/BUILD_LAYERS.md) | Generated L0–L9 stack map + role seats; owner `ARCHITECTURE_SYNC`; source `build-layers.json`; change log [ARCHITECTURE_CHANGE_LOG](agents/ARCHITECTURE_CHANGE_LOG.md). |
| [JEV.md](engineering/JEV.md) | Owner standing rule: include Jev (TypeSafe) on complex product/code decisions; how to brief, confidence bar, and what never leaves the machine. |
| [CONVENTIONS.md](engineering/CONVENTIONS.md) | Folder rules, file naming, where code goes, the comment standard (§5). |
| [INNOVATION_AND_HANDOFF.md](engineering/INNOVATION_AND_HANDOFF.md) | Test new solutions, retain decisions and evidence, and prepare understandable engineering/legal/investor handoffs. |
| [IP documentation implementation plan](engineering/design/IP_DOCUMENTATION_IMPLEMENTATION_PLAN.md) | Source-bound packet, safe update triggers and verification steps. |
| [Historical Recovery screenshot](engineering/evidence/recovery-reference-2026-10-13.png) | Local 2026-10-13 reference with synthetic identifiers/source hashes; not current hosted or IP verification. |
| [LOCAL-02](agents/LOCAL-02.md) | Game venue details and directions: approved scope, admin-first implementation and verification. |
| [SCHEMA.md](engineering/SCHEMA.md) | Every table, RPC, policy and storage bucket. Checked by `pnpm docs:check`. |
| [Timed trivia plan](engineering/design/TIMED_TRIVIA_IMPLEMENTATION_PLAN.md) | Approved 30/90-second server/admin/player work and local verification. |
| [QUIZ-02](agents/QUIZ-02.md) | New timed trivia enrollment and actual readiness; QUIZ-01 remains historical. |
| [CODE_ORGANIZATION_PLAN.md](engineering/CODE_ORGANIZATION_PLAN.md) | The engineering readiness plan: readiness phases R1–R4, from dev-only to a separate production environment. |
| [OWNER_ACTIONS_1_5.md](engineering/OWNER_ACTIONS_1_5.md) | Wave 0 leftovers the owner must run: artifact prune, staging smoke, Android EAS, counsel/SQL, R1-02/R1-03. |
| [ENVIRONMENTS_AND_HOSTING.md](engineering/ENVIRONMENTS_AND_HOSTING.md) | Laptop, development, staging, and production; the scalability ladder (no cache server we run; video host not selected); stay on Supabase or move to AWS / Azure; phases E0–E3. |
| [HOSTING_DECISION_BRIEF.md](engineering/HOSTING_DECISION_BRIEF.md) | Prior engineering recommendations plus the owner's $50/month follow-up (§10): phased costs, Supabase/AWS/Azure/own-server options, video workload, operating effort and a prepared Claude review. Prices unverified. |
| [GROWTH_CAPACITY_REVIEW.md](engineering/GROWTH_CAPACITY_REVIEW.md) | One accountable growth/capacity team, accepted measurement sources, per-service review triggers and CTO/owner decisions. |
| [STAGING_RUNBOOK.md](engineering/STAGING_RUNBOOK.md) | Standing up the staging project and a tester build. |
| [DEV_DATABASE_CATCHUP.md](engineering/DEV_DATABASE_CATCHUP.md) | Ordered SQL checklist to bring the development database up to date and switch Beyond posting on (owner decision 2026-10-16; not run). |
| [STAGING_DATABASE_CATCHUP.md](engineering/STAGING_DATABASE_CATCHUP.md) | Ordered SQL checklist to bring staging up to date (41 files since 2026-10-01, security fix first); prepared 2026-10-21, not run. |
| [TOOLING.md](engineering/TOOLING.md) | MCP servers for assistants (Playwright, Expo, Canva, Supabase dev, Figma): what each is for, sign-in, safety limits. |
| [TROUBLESHOOTING.md](engineering/TROUBLESHOOTING.md) | Metro, Expo, env and payment failures and their fixes. |
| [METRO-01](engineering/evidence/METRO-01.md) | Exact SDK request-abort reproduction, narrow streaming-render patch and local verification limits. |
| [TESTER_SCRIPT.md](engineering/TESTER_SCRIPT.md) | What testers do per role, and what to ask them. |
| [GUEST_ACCESS.md](engineering/GUEST_ACCESS.md) | Locally verified web/phone guest preview/account boundary, full-gate and retained detector outcomes, acceptance steps and pending hosted/CHECK-01 limits. |
| [DATA_PRIVACY_MAP.md](engineering/DATA_PRIVACY_MAP.md) | What personal data is collected, where it lives, and the gaps. |
| [MENU_STYLE_MAP.md](engineering/MENU_STYLE_MAP.md) | Shared sheet/menu components and which screens use them. |
| [AUDIT_REPORT.md](engineering/AUDIT_REPORT.md) | Interaction audits (newest at the top; older sections are history). |
| [design/ATHLETE_VERIFICATION_DESIGN.md](engineering/design/ATHLETE_VERIFICATION_DESIGN.md) | Athlete verification ladder, open sign-up, fake-highlight takedown. |
| [design/PHOTO_STORIES_DESIGN.md](engineering/design/PHOTO_STORIES_DESIGN.md) | Photo stories in Highlights: data model, RPC, screens, privacy rules and build ownership. |
| [design/PROFILE_PRIVACY_DESIGN.md](engineering/design/PROFILE_PRIVACY_DESIGN.md) | Profile privacy (PRIV-01): public / private accounts, per-item audiences, friends, blocking, hide from search, tag approval. |
| [ADMIN_MFA.md](engineering/ADMIN_MFA.md) | SCALE-01 admin two-step sign-in (TOTP, `aal2`) for the portal and Expo `/admin`: switches (default off), how the owner turns it on, what it does not cover. |
| [INFRASTRUCTURE_REGISTER.md](engineering/INFRASTRUCTURE_REGISTER.md) | Generated list of what Tapua'i runs on and how deeply the app is integrated (INFRA-01); owner `INFRASTRUCTURE`; source `infrastructure.json`. |
| [PORTABILITY.md](engineering/PORTABILITY.md) | Staying free to move hosts (PORT-01): what is portable, the Supabase ties, the two exits, the boundary guard and next steps. |
| [Exit reading home](engineering/exit/README.md) | Charter, generated exit map + security report, migration/cutover runbooks, implementation plans; change notices stay in [EXIT_CHANGE_LOG](agents/EXIT_CHANGE_LOG.md). |
| [BACKUP_OPERATIONS.md](engineering/BACKUP_OPERATIONS.md) | Private backup job configuration, complete offsite upload accounting, freshness checks, guarded retries and independent-copy retrieval. |
| [Infrastructure operator entry point](../infrastructure/README.md) | Executable backup tools, application containers, upstream Supabase setup and AWS/Azure Terraform folders. |
| [design/PAYEE_VERIFICATION_PLAN.md](engineering/design/PAYEE_VERIFICATION_PLAN.md) | Verifying people who receive donations (VERIFY-02): SSN to Stripe only, guardian proof (Stripe + school), two-admin payout override. |
| [design/MINOR_ACCOUNTS_DESIGN.md](engineering/design/MINOR_ACCOUNTS_DESIGN.md) | Minor accounts (MINOR-01): birth month and year, teen defaults, guardian link and signed consent, supervision, under-16 approvals, under-13 closure. |
| [design/PARENT_PAYEE_CONNECT_DESIGN.md](engineering/design/PARENT_PAYEE_CONNECT_DESIGN.md) | Guardian-as-payee and custodial money rules. |
| [design/COMMUNITY_DASHBOARD.md](engineering/design/COMMUNITY_DASHBOARD.md) | Selected Community Impact dashboard, scoped implementation plan and verification requirements. |
| [ENGINEERING_SUPPORT.md](engineering/ENGINEERING_SUPPORT.md) | Engineering Support under Dev: cross-system detection, retained scans, safe logs, incidents and verified repairs. |
| [detection-sensors.json](engineering/detection-sensors.json) | Declared app/admin/backend/finance/data/UI/feedback/tooling coverage, limits and gap owners. |
| [DATA_GOVERNANCE.md](engineering/DATA_GOVERNANCE.md) | DATA-01: the data control point, the rule (owner, writer, reader, purpose), how to change data, open findings. |
| [DATA_MAP.md](engineering/DATA_MAP.md) | Generated master data map: every table, view and database function with owner, writers, readers, triggers and screens; dead-code triage. |
| [BOOKS01_STAGING_REHEARSAL.md](engineering/BOOKS01_STAGING_REHEARSAL.md) | W0-10: apply the bookkeeping migration on staging, read-only checks, a practice month and a QuickBooks sandbox import. |
| [TRIVIA_STAGING_APPLY.md](engineering/TRIVIA_STAGING_APPLY.md) | Apply trivia (QUIZ-01 to QUIZ-04) and its prerequisites on staging by hand: 16 files in order, a read-only check after each, rollback notes, then the in-app tester steps. |
| [design/BOOKKEEPING.md](engineering/design/BOOKKEEPING.md) | BOOKS-01/02: Finance & Books hub, double-entry journal from the money tables, QuickBooks export, monthly routine and tax questions for the CPA. |
| [FEATURE_ADMIN_WORKFLOW.md](engineering/FEATURE_ADMIN_WORKFLOW.md) | Future features: admin contracts, implementation/evidence before app work, and registered lifecycle gates. |
| [design/EMAIL_NOTIFICATIONS_DESIGN.md](engineering/design/EMAIL_NOTIFICATIONS_DESIGN.md) | Approved account/donation email, Activity inbox and Profile preferences architecture; optional emails off by default; local implementation/delivery gates. |
| [design/EMAIL_NOTIFICATIONS_IMPLEMENTATION_PLAN.md](engineering/design/EMAIL_NOTIFICATIONS_IMPLEMENTATION_PLAN.md) | Notification backend, money source, staff-before-app controls and verification tasks with file ownership. |
| [Notification admin evidence](engineering/evidence/NOTIFY-01-admin.md) | Actual local staff/source review and checks, with SQL/provider and payment-authority limits. |
| [Gift-language string table](engineering/evidence/GIFT_LANGUAGE_STRINGS.md) | Before/after production strings, updated tests and parsed residual classifications. |
| [Gift-language residual grep](engineering/evidence/GIFT_LANGUAGE_RESIDUALS.md) | Every retained donat* source line, including identifiers and explicit holds. |
| [Tip-model admin evidence](engineering/evidence/MONEY-TIPS-01-admin.md) | Actual source/admin checks and no-cut/flag/privacy/payment limits. |
| [Tip-model app evidence](engineering/evidence/MONEY-TIPS-01-app.md) | App integration checks after the preserved admin checkpoint. |
| [Tip-model baseline](engineering/evidence/TIP_MODEL_BASELINE.md) | Pre-change10% calculation inventory, flag contracts and processing/settlement limits. |
| [Gift-language report](engineering/evidence/GIFT_LANGUAGE_REPORT.md) | Actual copy changes, residual vocabulary, frozen/dynamic exceptions and release dependencies. |
| [Notification app evidence](engineering/evidence/NOTIFY-01-app.md) | Profile/Activity implementation, final regression and local readiness with delivery limits. |
| [evidence/FAMILY_FUN_BUILD_DECISIONS.md](engineering/evidence/FAMILY_FUN_BUILD_DECISIONS.md) | Concrete Fan Zone and quiz build decisions, reasons and cost of changing them. |
| [evidence/QUIZ-01-app.md](engineering/evidence/QUIZ-01-app.md) | Actual local quiz participant/integration checks and remaining final gates. |
| [evidence/FUN-01-admin.md](engineering/evidence/FUN-01-admin.md) | Local Fan admin source/checks and independent gate recording. |
| [evidence/FUN-01-app.md](engineering/evidence/FUN-01-app.md) | Fan account journey, accepted local source checks and separate release work. |
| [design/ADMIN_DATA_CONSOLIDATION.md](engineering/design/ADMIN_DATA_CONSOLIDATION.md) | All desk/report data ownership, safe menu merges and analysis preservation evidence. |
| [design/MAIN_ADMIN_PORTAL.md](engineering/design/MAIN_ADMIN_PORTAL.md) | ADM-02: selected report design and all administration controls in one main Expo portal. |
| [design/COMMUNITY_DASHBOARD_QA.md](engineering/design/COMMUNITY_DASHBOARD_QA.md) | Community Home and report-format design QA: source/render comparison and local browser checks (screenshots in `design/community-preview/`). |

Also: [`supabase/migrations/README.md`](../supabase/migrations/README.md) for how database changes are made.

## product/ — what we are building and how it talks

| Document | What it answers |
| --- | --- |
| [ROADMAP.md](product/ROADMAP.md) | North Star, release waves, phases and mission track. |
| [STORY.md](product/STORY.md) | The mission in plain words and the guardrails that keep athletes eligible. |
| [VOICE.md](product/VOICE.md) | Money wording rules (Gift / Donation / Tip by recipient). Enforced by `pnpm copy:check`. |
| [USER_GROWTH_PLANS.md](product/USER_GROWTH_PLANS.md) | Growth and mitigation plans for guests, fans, uploaders/filmers, donors, athletes, guardians and partner users; proposed 30/60/90-day sequence. |
| [FAMILY_FUN_PLAYBOOK.md](product/FAMILY_FUN_PLAYBOOK.md) | Brainstorming draft: fan-video Game/Week/Month/Year recognition, family activities, badges, voluntary service, school spirit and separate money paths. |
| [PUBLIC.md](product/PUBLIC.md) | Public one-pager. |
| [APP_STORE_GIFT_DRAFT.md](product/APP_STORE_GIFT_DRAFT.md) | Current gift listing/review draft and held tip/processing copy; owner submits after counsel/build review. |
| [STORE_LISTING.md](product/STORE_LISTING.md) | **Draft** App Store / Google Play copy using the approved message. Not submitted; LEGAL review required. |
| [PRODUCT_FACTS.md](product/PRODUCT_FACTS.md) | Prices, splits, tiers. **Generated** by `pnpm docs:sync`; do not hand-edit. |

## legal/ — risk and compliance

| Document | What it answers |
| --- | --- |
| [Gift / Donation / Tip Terms draft](legal/GIFT_DONATION_TIP_TERMS_DRAFT.md) | Separate proposed terms for counsel; not lawyer-final. |
| [FEED interest Privacy draft](legal/FEED_INTEREST_PRIVACY_DRAFT.md) | FEED-01 Phase 1 picks Privacy Policy candidate for counsel; Phase 2 stays OFF. |
| [LEGAL_BRIEFING.md](legal/LEGAL_BRIEFING.md) | Every legal and money-copy risk as a lettered row. Owned by Legal. |
| [VERIFICATION_AND_SAFE_GROWTH_REVIEW.md](legal/VERIFICATION_AND_SAFE_GROWTH_REVIEW.md) | Joint Legal/Growth/Dev source review, guardian/Stripe/school checks, consent gaps and proposed owner decisions. |
| [IP protection plan](legal/IP_PROTECTION_PLAN.md) | Confidential copyright/patent/trademark/secret preparation, upkeep and presentation checklist. |
| [IP counsel packet](legal/IP_COUNSEL_PACKET.md) | Generated source-bound disclosures, rights gaps and supplied decisions/receipts; intake draft, not a filing. |
| [IP register](legal/ip-register.json) | Factual input, contribution/license gaps and preserved review/decision/filing records. |

## company/ — business context

| Document | What it answers |
| --- | --- |
| [FINANCE_OPERATIONS.md](company/FINANCE_OPERATIONS.md) | Office of the CFO: finance team, chain of command, how Finance requests data, monthly close and tax calendars, owner-only actions. |
| [COMPANY_PHASES.md](company/COMPANY_PHASES.md) | Company phases and the billing plan (when money becomes real). |
| [INVESTOR.md](company/INVESTOR.md) | Investor briefing. |
| [ALA_TEAM_BRIEF.md](company/ALA_TEAM_BRIEF.md) | Team brief for the ALA assistant bot. |
| [press/](company/press/README.md) | Press stills. |

`legal/` and `company/` hold material that outside contractors usually should not see. Before
giving someone outside the company access to the repo, move these two folders to a private
location (tracked in [CODE_ORGANIZATION_PLAN.md](engineering/CODE_ORGANIZATION_PLAN.md), R1).

## agents/ — the AI specialist roster

| Document | What it answers |
| --- | --- |
| [TEAMS.md](agents/TEAMS.md) | Department call sheet: who owns which screens and files, now / next / later. |
| [TEAM_HIERARCHY.md](agents/TEAM_HIERARCHY.md) | Org chart of departments and agents. |
| [VAULT-01.md](agents/VAULT-01.md) | Vault value ladder, wording, money-back arithmetic and owner decisions V1–V6 (approved 2026-11-15). Not built. |
| [VAULT-AUDIT.md](agents/VAULT-AUDIT.md) | Audit behind VAULT-01: what a Vault holds today, the pass payment path, fee math and hosted state. |
| [CHECK-01.md](agents/CHECK-01.md) | Cross-check protocol: which roles must check each kind of change, how the check flows up, the check-record template. |
| [CHECK-AUDIT.md](agents/CHECK-AUDIT.md) | Audit behind CHECK-01: existing review mechanisms, the last five landed changes and what they were missing. |
| [DETECT-01.md](agents/DETECT-01.md) | Engineering Support setup, file claims, detection gaps and actual verification. |
| [COORD-01.md](agents/COORD-01.md) | Actual Documentation and team-coordination assignments, checks, results and continuity limits. |
| [TEAM_STATUS.md](agents/TEAM_STATUS.md) | Current whole-team briefing, complete role coverage, gaps and next owners. |
| [HEALTH-01.md](agents/HEALTH-01.md) | Current-task evaluation, bounded telemetry and QA repairs, local health checks and remaining owners. |
| [GROWTH-01.md](agents/GROWTH-01.md) | Growth and Capacity Review setup, actual coordination/documentation checks, first measurement-gap baseline and next owners. |
| [INCIDENT_TEMPLATE.md](agents/INCIDENT_TEMPLATE.md) | Minimal incident evidence, owner, reproduction, repair and recovery handoff. |
| [FEATURE_ADMIN_TEMPLATE.md](agents/FEATURE_ADMIN_TEMPLATE.md) | Future feature registration and readiness checkpoint template. |
| [feature-admin.json](agents/feature-admin.json) | Enrolled future feature contracts checked by `pnpm feature-admin:check`. |
| [WORK_QUEUE.md](agents/WORK_QUEUE.md) | Ordered tasks with acceptance criteria and owners. |
| [FEED-ENDLESS-AUDIT.md](agents/FEED-ENDLESS-AUDIT.md) | Phase 0 endless Home queue audit (pool, end behavior, signals); design held for owner. |
| [IP-01](agents/IP-01.md) | Actual documentation/tooling execution, local checks and pending counsel work. |
| [REDUNDANCY-03.md](agents/REDUNDANCY-03.md) | Current exact-source release, Storage/runtime/evidence safeguards, actual independent reviews and pending cloud drill. |
| [REDUNDANCY-04.md](agents/REDUNDANCY-04.md) | Automatic current-source watcher, all-branch CI, actual activation and crash/failure/retention evidence. |
| [REDUNDANCY-01.md](agents/REDUNDANCY-01.md) | Actual backup/migration implementation receipts, independent review findings and pending operational rehearsal. |
| [DEPARTMENT_PLANS.md](agents/DEPARTMENT_PLANS.md) | Each department: what is in the app today, and what that team will do before a public release. |
| [EXPERT_STANDARDS.md](agents/EXPERT_STANDARDS.md) | The expert bar for each department, and which model is connected to each agent. |
| [ADM-01.md](agents/ADM-01.md) | Live tracker for the admin portal charts work (ADM-01): status, owner decisions, how to resume. Brief: [ADM-01_ASSIGNMENT.md](agents/ADM-01_ASSIGNMENT.md); fix list: [ADM-01_FIXES.md](agents/ADM-01_FIXES.md). |
| [ADM-02.md](agents/ADM-02.md) | Unified main admin: implementation claims, report/tool coverage and actual verification evidence. |
| [PLAY-01.md](agents/PLAY-01.md) | Browser media errors: scoped playback/dependency repair, ownership and actual verification evidence. |
| [SCALE-03.md](agents/SCALE-03.md) | Live scores over per-game Broadcast: topic/payload design, switch and fallback, RLS_SECURITY review, checks and unverified hosted work. |

The agent definitions themselves are in `.claude/agents/`; `pnpm agents:check` keeps them in step
with these files.

## Rules for docs

- One topic, one home. Link to it instead of repeating it.
- Paths in docs are repo-relative in backticks (`docs/engineering/SCHEMA.md`) or relative links.
- A doc that describes the past belongs in `CHANGELOG.md`; a doc that describes the present is
  updated in the same PR as the code.

### Engineering Support console

| Document | Purpose |
| --- | --- |
| [Engineering Support console](engineering/design/ENGINEERING_SUPPORT_CONSOLE.md) | Main-admin design and safety contract |
| [DETECT-02 ledger](agents/DETECT-02.md) | Implementation claims, verification and admin-first checkpoint |

| [DETECT-02 admin evidence](engineering/evidence/DETECT-02-admin.md) | Local checks and review limits |
| [DETECT-02 app evidence](engineering/evidence/DETECT-02-app.md) | Runtime integration, bounded recovery and final local checks |

| [Recovery runbook](engineering/RECOVERY_RUNBOOK.md) | Source version previews and approved database backup rehearsal |

## Beyond the Game continuation

| Document | Purpose |
| --- | --- |
| [BEYOND-01](agents/BEYOND-01.md) | Actual scoped implementation and review ledger |
| [Beyond the Game design](engineering/design/BEYOND_GAME_DESIGN.md) | Beyond switch on the Highlights bar and Beyond page (owner 2026-10-16; was a bottom tab), reviewed media and workout/Vault boundaries |
| [Coach-level move label design](engineering/design/COACH_LEVEL_LABEL_DESIGN.md) | SAFETY-01: local coach-level badge, switch and Highlights desk. SQL written, not applied. Counsel still open |
| [Figma UI/UX polish](engineering/design/UI_UX_FIGMA_POLISH.md) | Actual draft/plugin quota checkpoint, approved mock font, source reviews and proposed polish. |
| [UX-06](agents/UX-06.md) | Local Beyond/workout polish ownership, presentation exemption and actual verification. |
| [Implementation plan](engineering/design/BEYOND_GAME_IMPLEMENTATION_PLAN.md) | Ownership, admin-first gates and verification sequence |
| [CHAL-01 admin evidence](engineering/evidence/CHAL-01-admin.md) | Actual local operational checks and remaining acceptance scope. |
| [BEYOND-01 admin evidence](engineering/evidence/BEYOND-01-admin.md) | Actual private contribution/moderation checks, source limits and checkpoint. |
| [CHAL-01 app evidence](engineering/evidence/CHAL-01-app.md) | Actual local workout participant verification and release limits. |
| [BEYOND-01 app evidence](engineering/evidence/BEYOND-01-app.md) | Actual local dedicated-tab/contribution verification and release limits. |
## Fan Zone pilot

| Document | Purpose |
| --- | --- |
| [FUN-01](agents/FUN-01.md) | Actual build/review/evidence and release gaps. |
| [Fan Zone design](engineering/design/FAN_ZONE_DESIGN.md) | Private entry, exact permission, free ballots, media and admin contracts. |
| [Fan Zone plan](engineering/design/FAN_ZONE_IMPLEMENTATION_PLAN.md) | Owned implementation stages, admin before fan. |

## Weekly Sport Pop Quiz

| Document | Purpose |
| --- | --- |
| [QUIZ-01](agents/QUIZ-01.md) | Actual weekly pop quiz implementation/evidence. |
| [Sport Pop Quiz design](engineering/design/SPORT_POP_QUIZ_DESIGN.md) | Optional weekly questions, noncash badge and correction contracts. |

| [QUIZ-02 admin evidence](engineering/evidence/QUIZ-02-admin.md) | Timed authority/admin local acceptance, actor checks and actual checkpoint; participant follows selected gate. |
| [QUIZ-02 app evidence](engineering/evidence/QUIZ-02-app.md) | Actual timed account/full-check verification, review handoff and explicit release gaps. |
| [QUIZ-01 admin evidence](engineering/evidence/QUIZ-01-admin.md) | Local weekly quiz admin source, independent acceptance and actual checks; no hosted release. |

| [Timed trivia proposal](engineering/design/TIMED_TRIVIA_PROPOSAL.md) | Owner-approved design: opt-in, sports-first topics, 30/90 timing, question history and admin-first requirements. |

## Exit preparation continuation

| Document | Purpose |
| --- | --- |
| [REDUNDANCY-05](agents/REDUNDANCY-05.md) | Private backup setup and operational health execution. |

## Manual sport identity and compact fan UI (2026-10-21)

| Document | Purpose |
| --- | --- |
| [MULTISPORT-01](agents/MULTISPORT-01.md) | Current source/admin/app evidence and remaining activation gates. |
| [UX-09](agents/UX-09.md) | Compact Local/floating dock exemption and actual verification. |
| [Multiple sport design](engineering/design/MULTISPORT_PROFILE_DESIGN.md) | Approved manual primary, per-sport records and privacy. |
| [Multiple sport plan](engineering/design/MULTISPORT_PROFILE_PLAN.md) | Backend/admin-first and athlete/public profile execution. |
| [Compact fan design](engineering/design/COMPACT_FAN_UI_DESIGN.md) | Compact labeled menus, Local hierarchy and dock behavior. |
| [Compact fan plan](engineering/design/COMPACT_FAN_UI_PLAN.md) | Exemption, geometry, scroll state and verification tasks. |
| [UX-10](agents/UX-10.md) | Sport accents, compact fan tabs and video behind the floating dock; ownership and actual local/native evidence. |

### Gift checkout / tip-model completion evidence

| Document | Purpose |
| --- | --- |
| [GIFT_CHECKOUT_STRINGS](engineering/evidence/GIFT_CHECKOUT_STRINGS.md) | Before/after source string table stacked on the no-cut model |
| [GIFT_CHECKOUT_RESIDUALS](engineering/evidence/GIFT_CHECKOUT_RESIDUALS.md) | Current accounted raw donat* matches and explicit exceptions |
| [TIP_MODEL_REPORT](engineering/evidence/TIP_MODEL_REPORT.md) | Computation inventory, exact split-change size, flag tests and settlement limits |

- [UX-13 whole-app menu/function coverage](agents/UX-13.md) — complete local source/menu review, spacing and ordinary flow repairs; current-source tests/rendered evidence stay distinct from device/provider acceptance.
- [UX-14 existing-flow acceptance](agents/UX-14.md) — finite end goal, journey checks, evidence-led repairs and separately named external prerequisites.
- [UX-15 notifications and admin workspaces](agents/UX-15.md) — notification scrolling, Local poll contrast, admin UI/current-source accountability and independent access-boundary review.

- [UX-16 compact fan navigation](agents/UX-16.md) — bounded bottom dock and Search/Home/Beyond/Local density, preserved touch/font/clearance contracts and actual local verification.
- [UX-17 existing school/team directory](agents/UX-17.md) — bounded roster browsing, optional pending selection, distinct Local polls and verified admin-first handling.
- [UX-18 tighter navigation and Activity panels](agents/UX-18.md) — Android owner feedback, compact spacing and decoration with readable text and preserved actions.
- [UX-43 own profile parity](agents/UX-43.md) — own account name opens My Profile, first-post-only Filmer invitation, web Upload beside section tabs and own Stats for non-athlete accounts.
- [UX-42 tighter social-style spacing](agents/UX-42.md) — shared token and per-screen padding/gap/tile-floor tightening across fan screens; touch targets, dock clearances and media/landing styling preserved.
- [UX-41 compact Highlights attribution](agents/UX-41.md) — uploader-first account row, two-line caption, confirmed-only Featuring and details sheet; bounded existing-RPC identity read with privacy and lifetime guards.
- [VAULT-02 independent memberships and library](agents/VAULT-02.md) — default-off creator/per-Vault viewer authority and collection/audience foundation; new billing and protected playback remain inactive.
- [UX-40 Highlights-only Filmer panel](agents/UX-40.md) — the existing own/public athlete cards follow the Highlights section; new Vault subscription authority requires a separate model decision.
- [UX-39 Booster popup and cards](agents/UX-39.md) — bounded form/peek scrolling, readable sponsor tiers, current-profile navigation and scoped linked-worktree Skia repair.
- [Local source integration](agents/INTEGRATE-UI-01.md) — current contributions, fetched main, custody and exact merged-source verification; no shared-branch publication.
- [UX-38 foil effects and upload colors](agents/UX-38.md) — live decorative motion cancellation and bounded, readable limit facts on the integrated source.
- [UX-37 app/web visual continuation](agents/UX-37.md) — shared fan-heading accents and popup motion, explicit Profile tier-panel and Schools hierarchy coverage.
- [UX-36 Crew/Squad profile clarity](agents/UX-36.md) — Riding remains Flex; incoming Crew and outgoing Squad use compact paired counters and consistent list wording.
- [UX-35 reaction glow clearance](agents/UX-35.md) — Aura, Flex and Seki halos get breathing room inside the bounded reaction rail; actions and rewards unchanged.
- [UX-34 shared profile-photo polish](agents/UX-34.md) — eligible own/public/Account/Crew previews share the same photo framing and live reduced-motion effects.
- [UX-33 open UI acceptance](agents/UX-33.md) — actual available account web checks and giving short-height fallback; native/foreground/provider blockers explicit.
- [UX-32 named-surface coherence loop](agents/UX-32.md) — per-surface Highlights/Profile/Quiz/giving/Booster source review and bounded visual/motion repairs.
- [UX-31 shared shape, colour and live motion](agents/UX-31.md) — matched control preference/sheet radius and readable Save surfaces with preserved intentional styling.
- [UX-30 iterative popup/menu coherence](agents/UX-30.md) — bounded review/fix/verify loops for shared feedback/stages, full school labels and safe menu budgets.
- [UX-29 app-wide visual coherence](agents/UX-29.md) — consistent shared canvas, ordinary heading/empty/paused fixes and preserved intentional media/award styling.
- [UX-28 Local and poll presentation](agents/UX-28.md) — measured card columns, cyan wash/night poll intros and roomy choices with unchanged voting/source rules.
- [UX-27 desktop welcome containment](agents/UX-27.md) —600px story/actions with safe wide-web scroll and original moving-photo/narrow/native behavior.
- [UX-26 complementary web rails](agents/UX-26.md) — left navigation, right game/community context and desktop space without changing tablet/phone gates.
- [UX-25 welcome story continuity](agents/UX-25.md) — shared moving-photo landing/Sign in backdrop and measured small-screen account-sheet cap, with unchanged account gates.
- [UX-24 clear recovery cards](agents/UX-24.md) — shared heading hierarchy and bounded light/dark action labels with unchanged recovery handlers.
- [UX-23 Profile fit and motion-aware filters](agents/UX-23.md) — whole-control section wrapping and live Reduce Motion indicator handling; source/visual/device evidence distinguished.
- [UX-22 readable surfaces and consistent motion](agents/UX-22.md) — source-bound guest contrast, action/tab motion, wrapping Activity/Spotlight rows and standard profile fields; native acceptance remains separate.
- [UX-21 public profile and video presentation](agents/UX-21.md) — open a visible profile photo and give Highlights more room.
- [UPLOAD-STUDIO-01 upload studio and @ tagging](agents/UPLOAD-STUDIO-01.md) — upload start screen with limits, @ caption tagging and profile-grid caption editing.
- [POST-EDIT-01 caption editing](agents/POST-EDIT-01.md) — ownership, moderation and local verification.
- [UX-20 compact Activity panels](agents/UX-20.md) — tighter Notifications and gift rows with local verification and device follow-up.
- [UX-19 compact, consistent fan tabs](agents/UX-19.md) — one heading style, compact panels and a frosted navigation bar across the five fan tabs; text stays 14/12.
- [UX-19 implementation plan](agents/UX-19-PLAN.md) — eight tasks with tests: heading token, header, frosted bar, Activity, Local, Spotlight, Profile/Home, screenshots and gate.

- [Any-account Crew plan](engineering/design/PROFILE_ACCOUNT_CREW_PLAN.md) — source/admin, profile navigation and ranking verification steps.
- [PROFILE-CREW-02](agents/PROFILE-CREW-02.md) — any-account Crew, explicit following ranking, local and hosted acceptance.
- [PROFILE-CREW-01](agents/PROFILE-CREW-01.md) — expanded profile photos and bounded searchable Crew directory, local evidence and hosted rollout gaps.

- [Reusable staging vendor updates](engineering/VENDOR_UPDATES.md) — owner Terminal preview/apply, prerequisites and explicit exclusions.
- [FEED-PREFS-BOUNDS-01](agents/FEED-PREFS-BOUNDS-01.md) — client/database label limits, legacy preservation and owner validation handoff.
- [VENDOR-UPDATE-01 evidence](agents/VENDOR-UPDATE-01.md) — source ownership, local tests/review and hosted execution gaps.

- [Protocol and data-flow audit](agents/PROTOCOL-FLOW-01.md).

- [All-booster details and published business links](agents/BOOSTER-DETAIL-01.md) — admin-first source, privacy, control and test evidence.

- [QUIZ-UX-01 — playful quiz discovery and navigation](agents/QUIZ-UX-01.md): local scope, source/consent safeguards and actual verification.

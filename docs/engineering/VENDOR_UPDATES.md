<!-- Staging owner-run source deployments never change vendor accounts, prices or production settings. -->
# Reusable staging vendor updates

From the repository root, `corepack pnpm vendors:update` previews selected actions without authentication, networking or deployments. `corepack pnpm vendors:update --apply` is the owner-run staging path. This does not upgrade vendor services or dependencies; it publishes Ala code/schema to existing staging services.

Fixed Supabase staging target: `tucioqipfejqqqtuakdi`. Expo project: `7434ebc5-7ef5-4306-864f-c43f7d02a3de`; channel/environment/profile `preview`. No production mode. Existing Stripe payment and Connect integration deploy as explicitly named Supabase functions; never stripe-webhook, config push, secrets set, provider Auth settings, ad-hoc user/admin/role grants, seeds, pruning or migration repair. Explicitly reviewed migration SQL may change Auth triggers/RLS/grants; this helper does not semantically filter SQL.

Before hosted mutation: clean committed source, full local check, installed CLI flag verification, current target/config, owner Terminal confirmation. Database step uses an explicit-target dry-run with vault update disabled, then the owner approves the fingerprint of its recognizable pending-file inventory. A second dry-run must match before the fixed explicit-target push with `--yes`. Only that reviewed inventory is automated; no seed/role/include-all flags. Historical/manual schema must first be reconciled by the owner per migrations README; this tool never guesses or repairs history. Database/API success is not device, RLS parity or backward-compatibility proof. Keep one operator/deployment at a time.

OTA requires an exact preview binary baseline and conservatively refuses native/config/package/lock/patch changes. A requested preview build waits and freezes credential changes; it never submits to stores. Android is default; all-platform builds require existing iOS credentials. Build completion is not installation or physical QA.

Web Expo/API and Next hosting are still undecided. Explicit web selection stops before deploying anything; default reports it as unconfigured. Stripe products, prices, payout/webhook settings, secrets, OAuth and store release are separate reviewed actions.

Private receipts contain source commit, selected targets and step outcomes, not child stdout or credentials. Command exit success does not verify UX or remote configuration. Earlier successful steps remain applied after later failure; no silent rollback/retry. Inspect the receipt and fix the failed prerequisite before rerunning.

Implementation and exact check results: [VENDOR-UPDATE-01](../agents/VENDOR-UPDATE-01.md). Commands/options and one-time CLI setup will be added with the verified runner.

## Commands

```bash
cd ~/Documents/Tapuai-Workspace/ala
corepack pnpm vendors:update
```

The default is an offline plan. First selected staging deployment, including an Android preview build:

```bash
corepack pnpm vendors:update --apply --mobile build
```

After that build has finished and its baseline is saved, repeat compatible code/schema updates with:

```bash
corepack pnpm vendors:update --apply
```

Select only what changed (schema first, then functions, then phone):

```bash
corepack pnpm vendors:update --apply --only mobile
corepack pnpm vendors:update --apply --only database,functions
corepack pnpm vendors:update --apply --only mobile --mobile build --platform all
```

Commit/review **all** current changes before apply; it refuses a dirty checkout and rechecks tracked blob bytes before each mutation, including files Git index flags can hide. Ignored/uncommitted app/Edge source and SQL files are refused. The full quality check forwards a fresh per-checkout private source-state path, preserving earlier moved-checkout state. Existing native-input baseline is conservative: package/lock/patch/config/assets/shared-package changes require another build. Native source is hashed from tracked bytes; dynamic Expo configuration is refused until its target/env logic is reviewed.

During apply, type `UPDATE STAGING TEST` only after confirming the target and test-mode server secrets. Database review requires the exact displayed `SQL <fingerprint>` after inspecting its pending SQL/prerequisites/history; it re-reads the pending list and refuses a changed plan. Owner migration-history/baseline reconciliation is still required before routine db push; this helper never applies the canonical schema wholesale or repairs migration history. Coordinate hosted deployment with other operators: the local lock cannot provide an atomic remote snapshot.

## One-time prerequisites

The helper finds either PATH-installed CLIs or existing npm `_npx` cache entries, and accepts only the locally reviewed versions **Supabase2.118.0 / EAS24.8.0**. It never downloads tools automatically. If absent, use your Terminal:

```bash
npx --yes supabase@2.118.0 login
npx --yes eas-cli@24.8.0 login
```

Keep account tokens/passwords in provider CLI stores or your private Terminal environment; never in Git or chat. Database children are noninteractive: supply existing private `SUPABASE_DB_PASSWORD` through your Terminal's secure prompt if your CLI requires it; the helper never displays/retains that value. Confirm the EAS **preview** environment has the staging public Supabase URL/key, Stripe `pk_test_` public key and `EXPO_PUBLIC_APP_ENV=preview`. The helper checks the effective EAS environment without printing values and disables local dotenv overrides. The preview build profile now explicitly selects `environment: preview`; existing credentials and internal-distribution profile are retained. Existing server Stripe secret mode is an owner-verified prerequisite, not inferred from the public key.

After a finished build, install its APK/ad-hoc binary; OTA updates affect compatible installed preview binaries, **not Expo Go**. Expo Go uses the current Metro bundle. The script never automatically selects a paid plan or submits an app; EAS build quotas/cost remain your provider account's responsibility.

## Results and recovery

Receipts and native baselines live in `~/Library/Application Support/Tapuai/vendor-updates/`, private0700 directory/0600 files. They contain per-step/function success/failure/unknown states, source and recognized SQL/build identifiers. No raw child output or environment values are written into them. Local process-group cancellation escalates to kill after a bounded grace period; hosted requests/builds may still continue, so inspect their actual state before rerunning. SIGKILL/power loss can leave `run.lock/owner.json`; inspect its PID/source and hosted outcomes before manually clearing that one lock. Never clear another active run or other checkout's source state.

Earlier successful actions are not rolled back on a later failure. Commands are not a transaction across vendors. `selected-commands-succeeded` means the selected CLIs succeeded, not that schema/RLS/payment/playback/installation or full release acceptance passed. Web hosting, Stripe settings, OAuth, ad-hoc private admin/mock SQL, store submissions and production release stay explicitly outside this staging routine.

Local implementation verification:12Node behavior cases, independent corrected-source review and final full repository gate/217portal tests pass. Actual owner-run hosted apply has not been executed by this session. All earlier failures and final source fingerprints are retained in VENDOR-UPDATE-01.

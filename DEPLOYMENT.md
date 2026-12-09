# Deployment

Use the checked release workflow for `aabenbaneaften.dk`. This guide describes what the scripts do; it does not establish the currently deployed version or authorize a production change.

## Prerequisites

- Node.js dependencies installed with `npm.cmd ci` and .NET 10 SDK available.
- Cloudflare credentials with the permissions required by the selected operation.
- Docker Desktop with Linux containers for a full optimizer/container release.
- Production secrets for MFA, email, and SuperAdmin verified through the preflight.
- A reviewed migration diff and a protected location for database backups.

Local `.dev.vars` is never uploaded as production configuration. Read [MFA setup](docs/admin-2fa.md), [roles](SUPERADMIN.md), and [Cloudflare boundaries](CLOUDFLARE.md).

## Choose the operation

Run from the project root:

| Command | Effect |
| --- | --- |
| `npm.cmd run release:check` | Local build and tests; no production commands |
| `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Deploy.ps1 -CheckOnly` | Windows wrapper for local release checks |
| `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Deploy.ps1 -WhatIf` | Describe the full deployment without executing it |
| `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Deploy.ps1` | Full website and optimizer release, including remote migration |
| `npm.cmd run release` | Website release and remote migrations; does not deploy the optimizer |
| `npm.cmd run release -- --with-optimizer` | Release including the optimizer |

`ExecutionPolicy Bypass` applies to that PowerShell process. The wrapper resolves its own project directory, writes a transcript, and temporarily stops/restarts this project's development server and local optimizer when necessary. Direct npm release commands do not provide that process-management wrapper.

For the initial production SuperAdmin binding, use `Deploy.ps1 -SuperAdminMemberNo <verified-number>`. This reads the production member, verifies an open administrator, and stores its internal ID as a Worker secret. Subsequent releases preserve an existing binding. See [SUPERADMIN.md](SUPERADMIN.md).

## What the release verifies

[scripts/release.mjs](scripts/release.mjs) is the authoritative sequence:

1. Acquire a release lock and validate Cloudflare configuration.
2. For real releases, preflight MFA/email secret presence and SuperAdmin configuration. Local check mode skips production calls.
3. Build/test the .NET optimizer, create a new release UUID, and build the OpenNext artifact.
4. Run the Node test suite serially. Check mode stops here.
5. Export Production D1 and restore it to isolated SQLite. Check integrity, foreign keys, migration compatibility, and data preservation.
6. Apply pending remote migrations. Export again and compare original table content.
7. For a full release, deploy/check/connect the optimizer after database migration.
8. Apply the verified SuperAdmin binding when needed, then deploy the website.
9. Poll `/api/health` for the expected release UUID. Recheck the optimizer on a full release and write the receipt.

Do not run optimizer deployment ahead of a required database migration: its cron and Workflow use D1. Changes to match rules usually require both website and optimizer deployment.

For the configurable-priority rollout, let queued/running jobs finish before deploying the optimizer Worker/container and website together. The settings revision format changes, and an older solver cannot honor the new configuration. The application requires `priorityProtocol: 1` in solver responses for configured priorities. This feature stores configuration in existing JSON settings and requires no new database migration. See [optimizer objectives](optimizer-service/README.md#configurable-objectives).

## Migration workflow

### Arrangement and New Year tournament rollout

This rollout needs migrations `0025_many_black_knight.sql` and `0026_last_bedlam.sql`, the website, optimizer Worker/Workflow code, and .NET container from the same reviewed revision. Migration 0025 backfills weekly arrangement membership; 0026 permits NULL hours for simple participation and rebuilds signup triggers. Neither creates a real tournament play day or opens registration.

After deployment authorization, use the full release operation above, not the website-only command. Before starting, prevent new calculations and let queued/running jobs finish; inspect the target environment's job state through the existing operational workflow. The new arrangement/schedule revision rejects incompatible old snapshots. Do not retry an old snapshot as a tournament job. The result contract requires both `priorityProtocol: 1` and `formatProtocol: 3` for the tournament, including an explicit equal-allocation result.

The ordered release remains: protected backup and isolated restore/rehearsal, migration, verification of original data, optimizer Worker/container deploy and health checks, website deploy, then website release-health verification. Local `release:check` rehearses upgrades on synthetic fixtures; it does not inspect the current Production database. The actual release must still rehearse its fresh target backup before applying migrations.

Keep tournament registration closed until an administrator configures the confirmed 2026-12-31 15:00–17:00 play window, explicit courts, and opening/deadline in **Nytårsturnering → Admin → Opsætning**. Check member, Admin and configured SuperAdmin access, arrangement switching, and draft/publication identity in the intended environment. Live email delivery is a separate authorized operation; local tests mock it. Weekly import and replacement workflows are intentionally unavailable for the tournament; use participant corrections followed by recalculation/manual draft editing and publication.

If rollout fails, stop at the failed step and preserve the backup, migration status and logs. A completed migration remains applied. Prefer fixing forward with schema-compatible code: after tournament signups exist, reverting to weekly-only code is unsafe because it assumes numeric hours and unscoped events. Do not delete the arrangement, day or registrations to recover the website. Close public registration when that action is still allowed, stop new calculations, and prepare a reviewed maintenance patch that disables tournament navigation and server mutations while preserving stored participation; hiding navigation alone does not block direct requests. Restore data only through the existing [recovery procedure](GDPR_BACKUP.md) after explicitly assessing later member/privacy changes. There is no automatic database rollback or implemented one-click tournament maintenance switch.

### Generating and applying migrations

The planning-state feature requires migration `0024_planning_in_progress.sql` before the updated website is served. It adds the event flag and the job-insertion trigger, including a backfill for existing queued/running jobs. Use the coordinated migration/deployment workflow; documentation and isolated tests do not apply this migration to Sandbox or Production.

Edit the appropriate schema source and generate a new migration where applicable:

```powershell
npm.cmd run db:generate
npm.cmd run db:setup
```

Review generated SQL before use. Custom SQL tables are not fully modeled in Drizzle; maintain custom migrations, journal/snapshot metadata, and `drizzle/checksums.json` consistently. Never rewrite an applied migration or replace this process with schema push. Prefer additive changes; destructive changes require a specific data migration/recovery plan.

The release comparison preserves original columns and rows while permitting additions. Keep member changes quiet during the before/after export interval: a legitimate concurrent write can otherwise stop verification.

## Output and failures

Artifacts are private under `.data/releases/`, including SQL exports, isolated restore files, logs, and a successful `receipt.json`. Exports contain personal data and authentication material. Git ignore rules do not prevent cloud-folder synchronization.

A failed step stops later steps. Each child step has a 15-minute timeout and periodic progress output, except the serial Node test suite, which has a 45-minute total budget and a three-minute default timeout per test (individual tests can declare their own timeout). The test suite can take more than 15 minutes because isolated D1 integration tests run one file at a time. A suite timeout before backup/migration/deployment means those production write steps were not reached; read the step log to distinguish this from a failed assertion. Optimizer rollout waiting is configurable with `-ContainerWaitMinutes` (1–60, default 15).

Both optimizer verifications (before website deployment and after website health verification) retry within that wait window. A temporary container HTTP 500 or network failure at the final check does not immediately abandon an otherwise completed deployment. Persistent failure still stops the release without writing a success receipt. The optimizer check also verifies the configurable tournament timing (format protocol 3) with synthetic players and rejects an old solver protocol.

If the log already says the website was uploaded and deployed but the final optimizer check failed, completed changes remain live. First run `node scripts/optimizer-cloudflare.mjs check` to verify the existing service without redeploying or changing the database. Compare the website's `/api/health` release value with `lib/release-info.json`; a successful matching health check and successful optimizer check verify the deployed services, but do not retroactively create the failed run's receipt. If either check keeps failing, inspect the saved logs and Cloudflare container errors before deciding which component to repair. Do not restore the database just because a final health probe failed.

There is no automatic database rollback. If migration succeeds and deployment fails, the database has already changed. Inspect logs, completed steps, and backups before retrying. Use the [recovery procedure](GDPR_BACKUP.md) when data restoration is actually necessary.

`release.lock` prevents concurrent releases. Remove a stale lock only after verifying that no release is running. A successful local check does not prove that credentials or remote services will work later.

## Commands that bypass checks

`cf:deploy`, manual remote SQL, and individual optimizer deploy/connect commands bypass parts of the coordinated release. They are not substitutes for the normal workflow. `optimizer:check` performs authenticated remote health/solver checks with synthetic input; it is not an offline test.

Local checks change build outputs and `lib/release-info.json`, even though they do not change Production. Stop local development before invoking full builds directly.

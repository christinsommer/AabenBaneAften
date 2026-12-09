# Shared arrangements and New Year tournament implementation plan

Status: implementation steps 1–5 completed on 2026-12-07. Administrator timing controls added on 2026-12-09; repeat release verification before deployment. No deployment performed by this change.

This is the authoritative plan for extending this installation with multiple arrangements. Existing behavior is documented in [architecture](architecture.md), [business rules](business-rules.md), and [optimizer jobs](optimizer-background-jobs.md). Follow [repository instructions](../AGENTS.md), [development](development.md), and the installed Next.js documentation when implementing.

## Objective and scope

Keep one application, one database per environment, and shared member accounts. Allow members, Admin, and SuperAdmin to switch between **Åben Bane Aften** and **Nytårsturnering**. Reuse the existing registration, scheduling, administration, and optimizer components where their behavior applies.

Do not copy the database or create a separate account system. This is a focused extension of the current application, not the full ClubLab platform or a generic event builder.

In this document, an **arrangement** is the named activity selected in the UI. A **play day** is an existing `events` row. Åben Bane Aften has multiple play days; Nytårsturnering has exactly one. A **round** is one simultaneous set of matches on that play day. Preserve this distinction in code and UI.

## Confirmed requirements

- All existing members can use their current login and register for Nytårsturnering.
- Existing Admin and SuperAdmin permissions apply to both arrangements. Keep authorization on the server. SuperAdmin remains the configured internal player ID plus the admin role.
- Members register without selecting times, hours, or number of matches. Registration means availability throughout the tournament.
- Admin and SuperAdmin can register or withdraw a member using the same simple registration model.
- The tournament has one play day. Admin/SuperAdmin sets round count, uniform match minutes, a common warm-up/changeover duration, and the total start/end window. Defaults remain three 35-minute rounds and five-minute intervals.
- Confirmed tournament date/window: 2026-12-31, 15:00–17:00 Copenhagen time. Warm-up is 15:00–15:05. Round play is 15:05–15:40, 15:45–16:20, and 16:25–17:00.
- Members actively opt in. Once registered, they can withdraw until optimizer calculation starts, including after the registration deadline. Planning locks member withdrawal; publication must not reopen it.
- The system assigns match times. Existing match quality rules, member attributes, forbidden pairs, optimizer factors, and objective priorities are reused, subject to the format adaptations below.
- The selected arrangement is clearly visible to every role. The member header changes from “Åben Bane Aften” to “Nytårsturnering” when selected.
- Registration lists, waiting lists, matches, publication state, and planning jobs are separate for each play day.
- Åben Bane Aften retains its current registration preferences and scheduling behavior.

## Confirmed optimization and correction policy

- Try exactly three matches for every registered participant first. Only proven infeasibility permits a second solve requiring exactly two for everyone. If two is also impossible, return an error and retain the previous plan. A timeout does not justify fallback or uneven allocation.
- Doubles only. Neither arrangement reads the other's match history; tournament history is empty.
- A participant may skip one round between matches. Maximum rest is match minutes + twice the interval minutes (45 minutes with the defaults).
- Admin/SuperAdmin may change participants and courts after a completed or failed calculation, including after publication, when no calculation is queued/running. Member withdrawal never reopens. After calculation starts, the play date and registration dates remain fixed; playing times can be corrected between calculations.
- A published plan that no longer matches participants or courts is hidden from members until corrected/recalculated and published again. No automatic waiting-list selection or uneven allocation is introduced.
- Courts and registration window still require explicit administrator input before registration opens. No real tournament day is created by migrations.

No ranking changes, results table, or tournament scoring system are requested.

## Original implementation findings

- `db/schema.ts` already links signups, matches, match requests, substitutions, and optimizer jobs to `events.id`.
- `events.date` currently has a globally unique index. Different arrangements cannot currently share a date.
- `lib/schedule.ts::ensureEvent()` selects an active test or the next play day globally. Both `/api/app` and `lib/optimizer-server.ts` depend on this selection.
- Play schedules and optimizer defaults currently come from shared settings. Per-play-day optimizer weight overrides also exist and must retain their current semantics.
- `lib/signup.ts` assumes hours and selected starts. SQL signup-order triggers in `drizzle/0005_sour_roughhouse.sql` depend on positive `requested_hours`.
- `lib/optimizer.ts` and `optimizer-service/Scheduler.cs` assume 60-minute matches. The solver also contains a 90-minute consecutive-start constraint and a 20:30 singles threshold.
- Optimizer revisions and immutable job snapshots capture existing settings and play-day data. New format fields must enter this consistency contract.
- `app/open-bane-app.tsx` currently contains an Event tab with a placeholder Nytårsturnering sub-tab. It does not switch the application's data context.

## Proposed design

### Data model

Add a small `arrangements` table and an arrangement reference on `events`. Suggested arrangement fields are stable ID, unique slug, display name, registration mode, and format identifier. Use typed, validated format configuration for match duration, changeover, round count, and the eventual allocation policy. Keep configuration simple; two explicit formats are sufficient for this release.

Backfill all existing play days to Åben Bane Aften. Replace global date uniqueness with uniqueness on arrangement plus date. Enforce at most one play day for a single-day arrangement on the server, including concurrent creation. Åben Bane retains multiple dates.

Store tournament date, registration window, publication status, and plan on its existing play-day record. Resolve its three starts and available courts from its format and schedule, independently of Åben Bane's weekly start times. Changes to shared weekly defaults must not accidentally rewrite the tournament's explicit schedule.

Keep players, sessions, CR, spouse relations, forbidden pairs, optimizer priorities, and global optimizer factors shared. Preserve existing per-play-day overrides. Global setting forms must explicitly state that changes apply across arrangements; contextual controls must name the arrangement they affect.

For simple registration, make participation explicit rather than using a fictitious requested-hours value. Prefer a nullable `requested_hours` for simple-mode registrations, with positive participation determined by status and arrangement mode. Update all affected consumers and signup-order triggers together. Keep Åben Bane's existing numeric semantics unchanged. An internal solver adapter supplies eligible round starts and allocation bounds; members never submit those fields.

Audit all consumers of `requestedHours`, `availability`, signup status, and queue order: exports, reports, privacy records, job comparisons, waitlists, replacements, and administrative editing. Reject forged time/hour preferences in simple registration requests.

### Arrangement context and navigation

Keep Event → Nytårsturnering as the entry point, but make choosing it switch the entire workspace. Provide a persistent, explicit way back to Åben Bane Aften. Under either context, reuse Tilmelding, Kampplan, Forklaring og regler, Admin, and SuperAdmin as appropriate to the user's role.

Use the URL as the source of selection, with a stable arrangement slug and an explicit play-day identifier where needed. Refreshes, direct links, two browser tabs, exports, and plan-email links must resolve the intended arrangement independently. Do not store a single active arrangement on the shared user/session as the authoritative selection.

Introduce one server-side context resolver used by state reads and actions. Validate arrangement/play-day association, role, lifecycle, and action scope. Refactor `ensureEvent()` to resolve within the selected arrangement, including test selection. A tournament must not become Åben Bane's next date or active test.

Every scoped write carries and validates its play-day ID. Scope reads and mutations across app actions, optimizer APIs/jobs, plan import/export, historical plans, substitutions, and publication. Clear or remount contextual client state on a switch so old dialogs, polling responses, and pending operations cannot affect the new view. An empty or completed arrangement must remain identifiable and must not silently fall back to another one.

### Tournament registration UI

Show the selected arrangement, date, complete tournament time window, registration deadline/status, and participation status. Offer “Tilmeld mig” and “Meld afbud” when the applicable lifecycle rules permit them. Do not render time selection, requested-hours controls, or hour-based validation.

Admin and SuperAdmin use a member selector and a register/withdraw action. Preserve queue order and existing account/privacy restrictions. Allow registered members to withdraw after the registration deadline until planning begins. Recheck the planning lock in the database write so stale screens cannot race job creation. Publication must not reopen member withdrawal. Late-entry and administrative exceptions after planning/publication need explicit rules and must not silently recalculate a published plan.

### Optimizer and plan presentation

Add an explicit format contract to TypeScript inputs and the C# solver. Represent match duration, changeover, starts, and allocation bounds independently. Both implementations must agree on overlap and court occupancy. With a first start of 13:00, the three matches run 13:00–13:25, 13:30–13:55, and 14:00–14:25. The final match ends after 85 minutes; do not display a mandatory trailing changeover as playing time.

Retain balance, CR, spouse, forbidden-pair, partner-repeat, locked-match, and objective-order behavior unless an explicitly approved format rule requires otherwise. Audit each clock-based rule, including rest limits and singles eligibility, instead of carrying weekly clock thresholds into the tournament. Three rounds do not automatically mean three matches for every participant.

Separate the eventual allocation policy from member registration and match-quality objectives. Define it identically in TypeScript validation, C# constraints, preview summaries, and reports. Do not implement equal allocation merely as a weak objective if the decision requires a guarantee.

Propagate format and schedule through synchronous optimization, durable snapshots, revision/conflict checks, manual editing, locked matches, scoring, import validation, export, end-time rendering, emails, replacement availability, and unfulfilled-allocation reports. Tournament reports use matches/rounds, not hours. A format or schedule change must invalidate an incompatible in-flight save. Preserve existing priority-snapshot and planning-lock semantics.

## Implementation sequence and gates

### 1. Establish contracts and regression fixtures

- Inventory all global current-event selection, schedule loading, hard-coded durations, hour-based signup checks, and unscoped calendar/history queries.
- Define arrangement modes, URL context, simple registration semantics, and format input types.
- Create synthetic Åben Bane regression fixtures and tournament fixtures in isolated databases.
- Record unresolved decisions above. Do not enable tournament calculation until allocation, singles, and history policies are settled.

Gate: the existing application's expected behavior and context boundaries are captured in focused tests.

### 2. Migrate data and resolve context on the server

- Add the arrangement model, backfill, scoped date uniqueness, and simple registration support through a new migration.
- Follow the established migration workflow, preserving custom SQL, statement breakpoints, journal, snapshots, and checksums. Read the actual migrations; Drizzle does not describe every table or trigger. Do not use schema push.
- Add validated context resolution and scope state/actions/calendar/test selection. Preserve the default Åben Bane context for existing links where safe.
- Extend optimistic concurrency and job format snapshots as needed before exposing tournament actions.

Gate: migration rehearsal preserves existing IDs, signups, queue order, plans, triggers, and settings. Cross-arrangement access/mutation tests pass. Same-date arrangements and concurrent single-day creation are covered.

### 3. Deliver workspace switching and simple registration

- Replace the placeholder with actual arrangement switching and dynamic headings.
- Reuse administrative panels while clearly labeling global versus arrangement-specific controls.
- Add member and administrative simple registration actions and views.
- Cover no upcoming date, completed tournament, narrow mobile layout, and all three roles.

Gate: register/withdraw/queue operations remain isolated across arrangements, including multiple tabs, stale dialogs, forged requests, duplicate submissions, and concurrent edits. Åben Bane's preference UI remains unchanged.

### 4. Adapt optimization and every plan consumer

- Apply the confirmed allocation, doubles-only, isolated-history and administrative correction policies above.
- Implement format-aware validation and scheduling in `lib/optimizer.ts` and `optimizer-service/Scheduler.cs` together, with tests for both layers.
- Update durable job contracts and all time/allocation consumers listed above.
- Keep unsupported or incomplete tournament calculation blocked on the server until this gate passes.

Gate: a real local solver produces a valid three-round tournament draft; TypeScript independently validates it. Åben Bane regression tests pass. Job completion remains correct after logout, context switches, retries, and concurrent schedule changes.

### 5. Verify the complete flow and prepare release

- Exercise synthetic member, Admin, and SuperAdmin flows: select arrangement, register, close registration, calculate, inspect/edit, publish, and inspect the member plan.
- Check exports, mocked mail content, historical views, replacements, and arrangement-specific rules/help text.
- Run focused tests, TypeScript, relevant lint, optimizer tests, migration checks, and the local release checks required by the changed components. Stop development before full builds; release checks change build artifacts and release metadata.
- Review migration ordering and compatibility across the app, optimizer Worker, queued jobs, and .NET service. Drain or explicitly reject incompatible old snapshots; never interpret them as the new format by accident.
- Prepare a release and recovery procedure referencing the existing [deployment guide](../DEPLOYMENT.md), including disabling tournament entry and preserving member registrations if rollout fails.

Gate: all acceptance criteria below pass locally. Deployment, real email, and production writes require separate authorization; this plan does not grant it.

## Acceptance checklist

- [x] Existing accounts and permissions work for both arrangements without duplication.
- [x] The chosen arrangement is unmistakable in navigation, headers, dialogs, plans, exports, and plan-email content.
- [x] Direct links, refreshes, and simultaneous tabs preserve independent arrangement context.
- [x] Simple registration has no member-supplied time, hours, or match-count preferences.
- [x] Member, Admin, and SuperAdmin registration/withdrawal paths obey the approved lifecycle and retain correct queue order.
- [x] Registration, plans, tests, and calendar selection never leak into another arrangement.
- [x] Shared settings are labeled as shared; per-play-day overrides remain scoped.
- [x] Tournament scheduling has exactly three available rounds, 35-minute matches, and five-minute changeovers.
- [x] The approved allocation policy is enforced and its capacity/infeasibility behavior is understandable.
- [x] History and singles policies are explicit and tested.
- [x] Locked matches, manual edits, reports, historical plans and exports use the correct format. Tournament requests reject the unsupported weekly import/replacement workflows.
- [x] Jobs retain format/schedule snapshots and cannot save an incompatible plan after concurrent changes.
- [x] Åben Bane registration preferences, 60-minute scheduling, permissions, and publication behavior pass regression checks.
- [x] Migration rehearsal preserves existing data and custom SQL behavior using an isolated database.
- [x] Local verification and deployment status are reported separately, including remaining limitations.

## Implementation handoff

Implement in the sequence above, preserving unrelated workspace changes. At each gate, report what changed, checks actually run, and outstanding decisions. Continue independent implementation where possible; request policy decisions only when dependent behavior needs them. Never invent tournament dates, courts, allocation guarantees, or production configuration.

## Implementation record

### Foundation, 2026-12-07

- Added typed arrangement selection, validated play-day identifiers, simple registration input validation, and the confirmed withdrawal predicate. These are contracts for subsequent API/UI wiring, not a live registration feature.
- Added the three-round time calculator. Tournament allocation remains explicitly blocked in the existing optimizer input loader.
- Migration `0025_many_black_knight.sql` adds the arrangement catalog, seeds the two names, attaches existing play days to Åben Bane Aften, and scopes date uniqueness. It creates no tournament play day and opens no registrations.
- Custom SQL triggers preserve arrangement membership and enforce a single play day for a tournament, including archived history. The migration does not rebuild existing tables. The Drizzle journal, snapshot, and checksum manifest are updated.
- Scoped legacy weekly selection, calendar, signup history, date administration, signup-status changes, and optimizer history to prevent future tournament rows from entering the weekly workflow.
- Added a reusable request-local arrangement resolver, including explicit play-day validation and completed/empty tournament behavior. Public app routes still use the weekly context; workspace switching is the next integration step.
- Extended optimizer revision guards with arrangement identity/format. In-flight pre-upgrade jobs must be drained or allowed to fail the changed schedule guard during an eventual release; no deployment has been performed.
- Simple registration persistence and its queue triggers are deferred to the next schema change, together with all affected consumers. Existing `requested_hours` remains non-null until that coherent integration is ready.

Local verification: 35 focused unit/migration/export/plan-review checks passed; isolated D1 context, registration-defaults, member planning-lock, admin signup, and durable optimizer-job integration tests passed. The admin API test also verifies that weekly administration cannot archive or modify a tournament's play day/signup. TypeScript, focused lint on the new foundation files, migration snapshot consistency (`db:generate`: no changes), and `git diff --check` passed. Wrangler integration tests required execution outside the sandbox to write its AppData logs; their databases remained isolated and synthetic. No active Sandbox/Production database was migrated, and no full release build or deployment was run.

### Workspace and registration, 2026-12-07

- `/api/app` now resolves request-local `arrangement` and optional `eventId` URL parameters. The client forwards only those context parameters. Normal document navigation switches arrangements, discarding old component state, dialogs, and polling. Duplicate or cross-arrangement context is rejected; no session-wide selection is stored.
- Event → Nytårsturnering opens the tournament workspace. Persistent arrangement links provide a return path to Åben Bane Aften, including from an empty calendar. Headers use the selected arrangement name and wrap long names on small screens.
- The tournament has its own Tilmelding, Kampplan, Forklaring og regler, Admin, and SuperAdmin views. Shared member/CR, privacy, newsletter, administrator management, and SuperAdmin controls reuse existing components and server authorization. Weekly schedule/default controls are explicitly labeled as weekly/shared; tournament configuration is separate.
- Admin and SuperAdmin can configure the single tournament play day. Date/start/end fields initially suggest the confirmed 2026-12-31 16:00–17:30 window; courts and registration opening/closing fields require explicit input. No real play day is seeded. Initial creation stores closed registration, which an administrator explicitly opens or puts on its schedule. Configuration currently permits 1–10 courts, staying within the existing 32-slot limit for three rounds.
- Migration `0026_last_bedlam.sql` adds `events.format_config` and makes `signups.requested_hours` nullable. Simple registrations store NULL hours and `[]` availability, without inventing match wishes. The signup-table rebuild preserves all rows, original IDs, queue order, creation timestamps, and the AUTOINCREMENT high-water mark, and restores queue/privacy triggers. SQL guards prevent mixing simple and preference registration fields.
- Members actively join and withdraw through dedicated simple-registration actions. Withdrawal remains possible after the deadline until planning begins. Admin/SuperAdmin can register or withdraw other active club members before planning, including while public registration is closed. Later administrative changes remain disabled pending the corresponding policy.
- Signup writes atomically recheck play-day identity, configuration, lifecycle, registration window where applicable, profile closure, suspension, signup status, and queue position. A job inserted between reading and saving prevents the write. Duplicate/stale registrations do not reset queue priority; cancellation relinquishes it and rejoining goes to the back.
- The member response contains only their own participation; the roster and member-administration data are administrator-only. Password hashes are excluded. Publication never reopens member withdrawal.
- Tournament calculation, import/publication through the weekly app actions, and ChatGPT proposal controls remain unavailable. The tournament plan tab explains that the plan is pending and shows only configured round times. No tournament match-allocation algorithm or promise of match count has been added.

Verification: 47 focused unit/migration/export/plan-review checks passed. Isolated D1 integration checks passed for the tournament API (including a real database race against job insertion), arrangement context, weekly signup editing, planning locks, registration defaults, authorization, and durable optimizer jobs. `scripts/check-tournament-browser.mjs` passed with synthetic API responses at 1440, 390, and 320 pixels: member join/withdraw, switching back and forth, reload, administrative setup, and SuperAdmin controls. This is a desktop browser viewport check, not a physical-device test. TypeScript, focused lint, migration snapshot consistency, and diff checks are also part of verification. No active Sandbox/Production database was migrated, and no full release build or deployment was run.

At this stage the next work was format-aware optimization (step 4), recorded below. Before an eventual release, complete the full local release checks, rehearse both migrations, drain incompatible queued jobs, and obtain deployment authorization. To use the new registration UI in an environment, apply the migrations through the established workflow and explicitly configure the tournament's courts and registration window.


### Tournament optimization and plan flow, 2026-12-07

- Added explicit weekly/new_year match formats to TypeScript validation and the .NET CP-SAT solver. New Year has three starts 30 minutes apart, 25-minute doubles, five-minute changeovers and up to 35 minutes of rest. CR, spouse, forbidden pairs, partner-repeat rules, factors and configured objective priorities remain shared.
- The solver requires three matches per person, falling back to exactly two only after a proof of infeasibility. Failure/timeouts retain the previous plan. Result format protocol 1 and the allocation/proof marker are independently checked before durable job completion saves a draft. Old services cannot silently produce weekly-format tournament plans.
- Tournament input uses only active registrations, expands simple participation into availability for the three rounds, and has no history. The legacy internal requestedHours=3 field is a solver cap, never a stored member wish. Weekly history remains scoped to the weekly arrangement.
- Added tournament Admin calculation, manual draft editing, revision-checked publication, member own/all plan views, correct 25-minute Excel/calendar output and arrangement-specific mail links/content. Manual edits preserve the allocated match count and admit registered participants only. Weekly import and replacement actions remain explicitly unavailable in the tournament workspace.
- Administrative participant/court changes are atomically blocked during queued/running calculations. Afterward they are allowed, while member withdrawal stays locked. Published plans whose participant set or configured court slots changed are hidden from members; a corrected draft must be published again. Date/round/registration times remain fixed after calculation starts.
- No new migration was needed for optimization. The two existing arrangement migrations still need the authorized deployment workflow; no active database was changed.

Verification: the .NET self-test suite passed, including three/fallback-two/impossible tournament cases, invalid formats/rounds/history, and timeout without fallback. A real local solver plus isolated synthetic D1 integration passed the complete job, edit, publish, administrative-correction, stale-plan hiding and old-service rejection flow. Mail delivery was fully mocked; the test checks arrangement-specific content and rejects sending outdated plans. TypeScript independently validated the plans. The 31 focused validation/review/export/mail/calendar tests passed, as did weekly solver/API/durable-job regressions and isolated arrangement/migration/admin-signup checks. TypeScript, focused lint and diff checks passed. Synthetic Edge browser checks passed at 1440, 390 and 320 pixels, covering Admin calculation controls and published own/all tournament plans as well as registration/switching. This is viewport verification, not a physical-device test. Full release/build verification remains in step 5; no active database migration, deployment or real mail was performed.

The local release checks and migration rehearsal are recorded in step 5 below. This release uses simple registration, native calculation and manual draft editing; tournament import and replacement workflows remain outside its supported scope.

### Step 5: complete flow and release preparation, 2026-12-07

- The full local `Deploy.ps1 -CheckOnly` workflow passed: .NET build/self-tests, Next.js/OpenNext Cloudflare production artifact build, TypeScript build checks, and all **173 Node tests** (zero failures/skips). No production commands were executed. As designed, the check regenerated build outputs and `lib/release-info.json`.
- Added [release migration rehearsal](../tests/event-release-migration.test.mjs) through the established backup verifier. It restores a synthetic pre-arrangement SQL export, applies the pending migrations in order, compares original data, preserves the signup AUTOINCREMENT high-water mark, checks integrity/references and verifies repeatability. It creates no real tournament day and never opens the active Sandbox/Production database.
- Corrected the existing privacy backup/API fixtures to model a contiguous migration prefix and then apply later migrations in order. Skipping privacy migrations while applying newer dependent migrations produced an impossible database and duplicate-trigger failures. Backup comparison now checks original columns while allowing additive columns, matching the release verifier's contract. Both corrected tests passed in the full rerun; applied SQL and checksums were not rewritten.
- Extended tournament tests for locked matches, rejection of weekly import/replacement actions, history isolation in both directions, and historical plan rendering with both saved rows and the native 25-minute fallback. The real solver/D1 flow covers equal allocation, failure preservation, editing, publication, member locking, administrative corrections and fully mocked mail.
- Synthetic Edge checks passed for member/Admin/SuperAdmin views, switching/reload, own/all published plans at 1440/390/320 pixels, and desktop/mobile plan-editor interactions. These are viewport checks, not physical-device verification. Focused lint, migration snapshot generation (no changes), and diff checks passed.
- Added the coordinated [rollout and recovery procedure](../DEPLOYMENT.md#arrangement-and-new-year-tournament-rollout): drain old jobs, fresh target backup/rehearsal, migration, optimizer Worker/container and website rollout, then verification. Recovery preserves participation and favors schema-compatible fixes; there is no automatic database rollback or one-click tournament maintenance switch.

Next requires separate deployment authorization. The actual release must verify current target credentials/services and rehearse its fresh database backup; local synthetic verification does not establish Production state. After rollout, configure courts and registration opening/deadline in **Nytårsturnering → Admin → Opsætning**, keeping registration closed until ready. The confirmed play window remains 2026-12-31 16:00–17:30 Copenhagen time. No deployment, active database migration or real email was performed during this implementation.


### Playing window revision, 2026-12-09

The approved window is now 2026-12-31 15:00–17:00 Copenhagen time: warm-up 15:00–15:05, then rounds 15:05–15:40, 15:45–16:20 and 16:25–17:00. Matches last 35 minutes, with five minutes to change courts. Participants playing rounds 1 and 3 may rest 45 minutes. The all-three/all-two policy, doubles-only rule and history isolation remain unchanged.

TypeScript, C#, round generation, exports, UI and test fixtures use the new duration. Tournament result format protocol is now 2; incompatible old solver responses are rejected. Deploy the app, Worker and solver together using the coordinated rollout procedure, after draining old calculations. No SQL migration or active-database write is part of this revision.

Existing saved configuration is authoritative over form defaults. A short legacy window remains readable for administrative repair, closes new participation, and blocks calculation until corrected. Admin/SuperAdmin can edit playing times and courts whenever no calculation runs, including after publication; changing times hides an incompatible old plan and does not reopen member withdrawal. Set the first round to 15:05 and the end time to 17:00 in Admin, then calculate and publish again. Old plans without the new format marker are hidden from members.

The 2026-12-07 full-release verification record describes the earlier format. Repeat release checks before deploying this revision. User-authored rule-text changes are preserved; changing prose alone does not change withdrawal or replacement behavior.

Local verification of the final 15:05 start: 28 focused format/rule/export/calendar tests and both isolated tournament API/job integrations passed, as did the .NET self-tests, TypeScript, focused lint and synthetic browser checks. The integration covers repair of a legacy short window and rescheduling between calculations without reopening member withdrawal. No full release build or deployment was run for this revision.

### Final deployment verification recovery, 2026-12-09

The operator's deployment reached website publication but failed its final optimizer health probe with HTTP 500. Subsequent authenticated health checks returned 200; the website release ID matched the local release metadata. The existing optimizer then passed synthetic scoring, spouse, authentication and 35-minute tournament/protocol-2 checks. This diagnosis performed no deployment, database changes or real mail, and did not create a success receipt for the interrupted release.

The release script now applies the bounded optimizer verification retry window both before and after website deployment. Persistent failures still stop the release. The optimizer CLI reports handled errors, and its smoke check includes the current tournament protocol. Six focused retry/CLI/release tests and relevant lint passed. See the [deployment failure procedure](../DEPLOYMENT.md#output-and-failures) for verification without repeating migrations or deployment.


### Administrator timing controls (2026-12-09)

Admin > Opsætning now controls start (including warm-up), end, round count, uniform match minutes, and uniform warm-up/court-change minutes. The form previews every round and changeover before saving. Bounds are 2–32 rounds, 1–240 match minutes, 0–60 interval minutes, and at most 32 court/round slots. Required window length is roundCount * (matchMinutes + intervalMinutes); spare time at the end is allowed. Round one starts after warm-up; the last match has no trailing changeover.

The confirmed allocation policy remains exactly three matches each if feasible, otherwise exactly two each after proven infeasibility, regardless of available round count. Two available rounds therefore require the two-match fallback. No uneven allocation or fourth match is introduced.

The existing format_config JSON stores configuration without a schema migration. Legacy firstStart-only setup normalizes on read and is canonicalized on save; existing short windows remain repairable. Registration, member/Admin plans, rules, live preview, solver input, manual validation, job results, spreadsheet headers/durations and calendar match times use this configuration. Format protocol 3 and timing metadata prevent old jobs/plans from being saved or published under new timing. Coordinate app and optimizer rollout; do not reinterpret old in-flight snapshots.

Verification: 41 focused Node tests passed, including weekly regression, tournament timing, exports and release retries. Both isolated D1 tournament integrations passed; the job integration also exercised the real solver with four custom rounds, equal allocation, obsolete-job rejection, and stale-duration publication/email guards even when slot starts stayed identical. .NET self-tests, TypeScript, focused lint and the synthetic Edge browser checks passed. Mobile Admin tabs wrap without overlapping the setup form. No full release build, deployment, production database write or real email was performed for this revision.

### Member participant list (2026-12-09)

The tournament registration tab includes the same expandable **Se tilmeldte (count)** list as weekly registration, immediately below the join/withdraw button. Both workspaces share the display component, Danish alphabetical sorting and empty-state text. Authenticated tournament state exposes only IDs and names of active participants in the selected tournament; cancelled and weekly registrations are excluded. Administrative roster data remains restricted to administrators.

### Serial release-test timeout (2026-12-09)

The operator's next release stopped at the aggregate 15-minute Node-test limit, before backup, migrations or deployment. The saved log contained 161 completed tests and no failed assertions; execution had reached the tournament job integration. The serial suite now has a 45-minute total budget and a three-minute default per-test timeout; other release steps retain 15 minutes. No checks are skipped. Interrupted tournament test directories are ignored by Git. See [deployment timeouts](../DEPLOYMENT.md#output-and-failures).

Verification: six release/retry tests passed, including a check that the release child inherits the per-test limit. The remaining six test files from the interrupted run passed serially with the new options (18 tests, about two minutes), using synthetic data and isolated D1. Focused release-script lint passed. The full build/release suite was not repeated, and no deployment or production writes were performed.

# Changelog

> **About the history below.** This project was called **Sleuth** until July 2026 and is now
> **AEGIS**. Entries written before the rename say "Sleuth" — that is what it was called at the
> time, and rewriting them would make old entries claim a name the product did not yet have. The
> internal environment variables and code identifiers still use the `SLEUTH_` prefix deliberately;
> renaming those would be a breaking change for existing deployments.
>
> AEGIS ran in internal production from 2023 before this repository was made public — daily use by
> a ~10-person team across several Slack workspaces. Those entries are preserved rather than
> squashed, because the release narrative is the honest record of how the project matured, and
> deleting it would misrepresent a 2.5-year-old codebase as a new one.
>
> Two things follow. Entries predating publication reference **redacted client names** (`Client A`
> … `Client G`), placeholder infrastructure, and internal issue numbers (`GH-###`) whose issues live
> in a private tracker and are not publicly reachable — this is deliberate, not link rot. And they
> record decisions made for one team's workflow; read them as history, not as guidance. For what is
> actually production-ready today versus early, see [`HONEST.md`](./HONEST.md).

<!--
  ✍️ HOW TO WRITE AN ENTRY (please follow — this note lives above the first `## ` heading, so the
  `changelog` Slack command and the startup message never surface it; they lift the entries below).

  Lead every new version with a friendly, plain-language TL;DR in Sleuth's own first-person voice —
  one or two sentences on what actually changed *for a user* (a non-engineer should get it). THEN a
  `**Technical:**` block with the full engineering detail (files, flags, tests) — keep that depth, just
  put the human summary first. This is what makes the Slack deploy/`changelog` messages read less
  mechanical. See GH-408. Format:

  ## <version> - <date>
  <first-person, plain-language TL;DR of the net effect — e.g. "I've been updated so …">

  **Technical:** <the detailed engineering notes, as before>
-->

## 1.4.359 - 2026-12-27
I show who owns each task and when it was due before you confirm a thread. I skip tasks that need an owner or a new date and ask you to rescan if the thread changes. When you agree to tell someone about a change, I keep the month it takes effect separate from when you need to tell them.

**Technical:** GH-345 wires the workspace pipeline into thread mentions. The extraction schema identifies timing evidence separately from the request. Confirmation uses the reviewed title, owner and instant through the existing scheduling gateway. The optional ConfirmedTask identity distinguishes separate tasks on one source message. Reviewed operator cleanup checks the live snapshot at the bulk writer. Existing records and ordinary bulk requests retain their format. Thread extraction checks each deliverable separately and clears timing on a blank resolution. Ordinary reply analysis asks for distinct actions and the effective period of a change. The direct-request fallback reads only the live reply so an earlier request cannot supply a false trigger. Thread prompt v5 groups progress and implementation details for one deliverable. The title selector restores a matching proposal’s effective month before exact duplicate removal. The replay checks stored records and task bullets separately. A status-only preview can recover the named update from a cited question and the owner’s outstanding reply. Confirmation uses that same title. A named time zone or explicit UTC offset on a thread deadline gets converted once, including across daylight saving changes.

## 1.4.358 - 2026-12-26
I now understand "asap" and "end of day" as due dates. "Asap" gets a reminder about three hours later, and "end of day Tuesday" means Tuesday at 5 PM, not Tuesday morning. If it's already past 5 PM when you say "end of day", I'll remind you about three hours later.

**Technical:** GH-340: `date-extraction-instructions.md` had no rule for `asap`, so some models returned no date, and `end of day` fell through to the `8 AM` default. `asap` and `as soon as possible` now follow the `today` rule (3 hours after the base date). `end of day`, `EOD`, `close of business` and `COB` resolve to `5 PM` on the named day, or on the base date when no day is named, with the 3-hour rule once `5 PM` has passed. `end of week` and `EOW` are unchanged. The check that decides whether a message is worth reading now treats `as soon as possible` as `asap`, with the same guard against wishes and hypotheticals. Tests cover the new wording and both sides of that check.

## 1.4.357 - 2026-12-26
When you ask me to pull the tasks out of a thread, I now give each one to the person who was asked to do it. Before, I could hand a request back to whoever made it. If a thread doesn't say who should do something, I'll show it as unassigned instead of guessing.

**Technical:** GH-340: `multi-task-extraction-instructions.md` resolved the assignee to "the user from the source message", so models that follow instructions closely assigned requests to their author. The rule now names the person asked, keeps the author only for their own commitments, and returns null when neither is clear. The prompt version moves to `multi-task-v2`; the participant guard in `ExtractMultiTaskCandidatesAsync` is unchanged.

## 1.4.356 - 2026-12-26
I can now read a long thread through to the end instead of giving up partway, and I can work out due dates when your workspace runs me on Claude Haiku 5.5. Until now that model turned down every due-date request, so a message with a date got no reminder.

**Technical:** `date-extraction-schema.json` described `rationale` as "step-by-step details of how you produced your output", which Claude Haiku 5.5 refuses (`stop_reason: refusal`, category `reasoning_extraction`); it now asks for one short sentence naming the date rule. `ExtractMultiTaskCandidatesAsync` passes a new `maxOutputTokens` request option (16,000) that the Anthropic and OpenAI providers use in place of their 4,096 and 2,048 defaults; every other call keeps those defaults, and the Gemini provider still sets no limit. New tests cover the limit reaching each provider, the defaults staying put, and no AI schema asking for step-by-step reasoning.

## 1.4.355 - 2026-12-26
Your team can now have my open reminders checked against the Slack messages they came from. The review suggests clearer wording and points out reminders that look finished, and nothing changes until someone approves it.

**Technical:** New `skills/refine-reminders`. `refine-reminders.mjs prepare` splits a `bulk-edit-reminders` backup into private review packets with each reminder's source thread (`read-slack`) and any link states from `retire-closed-issue-reminders`; four read-only reviewers (`reminder-reviewer.md`, `claude-haiku-5-5`, `Read` tool only) propose keep, retitle, complete, cancel or unsure; `plan` rejects a close without an exact quote from a message after the request or a closed or merged link, mutual duplicates, a duplicate whose owners are not all on the reminder that stays, a title that fails `reminder-title-contract.js` or `task-grounding.js`, and any retitle of a multi-task reminder (it would delete the other tasks); `submit` dry-runs named rows through `bulk-edit-reminders` and sends them only with `--apply`, stopping if the wording, owners or GitHub links of a reminder it relied on changed since the review (`bulk-edit-reminders --expect`, checked on the read right before the send). No new write path and no server change. `skills/read-slack/read-slack.sh`: the temp-file template now ends in its Xs, because macOS `mktemp` took the old name literally and parallel reads collided. Rollback: delete the skill folder.

## 1.4.354 - 2026-11-20
I'm completing reminders on my own again once every GitHub issue or PR they link is closed. That check had been failing every half hour since November 7. There's also a new skill for reviewing and retiring the reminders I leave alone, such as ones that link both closed and open issues.

**Technical:** GH-331: `src/reminders-module.js` → `github-comment-relay` → `github-sync-module` is a require cycle, and `app.js` loads `reminders-module` first, so the sync module's top-level `RemindersModule` binding was the partial `{}` export. Since `4a85035` (GH-301) the poll cycle called `RemindersModule.GetReminderVersion` and threw on the first eligible reminder (335 errors per 7 days in production), so `EvaluateAutoComplete` never completed anything. The call now resolves the module at call time; the completion rule, version guard and notifications are unchanged. New test loads the modules in production order (red: the production `TypeError`; green after). GH-332: `skills/retire-closed-issue-reminders` adds a read-only finder over a `bulk-edit-reminders` backup that classifies each reminder's GitHub links (`gh api` REST) as all-closed, mixed, unknown (a failed lookup, never treated as closed), open or none, and a workflow that reviews each candidate and retires it through `bulk-edit-reminders --complete`. No new write path. Rollback: revert the one-line fix; delete the skill folder.

## 1.4.353 - 2026-11-13
In reminder lists I now show the client name before the linked task instead of inside the link, so the link is just the task.

**Technical:** GH-328. `BuildCompactReminderLine` takes an optional `ClientName` and renders it as plain `Client - ` text before the permalink; `BuildCompactTextForReminder` passes the GH-395 client label there instead of folding it into the summary. A title whose own stored text already leads with the client name is left as written. Client resolution, `ApplyClientPrefix`, stored reminder text, confirmation bullets, extra Key-task bullets and the published rebalance export are unchanged. Render-only; rollback is a revert.

## 1.4.352 - 2026-11-12
I can use nearby thread context for replies such as “I'll tell them tomorrow,” and keep useful communication titles instead of accepting a vague acknowledgment or discarding “Inform” as an unknown name.

**Technical:** GH-55 extends the existing object-position detector with `them`, keeping the temporal exclusion specific to `this`/`that`; removes affirmative prefixes only before already-recognized request/commitment framing; adds the observed leading verb `inform` to the bounded grounding allowlist. Existing context bounds, owner/date planning, person-pointer repair, FSM and common confirmation/persistence paths remain in place. Twelve cases in existing Jest suites plus three real-model replay fixtures; new optional grader openings accept communication paraphrases and reject a change task in their place. Local Luna-title/gpt-4o-date replay passed 3/3, with matching confirmation/stored text and tomorrow retained as deadline. Default gpt-4o-mini still omitted the effective month; recipient identity may remain implicit. Experimental prompt edits showed no observed benefit and were removed. The echo filter that deletes restated pointer titles keeps the earlier it/this/that detector (`IsBarePointerReference`), so a topic-bearing title such as “Tell them about the April downgrade” is no longer dropped beside a sibling task. No prompt, live model, schema or package-version change. Rollback: revert the helper changes; no migration. Historical GH-55 rollout and broader quality work remain open. Evidence: `TESTS-RESULTS/2026-11-12+GH-55/verification.md`.

## 1.4.351 - 2026-11-09
I keep useful reminder titles when they start with “Compile” or use plural acronyms already present in the source, instead of replacing them with a vague follow-up.

**Technical:** GH-318 extends the existing grounding helper's bounded imperative list and whole-token plural matching for unquoted ASCII acronyms, including two-letter stems such as PRs and IDs. Quoted terms, proper names such as Teams, invented acronyms, numbers and dates retain their checks. No prompt, model, admission, persistence or server changes. Existing grounding/selection suites cover positive and refusal controls. Rollback: revert the helper change; no data migration.

## 1.4.350 - 2026-11-07

I now keep weekday alternatives intact when updating a reminder title. If a submitted title ends in an unfinished “and,” “or,” or “but,” I refuse it rather than saving a fragment.

**Technical:** retitle/title-contract fix: schedule stripping treats trailing conjunctions as dangling endings and preserves the full scheduling phrase instead of removing just its last weekday. The shared validator rejects incomplete conjunction endings, including before closing punctuation, without inspecting protected quoted names. Existing title, API and reminder suites cover alternatives, stacked times, exact writer input and no-write refusal; quoted task names and ordinary deadline cleanup keep their existing behavior.

## 1.4.349 - 2026-11-07

Your bot can now safely update reminders and GitHub links, including restoring missing List rows after a failed save. My update notices also show a clear, plain-language summary.

**Technical:** GH-301 promotion review: durable-create recovery passes its stamped key through the owning reminder save path and resumes List fanout after persistence. Shared-list addition reuses an existing cached row, matching per-user behavior. Shared and per-user write failures propagate; stamped bot creates and their recovery reject failed List writes so the API keeps them retryable. A witnessed initial-save failure reproduced missing fanout; API, real-module and list regressions verify recovery and repeat safety. Bot setup docs now list shipped link edits; added helper parameters and return tags follow the coding guide.

Your bot can now safely update reminders and GitHub links. My update notice also gives you a clear summary: development notes say “Latest changes,” and unavailable branch names are left out.

**Technical:** startup-message helpers rename an Unreleased excerpt heading, stop before the technical block, and omit unknown/detached Git branch labels. Package version remains the deployed package value; full changelog commands remain unchanged. Existing startup tests cover the screenshot and unavailable/known branches.

The bulk-reminder tool now works with scoped bot keys over HTTPS. It uses the versions it backed up and saves an exact request for deliberate retries; it refuses an uncertain create replay that could duplicate a reminder.

**Technical:** GH-301 bulk CLI: principal detection, HTTPS/no-tunnel requirement, explicit User-Agent,
redirect refusal, backed-up ifMatch, per-write Idempotency-Key and private prepared requests. Exact
replay binds endpoint/workspace/principal, never refreshes versions, and refuses every create replay because a pending GET cannot guard against concurrent closure.
Prepared requests stay immutable; responses use separate exclusive result files so a failed result
write preserves the original retry key/body. Malformed replay files/actions are refused before
HTTP with an actionable error. No automatic retries. Bot reassign/force/senderId and
multiple actions on one ID are refused locally; legacy operator behavior is retained. Added
--set-links and documented `node -- <script>` to avoid native Node interception of --env-file.
CLI child-process contract tests exercise actual argument parsing, request metadata and receipts
with HTTP intercepted; no live mutations.

A thread you stopped stays stopped when reminder links are cleared and restored. If a link edit fails to save, I also wait for a successful save before confirming an unchanged retry.

**Technical:** GH-301 / PR #308 review corrections. Relay stop checks and propagation use all pending
thread members independently of current linked targets. The link writer persists unchanged retries
through the existing save chain before acknowledging them. Both review failures were reproduced on the
prior head; 306 focused tests, build and structural guards pass. Coding-guide callback/JSDoc nits fixed.
Full local Jest: 3030 pass and the same baseline-confirmed thread-memory failure.

A bot can now replace or remove a reminder's GitHub links, limited to repositories its administrator explicitly grants. If a link changes during a GitHub check or a queued thread reply, I discard the stale action instead of completing or commenting against the old links.

**Technical:** GH-301 scoped `set-links` uses the existing bulk prepare/apply, per-principal
`githubRepositories` grants (default deny), version/idempotency and redacted audit paths. A new owning
reminder setter preserves [] across restart and marks projection coverage gapped before its version
recheck and serialized durable save. Sync passes a pre-fetch version to the existing completion writer
and counts/notifies only true. Relay snapshots links before AI and checks originally eligible/current
pending targets immediately before each fetch; started ledger events preserve concurrent stop state.
Link edits do not change thread-wide stop flags. Already-dispatched public comments cannot be recalled.
MCP remains deferred. Verification: existing API, reminder, sync and relay suites, with five observed
negative controls against the old consumers; receipts under TESTS-RESULTS/2026-11-07+GH-301/.

Your external bot's development pilot passed its HTTPS checks, including retry handling, conflict refusal and cleanup. The remote MCP adapter is deferred so the remaining work can focus on links and delivery.

**Technical:** GH-301 operator scope decision (2026-11-07): Phase 3 remote MCP is deferred until explicitly
resumed and removed from the current completion gate. Direct HTTPS remains the external-bot interface;
the existing local read-only stdio MCP is unchanged. Reviewed both private pilot receipt sets as one
continued run: create/replay, retitle, stale-version refusal without mutation, reschedule, complete/replay,
cancel and readback passed; final active snapshot exactly matches baseline, with no writes to
pre-existing reminders. Public evidence is sanitized; raw receipts stay private. This does not verify
link editing, production promotion or delivery of PR #307.

Bot setup notes now explain how to identify the client on every request and recognize a refusal from the HTTPS front end. When I refuse a bot change, my audit log now records the refusal and its code.

**Technical:** GH-301 follow-up: document an explicit `User-Agent` on reads and writes, including the
plain-403 behavior possible before Sleuth receives a request. `WebAPI.#HandlePrincipalBulkAsync` now
logs request-level `success:false` outcomes through the existing redacted `principal-denied` logger
instead of `principal-write`; failures without a code use `invalid-request` in the audit only.
Responses and mutation behavior are unchanged. Extended existing audit coverage for stale versions,
disabled channels, missing/stopped workspaces and create-replay save failure. Web API suite: 76 passed;
build passed. Refreshed the project status to reflect merged Phases 0–2 and remaining follow-ups.

I also stopped warning that a newly created Slack List row lost its scheduled time when its date cell was correct. Missing or changed date cells still produce a warning.

**Technical:** GH-301 Lists follow-up. The row schema writes `created_on` as display text, while
`CompareReminderData` still compared a numeric `scheduledTime` that `#ValidateListItem` deliberately
leaves null. The validator now passes the parsed display cell to the comparator, which compares it
with the same formatter used at write time. Extended the existing row create/update/delete test for
records with and without source messages, including missing and altered date readbacks. Lists,
formatting and Web API suites: 188 passed; build passed. No persistence or scheduling changes.

The bots your team trusts can now also add reminders and fix their wording or time, not just close them. If a
reminder changed after the bot last looked, I refuse the change instead of overwriting it, and a bot that
retries a create while that reminder is still open gets the same reminder back instead of a second one.

**Technical:** GH-301 Phase 2.
- **Bot actions:** principals may now `create`, `retitle` and `reschedule` as well as `complete`/`cancel`,
  each with its own field allowlist. Every non-create action requires `ifMatch`, taken from the new `version`
  on principal reads.
- **Versions:** `RemindersModule.GetReminderVersion` digests the fields a bot edit reads or overwrites (text,
  due time, ordered owners, links, state, snooze, DND and relay flags). Nothing is stored.
- **Conflict checks:** batches are checked whole before any write. The complete, cancel, retitle and reschedule
  writers take an optional `ExpectedVersion` and re-check it at the moment of mutation; retitle also re-checks
  after its ledger-gap await.
- **Bot creates:** a create must be alone in its request, is allowed only in channels with auto-scheduling
  enabled, and is checked against the title contract. It is stamped with `ApiCreateKey`/`ApiCreateFingerprint`
  before the first save, so a retry after a restart returns the same reminder.
- **Unchanged:** legacy callers. Editing GitHub links is deferred to a follow-up.
- **Tests:** `tests/web-api-reminders.test.js` and `tests/reminders-integration.test.js`.

Bots your team trusts can now read and close your reminders without anyone sharing the server password.
Each bot gets its own key, limited to your workspace. You can switch a key off at once, and it only works over
a secure connection. Nothing changes until an administrator turns it on.

**Technical:** GH-301 Phase 1. New `src/web-api-principals.js` handles bot principals:
- `slp_<id>_<secret>` tokens, checked against `<data dir>/web-api-principals.json`, which holds SHA-256 hashes
  and grants and is re-read on every request;
- strict entry validation; socket TLS or a loopback peer only, never `X-Forwarded-*`;
- exact matching for the two allowed routes;
- an in-memory idempotency store that reserves the key before any write.

`#AuthorizationMiddleware` admits principals only with `WEB_API_BOT_PRINCIPALS=1`, workspace- and scope-bound.
For principals, the bulk route allows only complete/cancel. It rejects unknown fields and non-UUID ids, uses a
server-owned reason, requires `Idempotency-Key`, and logs one JSON audit line. The reminders GET gains principal
paging (`limit`/`offset`, `X-Total-Count`). Legacy bearer behaviour is unchanged. New CLI:
`scripts/web-api-principal.js`. Tests: `tests/web-api-reminders.test.js`. Docs: `docs/web-api.md` → Bot principals.

Your team's tools can now fix reminders without anyone touching my files by hand: they can rename one, move
it to another day, hand it to someone else, or add a new one, and my Slack Lists follow along. They also take
a backup first and can open the server connection themselves.

**Technical:** GH-290. `POST /workspace/:name/reminders/bulk` gains `retitle`, `reschedule`, `reassign` and
`create` beside `complete`/`cancel`; the whole batch is validated first (title contract, ISO dates, Slack user
ids, create owner) and refused on any error. Writers: `UpdateReminderSummaryFromListAsync` gains
`SyncLists`/`ReturnStatus` options; new `RescheduleReminderAsync` (FSM Rescheduled→Scheduled, emits
`ReminderScheduled`) and `ReassignReminderAsync`; `CreateReminderFromListRowAsync` takes several owners,
`SkipListSync:false` and `RequireOwner`. Summary and owner edits record a ledger coverage gap first. The
posting pass now skips a snapshotted entry that is no longer `overdue`, so a reminder rescheduled mid-batch is
not posted. `ListsModule` adds `SyncReminderScheduleAcrossListsAsync` and `MoveReminderBetweenUserListsAsync`
(per-user rows move, the shared row is updated in place). `skills/bulk-edit-reminders` adds the matching flags,
a `backup` subcommand and `--tunnel`. Complete/cancel responses are unchanged. Tests in
`tests/web-api-reminders.test.js`, `tests/reminders-integration.test.js` and `tests/lists-module.test.js`.

My reminder lists now show the right age. A reminder you made yesterday afternoon used to say "created
today" in the next morning's list, which made it look like it had just appeared; it now says "1 day old".

**Technical:** GH-297. `BuildCompactTextForReminder` (`src/reminders-display-utils.js`) and the reminders
export's `display.ageDays` (`src/web-api.js`) subtracted a real-UTC `CreatedOn` from
`DateUtils.GetCurrentDateInTimeZone()`, a localized-UTC value, so ages fell short by the zone offset (8 h in
Pacific), and they floored elapsed 24 h blocks. The rebalance view (`show-rebalance-reminders-command.js`)
had the elapsed-hours part. New `DateUtils.GetCalendarDaysBetween(tz, from, to)` counts local calendar
days; all three sites use it (rebalance falls back to UTC for exports without `display.timeZone`).
`display.ageDays` keeps its shape but can change by one for some reminders. Tests: cases added to
`tests/date-utils.test.js`, `tests/reminders-display-utils.test.js` (parity test now on a frozen clock),
`tests/show-rebalance-reminders-command.test.js` and `tests/web-api-reminders.test.js`; the three call-site
cases are red on the previous code. Codex plan QA confirmed the defect with a measured probe.

If you asked me a question in a thread, such as what a file you just uploaded says, I sometimes answered with
your open-task list instead. I now run a command on my own only if it was cleared to run that way before
October's `rmm` update; the newer ones still work when you ask through `rmm`.

**Technical:** Active router takeover reused `CanExecuteWithIfl`, the explicit `rmm ifl` contract (GH-233).
PR #270 (GH-181) gave `ask-reminders`, `scan-image-for-text`, `make-list-from-image` and
`convert-text-into-slack-list` canonical builders and put `ask-reminders` in the resolver catalog. Flash Lite then
read "what is the marker in the uploaded file?" as `ask-reminders` at 0.85, and takeover ran it (dev router
corpus 2026-10-27; the 2026-10-11 record for the same text has no intent). A new catalog field,
`CanExecuteFromTakeover`, absent means no, now also gates `RouterShadow.ShouldExecute`. It is set on the 22
commands takeover could already build and run before #270; those four stay `rmm ifl` only. Tests:
`tests/router-shadow.test.js` (the new flag fails closed; red with the gate line removed) and
`tests/chat-module.integration.test.js` (the selftest phrase as `ask-reminders` at 0.85 is skipped; red with
the flag set true).

You can now close a whole batch of reminders from an agent session instead of reacting ✅ to each one in
Slack. A new skill backs up the workspace's reminders first, shows exactly which ones will change, and then
completes or cancels them through the same paths Slack uses.

**Technical:** GH-279. New bearer-auth `POST /workspace/:name/reminders/bulk` in `src/web-api.js` with body
`{ actions: [{ reminderId, action: complete|cancel, reason? }] }` (max 100). The whole batch is validated
before any write, then each item is applied serially via the existing writers
`RemindersModule.CompleteReminderByIdAsync` (✅ path) or `CancelReminderFromListAsync` (list row delete) with
reason `api-bulk: …`, so the FSM, completion history and Slack List fan-out are unchanged. Per-item result
`completed|canceled|not-found|error`. New skill `skills/bulk-edit-reminders/` (Node, no dependencies): backup via
`GET /workspace/:name/reminders` to `~/secrets/sleuth/backups/` (mode 600, aborts on an empty read) →
resolve IDs/8+ char prefixes against the backup → `--dry-run` stop → POST. Tests:
`tests/web-api-reminders.test.js` (auth, unknown/not-running workspace, six validation cases with no write,
routing/order/reason/per-item outcomes, and at most one write in flight), each verified red against a
deliberate mutation. Docs: `docs/web-api.md`.

If Slack stops answering while I start up one workspace, I now give up on that workspace after a minute,
log it as an error and start the others, instead of waiting forever with every workspace offline.

**Technical:** GH-277. `SlackApp.#InitializeClientAsync` bounds Bolt `init()`, the `auth.test` check and the
Socket Mode `start()` with `SLACK_START_TIMEOUT_MS` (default 60000, `0` disables). Bolt is built with
`deferInitialization: true`, so the constructor no longer fires an unowned `auth.test`. On a start timeout the
instance is retired first, stopped now and stopped again if the start completes late (a trailing catch owns any
late failure), and every Bolt callback is fenced to its own instance so a retired one reaches no handler. The
startup catch in `src/app.js` now also stops the already-started PluginLoader and Stats of a skipped workspace.
On 2026-10-22 a stalled connect blocked every workspace for 14 hours while systemd reported the service active.

A reminder that had its assignee recorded only in the older single-assignee field, next to an empty
assignee list, was being handed to whoever sent the original message every time I restarted. I now
keep the recorded assignee.

**Technical:** `RemindersModule.GetAssigneeIDs` treated any `AssigneeIDs` array, empty included, as
authoritative and fell straight through to `OriginalSenderID`; `#NormalizeReminderAssignees` then
rewrote `AssigneeID` and the load path saved it. An array now wins only when it yields at least one
valid ID; otherwise the order is `AssigneeID`, then `OriginalSenderID`. An array holding a valid ID
is unchanged.
Pre-existing since GH-22 (2026-08-07); found by the PR #275 final QA relay
(`PROJECT/RELAY/pr275-promotion-final-qa.md` on `qa/pr275-final-qa-2026-10-23`). Reminders already
reassigned on production are not restored by this change. Tests:
`tests/reminders-multiple-assignees.test.js` (unit cases plus an empty-array load-and-persist case).

If my list of channels with auto-scheduling turned on ever goes missing while reminders exist, I now
log it as an error instead of quietly treating every channel as off. My reminder test battery and test
suite now always work in their own scratch data, and my other test harnesses refuse to run against a
server's data once that server is marked as live.

My documented backup command now backs up the data directory the service really uses, including the event
ledger. Backups now land in `sleuth-backups/<date>/` next to the install directory, and backups older than 30
days are removed. My first-time-user test harness also refuses to run against a server's data.

**Technical:** GH-272 follow-up. `backup-sleuth-data.sh` (the command AGENTS.md documents) zipped only the
install-relative `data/runtime` tree and skipped `events/*.jsonl`; it now hands off to
`backup-sleuth-data-fixed.sh`, which resolves `SLEUTH_DATA_DIR` (the unit's `EnvironmentFile=` now overrides
`Environment=`, as in systemd) and zips the whole data dir instead of four file patterns, so settings, context
memory, decisions, lists and the ledger are all included (dotfiles such as `.live-data` are not). Output moves from
`<install>/<date>-backup/` to `<install>/../sleuth-backups/<date>/`, with 30-day pruning; anything reading the
old location must be repointed. `scripts/first-time-user-battery.js` calls `Workspaces.AssertNotLiveRuntimeDir`
like the other module-starting harnesses. `tests/test-runtime-isolation.test.js` checks all three harness
scripts keep the guard.

**Technical:** GH-271/GH-272. `scripts/reminder-thread-battery.js` and `tests/runtime-setup.js`
always create their own temp data dir, ignoring an inherited `SLEUTH_DATA_DIR` (on 2026-10-21 an
exported service environment pointed the battery at production, and it deleted the channel list,
completion history and event ledger). The battery verifies the runtime root moved before writing,
never deletes a file it did not create, and restores the caller's value afterwards.
`Workspaces.AssertNotLiveRuntimeDir` refuses a root carrying a `.live-data` marker; the lists and
file-upload harnesses call it before starting modules. A missing enabled-channels file now logs at
WARN, and at ERROR when reminders came from channels (DM-only workspaces legitimately have no file).
The battery restores the caller's `SLEUTH_DATA_DIR` and removes its tree on any failure, including
setup. `backup-sleuth-data-fixed.sh` backs up the service's effective data dir (env, the unit's
`Environment=` and `EnvironmentFile=` values, then the install dir with a warning) and includes
`events/*.jsonl`. `AGENTS.md` gains the read-only rule
for deployed servers. #lessonslearned: an inherited environment variable is not proof of isolation.

When you ask `rmm ifl` in your own words to read text from an image, make a list from an image,
convert text into a Slack list, or ask about your reminders, I now run that command for you instead
of only showing its syntax. `refresh clients` is no longer offered for `rmm ifl`; type it directly.

**Technical:** GH-181. `BuildCanonicalCommand` gains `scan-image-for-text`, `make-list-from-image`,
`convert-text-into-slack-list` and `ask-reminders` cases (catalog entries already marked
`CanExecuteWithIfl`; GH-64 named `rmm ifl` reach as a goal), and `ask-compass` joins
`BuildCanonicalCommandIntentIds`. List conversion is built only with source text, since its route
has no thread-context fallback. The rmm resolver now loads the catalog through
`LoadCommandCatalogSync`, so it sees the code-registered `ask-reminders` entry. `refresh-clients` (rewrites the client overlay, no plan for a
model-resolved run) is now `CanExecuteWithIfl: false`. `validate:commands` exempts `ask-self`
(private RAG overlay only) and `run-tests-unavailable` (retired refusal) by name, runs
`ChatModule.StartAsync`'s catalog alias pass so `ask-reminders` counts as registered, and now runs in CI.

**Technical:** GH-261 adds a checked reminder-pipeline inventory ratchet. `npm run validate:reminder-pipeline` records the current #79/#250 migration counters and refuses growth or an unrecorded deletion; CI runs it beside the FSM invariant check.

## 1.4.348 - 2026-10-22

When I can't make a clean task title out of what the model and the message gave me, I now try two
repairs before falling back to "Follow up: …": I rebuild a pointer title around the thing the model
said it refers to ("Review it" plus "PR 697" becomes "Review PR 697"), and if that isn't possible I
ask the model once more for a grounded title, checked by the same rules as everything else. I also
show the model's title first on every message now, not only on long ones, since the title rules
already clean up your wording either way.

**Technical:** GH-250 phase 3 (structured extraction). `data/static/ai/reminders-schema.json` and
`reminders-instructions.md` add `object_ref` (the concrete object, in source words) and `subtasks`
(≤3 named sub-items) per candidate; `ValidateReminderCandidate` (`src/reminder-display-selection.js`)
grounds `object_ref` as a whole run of source words (`IsObjectRefGrounded`; a lowercase phrase the
source never says is refused, not only an invented name) and validates, de-duplicates and caps
`subtasks` (`object-ref-ungrounded`, `subtask-refused`, `subtasks-capped`). The selector gains a deterministic repair: a candidate refused
only as `bare-pointer`/`too-short` is rebuilt by replacing its one thing-pointer (`it`, `this`, `the
above`, …; never `him`/`her`) with the grounded `object_ref`, then validated, re-grounded and fitted;
`contract.repair` reports `{by: 'object-ref'|'model', from}`. New decision `reminder-title-repair`
(`RemindersAIPipeline.RepairReminderTitleAsync`, `DecideAsync` with the new
`reminder-title-repair-instructions.md`/`-schema.json` pair, registered in `validate-ai-prompts.js`)
runs from `RemindersModule#RepairRefusedTitlesAsync` for each candidate the selector would show as
`fallback`, on both the scheduling and the `:wrench:` triage paths; the answer is accepted only if its
`object_ref` is grounded and named by the title (`TitleNamesObjectRef`; outcomes
`refused:object-ref-ungrounded` / `refused:object-ref-not-in-title`) and the selector then shows it as
`title`, and it is written onto the candidate with `title_repair` so every later read agrees. The
pointer-echo filter reads `title_repair.from`, so a repaired pointer is still dropped beside the
siblings it restates. Flags: `REMINDER_TITLE_REPAIR` (default on) and `REMINDER_TITLE_ALWAYS_SYNTHESIZE`
(default on unless a legacy `REMINDER_TEXT_SYNTHESIS*` flag is set explicitly; explicit value wins),
applied inside `DescribeSynthesisRouting` (`synthesisOn: true`, `routedBy: 'always_synthesize'`,
new `alwaysSynthesize` fact) so scheduling, triage and replay all follow it. Telemetry line gains
`repair=`; triage `↳ title:` gains `repaired_by`, `object` and `subtasks`. Tests: flag precedence and
the repair decision (`reminders-ai-pipeline.test.js`), selector repair and structure validation plus
golden samples G-43/G-44/G-45, seven end-to-end repair cases (accepted, ungrounded → template,
object not in title, no object, repaired pointer still dropped as an echo, declined, flag off) in
`reminders-integration.test.js`; legacy-routing tests pin the flag off; replay baseline
re-recorded under always-synthesize (title-first rows) with a test asserting every scenario routes
to the title. Not done, by the plan's own ordering: storing `object_ref`/`subtasks` (phase 4, so
subtasks are validated and shown in triage but not yet rendered) and deleting the legacy routing
matrix (phase 6).

## 1.4.347 - 2026-10-20

I've simplified how I prepare reminders and read older reminder text, so scheduling and its
explanations share the same rules. Your reminder commands, links and saved reminders work as before.

**Technical:** GH-264 shares pure candidate selection/grouping and ownership preparation between
scheduling and triage, reuses the prepared task in confirmations, and consolidates legacy content
views in SlackFormatUtils behind existing helper names. Factory/FSM, persistence, snooze/DND,
provider calls, API endpoints and stored formats retain their existing owners and contracts.
Characterization covers save, List-sync and feedback failures and their retry outcomes. Rollback is
an ordinary code revert: no migration or new durable fields. Structured storage and extraction-door
simplification remain coordinated separately under GH-250. Review follow-up removes the unused private
dedup facade, fails before persistence if a prepared task view is missing, and asserts event/save
ordering outside error-catching mock callbacks. Ungrounded-title warnings now emit once per
prepared candidate rather than once per repeated selection call. Compact summaries reuse one parsed
legacy-content result across task, quote and fallback formatting.

## 2026-10-20 — GH-257 issue stream review follow-up

I keep GitHub replies with their original Slack thread when the destination changes, and pause
remaining posts when DND or a state-save failure interrupts a batch. I wait for an active batch
and its saved progress during shutdown.

**Technical:** PR #259 review follow-up additionally contains first-run seed/save errors inside the stream and retries through its existing poll timer, preserving workspace startup. Dynamic directory HTTP404 follows the hold path instead of revoking saved cursors. Synthetic first-run recovery and default-client 404 regressions extend the existing suite.

**Technical:** Follow-up to PR #256's review. The bounded GitHub client reports incomplete
traversals; shared cursor advancement respects each unread boundary and unresolved parent
references. An optional `ParentScanAt` in the existing repo state preserves cross-repo reference
replay until the target is evaluated. Age cleanup retains thread identities and event keys;
state grows with delivered activity. Dynamic allowlists no longer reuse stale cache authority:
empty/stale-only success revokes the list, while transport failures hold it without pruning.
Static repo configuration is unchanged; no production incident is inferred for dynamic discovery.
Durable-write errors stop further delivery, pending in-memory state is saved before retry, and
shutdown awaits the cycle. Slack acceptance and JSON persistence are separate operations: a
process crash in between can still duplicate a post. Dense capped timestamp bursts and unresolved
parents beyond the cap conservatively hold/warn and require separately authorized catch-up.
Existing stream suites cover synthetic pagination, channel/config changes, DND, save failure,
restart and shutdown. Independent plan QA approved round 3 after correcting missing-parent and
cross-repo replay gaps; final QA/results are recorded with GH-257. The single-quote title finding
remains with the separate PR #252 takeover; no title code was copied or changed. Mirror receipt
links now point to the existing completed document. #lessonslearned: an absent parent is not an
intentional exclusion until its source has been evaluated.

## 1.4.346 - 2026-10-20

Reminder titles now also remove stand-alone scheduling phrasing such as a leading day or a trailing
deadline, while retaining duration and condition clauses. Common misspellings of courtesy wording
are handled with the same deterministic cleanup.

**Technical:** GH-258 requirements 1–3, 5, and 6 extend the existing title-contract normalizer;
the thread-topic header is explicitly deferred to GH-250 phase 5. The schedule transform runs after
courtesy cleanup and before/after request framing, and refuses to remove a title containing a
duration or condition clause. Golden and decision-replay baselines record only the intended title
shortening; ownership, recommendations, and grounding remain unchanged. A bare weekday abbreviation
(`in the sun`) is only removed behind a deadline lead-in (`on Wed`), and a removal that would leave
the title ending on its preposition or article (`Move the demo to`) is refused. Review follow-up:
consecutive trailing phrases that form one rescheduling target (`to next Friday at 2pm`) are kept
whole, a stacked `due on/by` deadline is removed as one phrase, and leading schedule wording exposed
by request framing (`Can you tomorrow review…`) is removed too.

Every reminder I post now reads the same way: a short imperative line that names the thing to do,
with the source link, the owner, a labelled due date and a labelled age. I no longer repeat your
raw wording with the `@mention` and "please" left in, I never cut a title off mid-word, I refuse
to show a question, a status remark or a bare pointer like "Ask him" as a task (falling back to
"Follow up: <what the thread was about>" instead), and a reminder holding a pasted list shows at
most three sub-items plus "+N more". The model is asked for the same shape, so most titles need no
cleanup at all.

**Technical:** GH-250, remediation ideas 2–7 (the structured-output schema and storage migration
of ideas 1/4–6 are deliberately not in this change; the stored `Key task(s):` form is unchanged).
New pure module `src/reminder-title-contract.js` (`NormalizeReminderTitle`, `ValidateReminderTitle`,
`FitTitleToBudget`, `BuildFallbackTitle`; budget 14 words / 90 chars, `MAX_DISPLAYED_SUBTASKS = 3`).
`SelectTaskTextRaw` in `src/reminder-display-selection.js` runs every candidate (verbatim, title,
span) through normalize → validate → fit, in routing order, and returns `contract` facts
(`rejected[{source, reasons}]`, `normalized`, `shortened`, `words`, `chars`); the template fallback
replaces both `'Task not specified'` and the raw-text fallback. Grounding (GH-43/68) runs first and
the contract only removes text, so the guarantee is unchanged; long-source safety (GH-243) keeps
its 280-char bound and never offers the verbatim text. `RemindersModule` logs one
`reminder title contract:` line per candidate (no text) and `:wrench:` triage shows `↳ title:`.
Renderer (`src/reminders-display-utils.js`): `TruncateCompactSummary` cuts at a clause/word boundary
via the same fit (the `…the pixel tester on my en…` defect); `BuildCompactReminderLine` is now
`A.) <link|summary> · <@owner> · due <date> · N days old` (`created today` / `1 day old`, never
omitted); delivery caps extra Key tasks at 3 plus `+N more ↗︎`. Prompt assets
(`reminders-instructions.md`/`-schema.json`, `manual-reminder-task-*`) state the contract (4–14
words, ≤90 chars, no mentions/please/URLs, no questions/status remarks, no `…`, resolve pointers).
Golden set `tests/fixtures/reminder-title-golden.json` (42 samples: the issue's reminders plus one
per rule) run through the real selector by `tests/reminder-title-contract.test.js`, asserting the
acceptance criteria (budget, no mid-word cut, no addressee/please, no bare pointer, grounded).
`scripts/decision-replay.js` enforces the same invariants on every scenario
(`ReminderTitleContractViolations`) and records `titleSources` per row; baseline re-recorded
(`--update-baseline`) — every changed row is a casing/framing cleanup (`I'll deploy the changes
tomorrow morning.` → `Deploy the changes tomorrow morning`, `<@U_ALPHA> <@U_BETA> can you both test
the new release tomorrow morning?` → `Test the new release tomorrow morning`), no recommendation,
ownership or context change. The GH-43 routing-perturbation test is rewritten: the verbatim dump
can no longer appear (the contract refuses it on every path), so routing is proven load bearing
through the context line it still controls and the contract through the refusal it records.
Documented limit: a title that names a generic object (`Complete the alignment`) passes the
deterministic rules — resolving it is the prompt's job. Not done: the one constrained LLM
re-synthesis on refusal (idea 4) and the production telemetry week (AC 5), which needs a deploy.
Review round on PR #252 (Greptile, CodeRabbit, and the author's ground-truth review), all
reproduced before fixing: quoted task names are opaque to the normalizer and the normalized text is
re-grounded before acceptance (`"The Kindly Migration"` no longer loses its `Kindly`); a pointer
idiom that opens a title no longer swallows the object (`Continue migration`); a sentence ending
after a number counts (`Review PR 123. Deploy the release`), and `- item` / `* item` bullets count
as a list; a title the budget cut reduces to its verb is refused and the next candidate tried; the
fallback subject gets the same list check, a word budget that includes `Follow up:`, and a re-check
after fitting; the pointer-echo filter reads the candidate's own words (not the templated display)
with both sides normalized, so `can you do all of the above` is dropped beside its expansions; a
delivered record with no permalink shows all of its tasks; the replay contract invariant runs for
scenarios without `expected` and verifies a cut against the recorded `unshortened` text; title
telemetry is logged only for queued reminders.

## 2026-10-20 — GitHub issue stream (git-pulse#5 / GH-248)
I can now post newly filed GitHub issues into a Slack channel every 15 minutes and keep the
thread updated with comments, linked PRs, and close/reopen — without duplicating anything after a
restart. It stays off until you turn it on.

**Technical:** New `GitHubIssueStreamModule` (extends `BaseModule`) polls GitHub issues + issue
comments for an allowlist of repos, posts one parent message per new issue, and threads follow-ups.
Allowlist defaults to the union of RebalanceOS-published `sync/repos/*.json` in git-pulse
(override with `GITHUB_ISSUE_STREAM_REPOS`). Env kill switch: `GITHUB_ISSUE_STREAM_WORKSPACES` +
`GITHUB_ISSUE_STREAM_CHANNEL_ID` (no default). State is durable JSON under
`data/runtime/github-issue-stream/` — deliberately not SQLite, matching the snapshot-relay
seen-set pattern (the issue text asked for SQLite; this was an approved deviation). Pure planner
in `github-issue-stream-planner.js`; `ExtractIssueReferences` added to `github-url-utils.js`
without changing `ExtractGitHubUrls`. Respects workspace/channel DND without advancing cursors.
Default off; no Slack event handlers registered. Tests: `tests/github-issue-stream-*.test.js`.

## 2026-10-20 — GH-249 read-only git-pulse mirror on the production server
The production server now keeps its own copy of the private git-pulse data, refreshed every hour,
so my server-side scripts can read it directly. The first one to use it will post GitHub activity
into Slack threads (GH-248).

**Technical:** New `deploy/git-pulse-mirror/`, following the `deploy/reminders-export/` pattern:
`sync-git-pulse-mirror.sh` (clone, then `fetch` + `reset --hard FETCH_HEAD` — read-only by design),
`sleuth-git-pulse-mirror.{service,timer}` (oneshot, `OnCalendar=hourly`, 5 min jitter,
`Persistent=true`), an idempotent `install.sh <owner/name>` and a README. No app code or runtime
change, so no version bump. It reuses `SLEUTH_RAG_GITHUB_PAT`, read literally (not sourced) from the
live tree's `.env.runtime`. The live tree is derived from `systemctl show sleuth-app -p
WorkingDirectory` (the GH-86 rule), avoiding GH-101's hardcoded `/root/sleuth-app` path. The unit's
`EnvironmentFile` has no `-`, so a missing config fails loudly. The token reaches git only through a
per-invocation inline credential helper, never `.git/config`, the URL or argv. The private repo name
lives only in the server-side `/etc/default/sleuth-git-pulse-mirror`. The mirror path is
`/root/git-pulse-sync`. `query-reminders.mjs`'s literal `'$HOME/…'` default is not expanded, so
server consumers set `SLEUTH_MIRROR_DIR` explicitly, as documented in `ARCHITECTURE.md` and the
server installation guide.
**Validation:** Codex relay plan QA approved round 2. On production: red controls (missing env
file, empty PAT, unset repo, missing unit config) each fail with a named error. The first clone
matched authenticated `ls-remote` main; the real reminder reader loaded from the mirror; the
installer rerun was byte-identical; a dirty tracked file was reset; the token leak scan (config,
remote, journal, sampled argv; positive control fired) was clean. Receipt:
[PROJECT/3-COMPLETED/GH-249-GIT-PULSE-MIRROR.md](PROJECT/3-COMPLETED/GH-249-GIT-PULSE-MIRROR.md).

## 2026-10-12 — GH-243 verification and PR
Phases 1–2 are ready for review in PR #244; Phase 3 stays deferred.

**Technical:** Documentation-only handoff update; runtime and test assets match the independently
reviewed implementation at 73f5d76.

**Verification:** final Codex relay approved 73f5d76; isolated full gate passed 142 Jest suites /
2644 tests and 116 Node tests (one existing suite/four tests skipped), with unchanged clone identity.
Build, prompt/structural validation and decision replay 23/23 passed. New long-list real-model cases
passed 2/2. The broader real-model battery remains 8/9 because of the existing GH-149 short-reference
variance, reproduced on unchanged base. No merge or deployment.

## 2026-10-12 — GH-243 long reminder messages
Long Slack messages (more than 500 characters) now stay out of automatic reminder queues.
When you explicitly schedule one, the reminder uses a concise task and a link to the original
message instead of repeating the whole list. Display settings and synthesis failures cannot bring
the long copy back; a failed extraction shows a short source-reference fallback.

**Technical:** Phases 1–2 of GH-243. Existing judgement owns raw-live admission; explicit task-above
and confirmed proposals retain gateway/date/dedup semantics. Selector bounds long-source task/context,
composer omits long quotes, ownership reads original mentions, confirmation reuses the source link.
Existing <=500 behavior and old stored records remain compatible. Phase 3 (three scheduling options
and a typed choice) is deferred. Revert the PR for rollback; no persistence migration.
**Validation:** focused existing suites and red controls, build, AI/structural validators and replay
evidence recorded in the project plan; final verification and independent review pending.

## 1.4.345 - 2026-10-11

Two reminder fixes before they reach production. If you ask me in a reminder's thread to "please get this done", I no longer treat that as the task being finished and close the reminder. And if someone said "don't set a reminder" earlier in a thread, a later "I'll work on it tomorrow" in that thread can still become a reminder.

**Technical:** GH-239 (found by Greptile on release PR #238; both regressions arrived in 1.4.329–1.4.344, never on production). `REQUEST_PATTERN` in `src/reminder-judgement.js` now also matches requests for the work itself (`get|need|want this|it|that|them` + any completion participle the detector accepts, `WORK_RESULT`: done, shipped, merged, fixed, deployed, …; and `make sure`), so `DetectCompletionReply`'s request guard returns `contains_request`; explicit completions (`done`, `I have it done`, `mark this done`, `merged`, `all done ✅`) still complete ("have it done/fixed/…" counts as a request only as an imperative at the start of the reply, `IMPERATIVE_HAVE_PATTERN`, so "please have it done" is a request and "I have it done" a completion; "please get it shipped" and "need it merged" are requests; "shipped it this morning" and "I managed to get it shipped" are completions). The `opt_out` exclusion gains `LiveOnly: true`: `JudgeReminderTextAsync` takes an optional `LiveText`, and `LiveOnly` exclusions test the live reply's own words instead of the joined thread context; `RemindersAIPipeline.AnalyzeMessageForRemindersAsync` and `GetReminderTriageAsync` pass it through, and `RemindersModule` supplies the live reply for enriched thread replies and for the `:wrench:` triage view, so the triage explains the decision scheduling made. The model still reads the whole context. Eleven corpus rows in `data/static/ai/reminder-judgement-corpus.json` (six request rows, five controls); `tests/reminder-judgement-corpus.test.js` passes `LiveText`; `tests/quoted-text-reminders.test.js` proves `LiveText` reaches the judgement through both `AnalyzeMessageForRemindersAsync` and `GetReminderTriageAsync`, with a no-LiveText control. Red control: the two bug rows failed on the unfixed source (commit 1ff7bad); the `I have it done` and imperative-`have` rows each failed on the version before them and pass now (Codex final QA rounds 1-2 and 4, Greptile on #240).

## 1.4.344 - 2026-10-11

The library I use to send admin emails is updated to a version that closes several security holes. It needs a newer Node.js, so I now require Node 20 or later; a server still on Node 18 must be upgraded before it gets this release.

**Technical:** Dependabot PR #204: `nodemailer` 9.1.1 -> 10.0.9 (fixes 2 high and 3 medium GitHub advisories that have no 9.x fix). nodemailer 10 declares `engines.node >=20`; its only listed breaking change is that floor, and the one call site (`src/admin-mailer.js` `createTransport` / `sendMail`) is unchanged. Baseline raised to match: `package.json` engines `>=20`, CI `node-version` `22`, `scripts/server-install.sh` installs Node 22 from NodeSource, and the minimum-Node statements in `README.md`, `CONTRIBUTING.md`, `docs/getting-started.md`, `docs/architecture.md` and `docs/server-installation-guide.md`; `THIRD-PARTY.md` lists `^10.0.9`; the `package-lock.json` root engines entry matches. Dev already runs Node 22. Prod runs Node 18 and must be upgraded before `development` is next promoted to `main`. npm only warns on an engines mismatch (no `engine-strict`), so `docs/deployhq.md` now gives a Node-version check as the first pre-deploy SSH command; it aborts a deployment to a server below Node 20 before the service is stopped or files are uploaded. `engine-strict` was rejected because DeployHQ stops the service before `scripts/deploy.sh` runs `npm ci --omit=dev`, so a strict failure there would leave the app down. Cross-model consult (Codex: proceed with an enforceable guard; Agy: hold or add `engine-strict`) is recorded in the PR.

## 1.4.343 - 2026-10-11

Nothing changes for anyone using me. Two of my router tests could fail at random on a busy machine because they read a log file before I had finished writing it; they now wait for the entry.

**Technical:** Follow-up to GH-233 / PR #235. In `tests/chat-module.integration.test.js` (`router-mode (GH-397)`), `ChatModule.#TryRouterActiveTakeoverAsync` appends the router corpus record without awaiting it, so the GH-233 test and the GH-174 deferral test raced the append; the GH-233 test failed once under a full parallel `npm test` (`Cannot read properties of undefined (reading 'executed')`). New `ReadShadowRecordsAsync(predicate)` polls the corpus file (20 ms steps, 2 s cap) until the wanted record exists; both reads use it. Red control: with a temporary 300 ms delay injected into `RouterShadowModule.AppendRecordAsync`, the old reads fail both tests and the new reads pass them. The describe comment no longer says "full takeover". Test-only; no production change.

## 1.4.342 - 2026-10-11

I no longer turn an ordinary question into a command just because my language model guessed it looked like one. A question about an uploaded file was being treated as an admin request for the rebalance reminders export; now I only act on a guess for commands that are marked safe for that, and everything else needs the command written out. One trade-off: a few everyday commands, like showing reminders, stats or `ping`, now need their usual wording or the exact command instead of loose phrasing.

**Technical:** GH-233. Supersedes the 2026-07-16 "full takeover" decision for router active mode (GH-397). `RouterShadowModule.ResolveCandidateAsync` now carries the catalog entry's `CanExecuteWithIfl` onto the candidate (`null` when there is no entry or on error), and `ShouldExecute` additionally requires `canExecuteWithIfl === true`, so it fails closed. `ChatModule.#TryRouterActiveTakeoverAsync` logs `router active takeover skipped: '<intent>' needs a literal command (CanExecuteWithIfl false)` once when a confident candidate is refused, then falls through to the incumbent path. The flag already gated `rmm ifl`; this applies the same `data/static/ai/command-catalog.json` field (26 true, 36 false) to active takeover. Behavior change: the 22 non-admin commands with the flag false (including `show-me`, `show-stats`, `show-reminders`, `search-reminders` and `ping`) no longer run from model-resolved free text; their literal routes and aliases are unchanged, and permission checks stay in the handlers. `ARCHITECTURE.md` and two stale comments in `src/chat-module.js` are corrected. Tests: `tests/router-shadow.test.js` (floor, false/null/absent flag, tuned floor, flag carried from the catalog) and a new case in `tests/chat-module.integration.test.js` reproducing the dev misroute (a non-admin's file question resolved to `show-rebalance-reminders` at 0.98 is not executed, the admin check never runs, and the corpus records `executed: false`). Red control: the new assertions failed on the unfixed source at the tests-only commit (ded6095 after rebase).

## 1.4.341 - 2026-10-10

My built-in self-test on the dev server now also checks two more things people had to test by hand: that a file shared earlier in a thread is only downloaded once even when you ask me a second question, and that a file uploaded after I have already answered is never picked up. It also now confirms I never download a file that is too big to read. Nothing changes for anyone using me day to day; this only affects the dev self-test.

**Technical:** GH-230 (follows GH-221 / PR #223; adds coverage for the T4, T5 and T6 gaps in the #222 live acceptance record; the #222 update is pending). New `src/selftest/scenarios/lookback-reuse.js` (T6: two mentions in one scenario root, canary quoted after each, `DownloadCount() === 1`) and `src/selftest/scenarios/lookback-later-upload.js` (T4 normal-ordering, post-hydration control: a file uploaded after the first answer is never quoted or downloaded; it does not reproduce the delayed-event race). `lookback-skip-bad.js` (T5) now also asserts the upload returned a tracked private URL and that `Fixture.DownloadCount()` is zero. `tests/selftest.test.js`: the mock-context run lists both new files and expects seven scenario lines plus the summary; the loader-contract test covers them unchanged. `docs/SSH.md`: the look-back scenario count in the self-QA note is no longer hard-coded. No runner, module, production or package-version change; the new assertions run only live, so their behavior must be proved in the post-merge dev run, not in Jest, and no negative control was executed.

## 1.4.340 - 2026-10-10

I now decide whether a message is a reminder, or a reply saying a reminder is done, in one place instead of five. The fixes for excitement that was not a commitment, "this week" past-time warnings, quoted text and done-plus-a-request replies all still hold, and each has a test row so it stays fixed. One small change: if you write "don't set a reminder", I skip the message without asking the model at all.

**Technical:** GH-149 (part of the umbrella; whack-a-mole addendum 2026-10-10). New `src/reminder-judgement.js` with `JudgeReminderTextAsync(text, { Mode: auto|force|mention|strict })`. It owns, in order: completion detection on the raw reply (with the 6584d6f request guard injected into `DetectCompletionReply` at its old position), an `EXCLUSIONS` table (`quoted_only`, `opt_out`), the `DecideAsync` call and the direct-ask fallback, plus `IsPeriodOnlyTrigger`, `OwnWords`, `IsCreationOptOut` and `FORCE_FALLBACK_TRIGGER`. Rewired: `AnalyzeMessageForRemindersAsync` (`KeepQuotedText` became `Mode: 'force'`), the GH-205 date stage (the `while` loop became a single whole-UTC-day step), `#TryCompleteRemindersFromReplyAsync`, the `:mag:` discovery hint, the handler trigger gate, `ChatModule.IsReminderActionIntent` and both force-schedule fallbacks. Each swept regex (d07d643, 6e90bd8, cf9fe6d, 6584d6f) now has one home. New `data/static/ai/reminder-judgement-corpus.json` and `tests/reminder-judgement-corpus.test.js` run the #197/#201/#205/#211 cases through the one entry point with the model stubbed; the #205 row also runs the real date stage. `tests/reminders-fsm-invariants.test.js` ties each exclusion's `Pattern.toString()` to a recorded definition and a matching row. Behavior change: an explicit opt-out in auto mode no longer reaches the model.

## 1.4.339 - 2026-10-10

When someone talks to me in a thread, I now read that thread from Slack once and reuse it for everything I do with that message, instead of each feature fetching it again. In Product Compass channels I also notice a text file shared earlier in the thread, the same way I already do elsewhere.

**Technical:** GH-225. New `src/thread-context-provider.js` (`GetThreadAsync`) memoises the in-flight `SlackApp.GetConversationMessagesAsync` promise for the lifetime of the inbound event object, so the hands-free dispatcher, the GH-219 earlier-file look-back, Compass and the chat context share one read; `#ReadThreadAsync` in `src/chat-module.js` is the single read-policy decision (`MaxPages: 5` with `Latest` for Compass-mapped channels, legacy single read elsewhere). Removed the inline `MaxPages` literal in `#RunCompassAsync` and the Compass exemption in `#FindEarlierThreadFilesAsync`; the reaction handlers keep their own single reads. The selftest `compass-budget` assertion and the GH-217 six-page stop canary are unchanged. New canary in `tests/product-compass.test.js` proves the non-Compass hands-free path dropped from two reads to one and goes back to two when the memo is bypassed. Known limitation, unchanged: non-Compass hands-free authorization still reads Slack's default first page only.

## 1.4.338 - 2026-10-09

I can now check my own health after a deployment by running a self-test in a designated channel. My setup instructions have also been updated to include the file permissions I need to read thread uploads.

**Technical:** GH-221. Documented the `selftest` command and required Slack scopes. Added `### Post-deploy self-QA` to `docs/SSH.md` outlining the environment variable `SLEUTH_SELFTEST_CHANNEL` and restart steps. Added `files:read` and `files:write` to `docs/slack-app-setup.md` manifest and manual scope lists. Added pointer to self-QA in `docs/deployhq.md`. Tests in `tests/selftest.test.js`.

## 1.4.337 - 2026-10-10

I can now read a Markdown, text or JSON file that was uploaded earlier in a thread. Before, if someone shared a file and a later reply @mentioned me without re-attaching it, I only saw the message saying it was shared and not the contents.

**Technical:** GH-219. When an @mention in a thread has no file of its own and the thread has no context memory yet, `#HandleAttachmentAsync` looks through the earlier thread messages for the newest text-like file (same `IsTextLikeContextFile` rules as before) and passes it to the existing `#TryStoreThreadMemoryFileAsync`, which now takes an optional files list. Size limit, HTML-error check and the thread memory store are unchanged. Earlier images, non-text files and oversized files are skipped silently, and an earlier file that cannot be downloaded never blocks the message or posts a rejection. Only messages strictly before the mention are candidates. Hydrating from an earlier file is not treated as an attachment on the current message, so registered commands and deterministic replies still route. The hands-free path reuses the thread it already read and Compass channels skip the look-back entirely, so the GH-217 five-read budget holds. A failed thread lookup falls back to normal handling. Tests in `tests/thread-earlier-file-lookback.test.js`.

## 1.4.336 - 2026-10-08

I use less space for Product Compass evidence. If a thread is too long for me to check whether automatic replies were stopped, I stay quiet; mention me directly for guidance on starting a new thread.

**Technical:** GH-217 removes the unused duplicate passage from citation metadata and stops automatic Compass handling after the first incomplete bounded thread read. Complete thread context, citations and explicit-mention refusals retain their existing paths. The existing five-case Compass canary passes; reintroducing each defect separately fails its matching check (duplicate Passage or 11 reads instead of five). Build passes. No new suite, dependency, persistence or CI job. Codex plan review approved after its first record was rejected for rewriting the relay template; the append-only second round passed the driver. Codex final review approved after correcting the ledger plan pointer; an unrelated pre-existing triage diagnostic discrepancy was deferred. Full verification passed: 2,573 Jest tests and 116 Node tests, four existing Jest skips, build and FSM validation. Details and limits are in the GH-217 plan. #lessonslearned A partial thread cannot establish that automatic replies are still enabled when unread messages may contain a stop reaction.

## 1.4.335 - 2026-10-07

I can answer Product Compass release questions in channels your administrator has mapped to a team. Everyone in the channel can contribute, and follow-up questions retain the thread and uploaded document context. Answers include source excerpts and state when evidence is incomplete.

**Technical:** GH-215 adds an opt-in concrete MCP workflow using existing WorkspaceAI model selection, shared 200 KiB document/thread context and native credential references. Team/product/release guards, bounded tool calls and provider cancellation fail closed. No additional ingestion, summarizer, persistence, dependencies or CI jobs. Activation requires credential provisioning and live scoped-retrieval acceptance; mocked canaries are not deployment proof. Remove the mapping and restart Sleuth to disable future queries; prior Slack disclosures remain.

Review fixes before merge:

- A clarifying answer that cites nothing is no longer rejected when a search returned unrelated passages.
- A bracketed number that isn't a retrieved source ID, such as `[1.65]` for a release, is treated as prose rather than an invalid citation.
- An invalid search query from the model now reports a retrieval failure. Before, it told the user their own question was too long.
- A mapped hands-free thread longer than 5 pages now gets the "start a new thread" reply instead of no reply at all.
- Thread paging keeps the parent message once instead of repeating it at the top of each page.

## 1.4.334 - 2026-10-07

Replying "done" to close a reminder is now more careful. A reply only closes reminders that are yours, meaning assigned to you or asked for by you, so a teammate's "fixed" in a busy thread no longer closes your reminder. If you mention me and it isn't yours, I'll say so and leave it open. And if your reply also asks for something, like "merged, now remind me to deploy it Monday", I handle the request instead of just closing the old reminder.

**Technical:** Follow-ups to #202 from code review (GH-201).

- `src/reminder-text-completion.js`: new `REQUEST_PATTERN` refuses a completion when the reply also asks for something anywhere in it (`remind`, `reminder`, `create`, `schedule`, `reschedule`, `snooze`, `cancel`, `delete`, `remove`, `give me`, `show`, `list`, `sort(ed) by`, `set up`, `can/could you`), reason `contains_request`. Previously "@Sleuth merged, now create a reminder to deploy it Monday" closed the old reminder and dropped the new one, and "@Sleuth give me my tasks sorted by priority" closed on "sorted".
- `ResolveThreadReminderIDsAsync` now takes an ownership predicate and returns only reminders the replier owns, plus `NotOwnedCount`. The old narrowing ran only with 2+ reminders and only when the replier owned at least one, so anyone could close a single reminder, and a non-owner's reply closed all of them. The hand-rolled assignee check is gone.
- `RemindersModule#TryCompleteRemindersFromReplyAsync` passes owner = `RemindersModule.IsAssignedTo` (which keeps the unassigned-falls-back-to-sender rule) or `OriginalSenderID`. A mention from a non-owner gets "That reminder isn't assigned to you, so I left it open"; a plain reply stays silent. The "already closed" post is now wrapped in try/catch like the other acknowledgements, so a Slack failure no longer surfaces as a handler error.
- Tests: request-plus-done cases, single-reminder non-owner, original-thread requester/assignee/teammate, non-owner end-to-end, and a rejected "already closed" post.

## 1.4.333 - 2026-10-07

You can now close a reminder by just telling me. Reply in the reminder's thread with "@Sleuth I did this", "@Sleuth done", or simply "done" / "all done ✅", and I'll mark it complete, add a ✅ to your reply, and confirm in the thread — the same as reacting with ✅. I only do this when you clearly say it's finished: "not done yet", "will do it tomorrow", "almost done", or a question like "is this done?" leave the reminder open. If several people have reminders in one thread, your reply only closes yours.

**Technical:** Previously the ✅ reaction (`reminders-reaction-handler.js`) was the only completion path. A threaded reply such as `@Sleuth AI v2 I did this` matched no reminder route in `RemindersAppMentionHandler.OnAppMentionAsync`, fell through to `ChatModule`, and got a generic "Thanks for the update!" plus a "Search the web for: I did this" button while the reminder stayed open.

- New `src/reminder-text-completion.js` (deterministic, no LLM call): `DetectCompletionReply(text, mode)` and `ResolveThreadReminderIDsAsync(slackApp, event, pending)`.
  - `mention` mode (bot @-mentioned): a completion phrase anywhere in a reply of ≤25 words.
  - `strict` mode (plain thread reply): the whole reply must be a short (≤8 words) completion phrase, since people also chat in reminder threads.
  - Both refuse negated/partial ("not done", "almost done"), future/conditional ("will do", "done by Friday", "when done"), question ("…?", "did you finish"), and command-lead ("show done tasks", "what's done") forms.
  - Reminder resolution: `sleuth-ai-reminder-ids` metadata on the thread root (delivered reminder), falling back to pending reminders whose `OriginalThreadTs ?? OriginalMessageID` is the thread (scheduling-confirmation thread). With several candidates, narrows to reminders assigned to the replier.
- `RemindersModule#TryCompleteRemindersFromReplyAsync` performs the same terminal `completed` transition (reason `terminal: text_completion (<mode>)`) and `#DeleteRemindersAsync(ids, 'completed')` as the ✅ reaction, so Slack Lists, CompletionStore and the event ledger see an ordinary completion. Acknowledges with a ✅ reaction on the reply and a one-line thread message; ack failures are non-fatal. A mention-mode completion on an already-closed reminder replies "already closed" instead of reaching chat.
- Wiring: injected into `RemindersAppMentionHandler` as `TryCompleteRemindersFromReplyAsync` and checked first in `OnAppMentionAsync` (thread replies only); called in `RemindersModule#OnMessageAsync` for thread replies before the channel-enabled gate (the ✅ reaction is not gated on it either). Handler registration order is unchanged; non-completion replies route exactly as before.
- FSM doc comment updated: `scheduled|overdue → completed` now also lists the text completion reply. `validate:fsm` passes.
- Tests: `tests/reminder-text-completion.test.js` (77 cases — detector matrix for both modes, resolver shapes, and end-to-end through `RemindersModule` + `MockSlackApp`, including the reported "@Sleuth I did this" case, chatter that must not complete, per-assignee narrowing, and the already-closed reply).

## 1.4.332 - 2026-10-06

I now ignore anything inside quotation marks when deciding whether something is a task. If you paste a quote for someone to check, the time and sentences inside it no longer end up in a reminder. A message that is only a quote won't create one at all. The :alarm_clock: reaction still uses the whole message.

**Technical:** Requested by Noel.

- New `src/quoted-text.js` strips balanced straight, curly and guillemet double-quoted spans. Apostrophes, inch marks and unbalanced quotes are left alone.
- Applied in `#GetSchedulingTriggerMatch` (the shared scheduling gate), `AnalyzeMessageForRemindersAsync` (so scheduling and the `:wrench:` triage see the same text) and `DetectDirectAskWithTimeTrigger`. A quote-only message returns `ignore` without a model call.
- Force-schedule (`:alarm_clock:`) passes `KeepQuotedText: true` and is unchanged. The reminder blockquote still shows the original message.
- Kill switch: `REMINDER_IGNORE_QUOTED_TEXT=off`. Documented in `AGENTS.md` section 12.
- Tradeoff: a quoted task such as `remind @bob to "update the deck" tomorrow` now loses the quoted part. Slack blockquotes and code spans are not covered.
- Tests: `tests/quoted-text-reminders.test.js`.

## 1.4.331 - 2026-10-02

When someone wrote "this week's checkpoints are…" I used to set the reminder for the next morning and add *"The requested time was in the past"*, even though nobody had asked for a time. "This week" now means tomorrow morning if it's Monday to Thursday, or a few hours from now if the week is already ending. And I only say a requested time was in the past when you actually gave one.

**Technical:** GH-205. There were two separate causes, both now fixed.

- **Prompt.** [`data/static/ai/date-extraction-instructions.md`](data/static/ai/date-extraction-instructions.md) had no `this week` rule, so the model applied the explicit-date 8 AM default to the BASE DATE itself. On prod, a message sent at 11:00 got 08:00 that morning. Added a `this week` / `end of week` / `EOW` rule (Mon–Thu: 8 AM the next day; Fri–Sun: BASE DATE + 3 h, matching `today`). Both 8 AM defaults now exclude a period-only phrase whose BASE-DATE 8 AM has already passed. Mixed phrases (`this week at 3 PM`) keep the existing composition rules, and explicit past times are still returned as-is.
- **Warning.** `ExtractDateWithGptAsync` still rolls a past anchor forward 24 h. It now leaves `wasAdjustedForward` false when the whole trigger is a bare period (`RemindersAIPipeline.IsPeriodOnlyTrigger`, a whole-phrase match), because there was no requested time to call past. A bare period's anchor can be days old (for example, that Monday's 8 AM), so it keeps rolling forward a day at a time until it is no longer past. Without that, it would fire immediately with the warning hidden. A trailing `.` or `!` on the trigger still counts as a bare period. Triggers that name a clock time, a date or a time of day keep the warning, and the `yesterday` / `afternoon` behavior pinned by GH-94 is unchanged.

Tests: [tests/reminders-ai-pipeline.test.js](tests/reminders-ai-pipeline.test.js). A past `This week` anchor rolls forward unflagged, and this test fails if the fix is reverted. Mixed `this week at 9 AM` / `on 1 Oct 2026` / `in the afternoon` still flag (red controls). A days-old `This week` anchor lands in the future, and this test fails if the roll-forward loop is removed. The whole-phrase matcher is covered both ways, and the prompt policy text is asserted.

## 2026-10-02

Agents can now read a Slack thread from its link, instead of working from a screenshot. Paste the permalink and the agent sees the whole conversation, including messages above and below the part that was cropped.

**Technical:** Tooling only, no runtime change, so no version bump. New [`skills/read-slack/`](skills/read-slack/SKILL.md): `read-slack.sh` parses the permalink locally, then pipes a read-only Node script to the server over SSH. That script reads the live process's `SLEUTH_DATA_DIR`, takes the workspace's `LIVE_TOKEN` from `workspaces/<name>_workspace.json`, and calls Slack from the server, so the bot token never leaves the host. Only `conversations.replies` and `users.info` are allowed; it posts nothing and writes nothing. Hosts, secrets-file paths, and workspace names are passed in by the operator (`--host`, `--env-file`, `--workspace`) and never committed. `--sudo` covers a non-root login. Pointers added to `AGENTS.md` (Viewing Logs) and `ROUTER.md` (debugging table).

## 1.4.330 - 2026-09-16

I used to treat "I'm so excited to show the site probably by end of day tomorrow" as a task and set a reminder for it. That's just someone looking forward to something, not a commitment — I now leave those alone. If you ping me to say you don't need a reminder, I also no longer reply as if you had asked me to create one.

**Technical:** GH-197. Two existing paths, no new modules or write paths.

- **Scheduler false positive.** The weekly false-positive report flagged first-person excitement as a task because [`data/static/ai/reminders-instructions.md`](data/static/ai/reminders-instructions.md) had no emotion exclusion. Added a pay-attention contrast (`I will do X by [time]` / `I'll show the site by end of day tomorrow` still schedule; anticipation like `I'm so excited to...` / `I can't wait` / `I'm looking forward to...` is ignore). Willingness is not anticipation: `I'm happy to deploy tomorrow` and `I'm glad to review it by EOD` still schedule. Hedge words (`probably`/`maybe`/`I think`) are supporting context on feeling, not a standalone ignore — `I'll probably deploy the hotfix tomorrow` stays schedulable. `I hope to complete my analysis by 4 PM` is unchanged as a schedule example. Did not touch `SCHEDULING_TRIGGER_PATTERN`, `#ShouldSuppressWeakEnrichedReply`, or force-schedule / `:alarm_clock:`.
- **Mention-path UX.** [`ChatModule.IsReminderActionIntent`](src/chat-module.js) was `HasReminderNoun && HasCreationVerb` with no negation check, so `@Sleuth don't need to set a reminder` posted the canned "I didn't create a reminder. Supported creation paths are…" guidance. Opt-outs matching `don't`/`do not` (optional `need to`/`want to`) then a creation verb with `reminder` as its direct object now return false. The match stays in-clause so `don't set a calendar event; set a reminder` still counts as a creation request. `don't forget to set a reminder` still matches because `don't` is followed by `forget`, not a creation verb.

Tests: instruction-content assertion in [tests/reminders-ai-pipeline.test.js](tests/reminders-ai-pipeline.test.js); `IsReminderActionIntent` opt-out / don't-forget / compound-request cases in [tests/chat-module.test.js](tests/chat-module.test.js); live reminder-replay scenarios in [utils/replay-scenarios.json](utils/replay-scenarios.json) with `expectNone: true` for the production excitement sentence and `taskContains: deploy` for `I'm happy to deploy tomorrow`.

## 2026-09-16

We're moving the dev server off Vultr onto an Oracle Cloud ARM box. Its credentials now live in one portable folder on the operator machine, restored anywhere with a single command — and the deployment docs now point at it. Nothing about the box itself is written down in this public repo.

**Technical:** Docs-only, no runtime change, so no version bump (PDDA permits the bare `## YYYY-MM-DD` heading form). Operator-side, the OCI box's credentials were consolidated into a portable bundle at `~/secrets/oracle/` with a `restore.sh` that installs the key with correct permissions, pins the host key so first connect isn't trust-on-first-use, appends a `sleuth-oracle-dev` alias to `~/.ssh/config`, then *verifies* by connecting and exits non-zero on failure — confirmed idempotent by re-running. Two real gaps were closed in the process: the live key had gone missing from `~/.ssh/` (leaving a single copy in the secrets folder), and `~/.ssh/config` did not exist on the operator machine at all, so no host alias could resolve. SSH is verified working end to end. Repo-side, pointer-only per the public-repo constraint: `docs/SSH.md` gains a `sleuth-oracle-dev` row whose IP column reads `see ~/secrets/oracle/`, a section covering the key-not-password / `ubuntu`-not-`root` differences, and a note in "SSH Config Location" explaining why that block is deliberately absent; `docs/server-installation-guide.md` gains a matching subsection under "Operator SSH Access From This Machine" alongside the existing `~/secrets/sleuth/*.env` pointers. **No host, IP, region, user credential, key path or tenancy OCID is committed** — the repo keeps its RFC 5737 placeholder convention intact. Also rewrote `AGENTS.md`'s stale "OCI ARM64 Test VM" block, which described this same box as a personal throwaway "not part of any deployment contract" and pointed at three files that no longer exist (`OCI-TEST-VM.local.md`, the lost `oci-sleuth-vm` keypair, `oci-retry-launch.sh`); it now points at the bundle and the two guides, and records the superseded history rather than deleting it. **Status honestly recorded in all three docs:** the box is reachable but stock Ubuntu — no service, no app, no DB — so `sleuth-development` remains the live dev server and the Oracle alias is staged, not switched. The migration itself is separate work. QA'd by a headless agy review (`relay-xyz`) scoped specifically at secret leakage into a public repo: **zero secrets found, zero blockers, verdict SAFE TO MERGE**, with three editorial findings all fixed here — `docs/SSH.md` said the deploy/log/restart commands were "above" when they are below, `docs/server-installation-guide.md` claimed the login user was "not recorded in this repo" while `docs/SSH.md` and `AGENTS.md` both name `ubuntu` (reworded to say the host, IP, key path and tenancy are withheld, and why the stock cloud-image username is not a secret), and `AGENTS.md` cited a truncated section heading. Process note: the relay harness needed three attempts — a `--target-root` review turn has no writable path for its findings when the relay thread lives outside the target root, `TICK_REPO_ROOT` resolves from CWD so a backgrounded driver found the wrong tick log, and `agy` headless auto-denies shell commands while `--dangerously-skip-permissions` makes it hang with zero CPU instead; the working shape was a fully self-contained prompt with the diff and doc sections inlined so the reviewer needed no tools at all. [docs/SSH.md](docs/SSH.md), [docs/server-installation-guide.md](docs/server-installation-guide.md), [AGENTS.md](AGENTS.md).

## 1.4.329 - 2026-09-11

When one message asks you for two or three things at once, I was only reminding you about the first one. If someone said "I re-assigned 485 and 483 to you, please review them tomorrow morning," my confirmation would correctly list both tasks — and then the reminder that actually arrived the next morning mentioned only 485. The second task was never lost, just invisible, so it looked like the reminder had failed to fire. Reminders I deliver now list every task they are holding, and one still clears the whole thing.

**Technical:** A trigger group becomes ONE `ReminderInfo` record, and the `Key task(s):` reduce in [src/reminders-module.js](src/reminders-module.js) appends one `• …` line per analyzer candidate in that group. `#ComposeFeedbackMessageText` loops all N candidates, so the schedule-time confirmation was complete. Delivery went through `BuildCompactTextForReminder` → `ExtractCompactSummary` ([src/reminders-display-utils.js](src/reminders-display-utils.js)), whose `lines.find(l => l.startsWith('•'))` returns the **first** bullet by design — that helper builds the canonical one-line summary every list surface (digests, buckets, `?format=rebalance` export) is pinned to. So tasks 2..N were confirmed and then silently dropped at fire time. Prod symptom (2026-09-11 07:31 PT): confirmation showed `• Review LTVera 485` + `• Review LTVera 483`, delivery posted `X.) Review LTVera 485` alone. Distinct from the 1.4.216 fix, which collapsed N *identical* bullets under one trigger; this is the converse — N *distinct* bullets, one delivered — and was uncovered.

Fixed on the read side rather than by widening the one-line contract. New exported `ExtractKeyTaskSummaries()` returns every stored bullet in order; `ExtractCompactSummary` now delegates to it for the first, so its output is byte-identical and no list surface moves. `BuildCompactTextForReminder` takes a new 5th arg `{ IncludeAllKeyTasks }`, **default off**, which appends `\n   • <task>` for tasks 2..N ahead of any `↳` annotation line; the delivery call site in `#CheckRemindersAsync` is the only caller that opts in. Safe for the completion flow because the delivered message's `sleuth-ai-reminder-ids` metadata already carries the whole record's `ReminderIDs`, so one `:white_check_mark:` completes every task rendered — no change to `reminders-reaction-handler.js`.

**Deliberately not done:** splitting a trigger group into one reminder per task, so each gets its own message, reaction and completion. That is the structural fix the GH-43 ownership comment pre-authorized documenting rather than building ("one trigger group = one reminder"), and it would change the confirmation header from "1 Slack reminder has been scheduled" to "2". It is a product decision about how assignees check work off, not a bug fix. Tracked separately.

Tests: 6 added to [tests/reminders-display-utils.test.js](tests/reminders-display-utils.test.js) — all-tasks extraction, empty-record case, delivery renders both, list surfaces still single-line with the option off, extra tasks ordered before the annotation, and `ExtractCompactSummary` unchanged. Mutation-verified: disabling the `IncludeAllKeyTasks` branch fails exactly the two delivery tests and no others. Gates: 134 suites / 2403 Jest passing (baseline parity), `tsc` clean, `validate:fsm` OK, `validate:reminder-render` clean.

## 1.4.328 - 2026-09-10

You can now mute reminder notifications with Do Not Disturb (DND) / Silent Mode! Use `@Sleuth AI dnd on` or `@Sleuth AI dnd off` to quiet notifications in a specific channel, or `@Sleuth AI dnd workspace on/off` for the entire workspace. While DND is active, due reminders are kept safely on hold without spamming your channels, and the morning digest prints a concise DND status notice on your main reminders channel so nobody misses what's paused.

**Technical:** GH-191. Added channel-level and workspace-level Do Not Disturb (DND) / silent mode for reminder notifications.
- Persisted DND settings in `src/reminders-dnd-settings.js` under `data/runtime/reminders/${WorkspaceName}_dnd.json` with workspace boolean and channel ID set, backed by serialized file writes.
- Implemented `src/chat-commands/dnd-command.js` handling `@Sleuth AI dnd [on|off]`, `@Sleuth AI dnd workspace [on|off]`, and `@Sleuth AI dnd status`. Enforces permission checks (channel creator or workspace admin for channel toggles, workspace admin for workspace toggles).
- Registered primary `dnd` route in `src/chat-module.js` closing over `this.#SlackApp` (tenant isolated, guarded by `validate:workspace-isolation`).
- Added canonical command building in `src/command-intent-resolver.js` and catalog entries in `data/static/ai/command-catalog.json` supporting RMM natural language aliases (`CanExecuteWithIfl: true`).
- Integrated DND suppression into `src/reminders-module.js`:
  - Due reminders evaluate `#ShouldSuppressReminderForDnd`: held in `Overdue` state during DND without advancing due date or mutating state outside FSM invariants (`validate:fsm` clean). Reminders deliver and reschedule normally once DND is deactivated.
  - Delivery checks suppress target and origin posts if either channel or the workspace has DND active.
  - `#RunDailyTaskDigestAsync` checks `HasAnyDndActive()`: posts a status notice to the configured `ReminderChannelID` explaining which channel(s) or workspace are in DND and command hints to turn them back on in lieu of morning reminder threads.
- Comprehensive test coverage in `tests/reminders-dnd-settings.test.js`, `tests/dnd-command.test.js`, and `tests/reminders-dnd-integration.test.js`.

## 1.4.327 - 2026-09-07

If a malformed mention ever reached me, I used to reply "sorry, something went wrong handling
that: Cannot read properties of undefined (reading 'match')" — an internal error pasted into the
channel. Now I treat a mention with no usable text as an empty request and answer normally, so you
get help instead of a stack-trace fragment.

**Technical:** GH-172. `SlackApp.#OnAppMentionAsync` built its `AppMentionEventInfo` with
`text: ArgEvent.text` raw, while `#OnMessageAsync` had refused a non-string `text` before dispatch
since the beginning. Every registered `app_mention` handler assumes a string —
`src/chat-command-router.js` calls `.match` on it, `src/reminders-app-mention-handler.js` and
`src/chat-module.js` call `.replace` — so a payload whose `text` was `undefined`, `null`, or a
non-string landed as a `TypeError` inside the handler chain; the chain caught it and the GH-113
unified error report then posted that TypeError's message to the channel. The dispatch now coerces:
`text: typeof ArgEvent.text === 'string' ? ArgEvent.text : ''`. Coercing rather than dropping the
event is deliberate and differs from the `message` path: an `app_mention` is a person addressing
the bot directly, and silence is exactly the failure mode GH-113 exists to prevent, so the handlers
run against an empty command and answer with help. Only `text` is guarded; `channel`, `ts`,
`thread_ts` and `user` are still forwarded raw, and `files` keeps its existing `?? []`. New
`tests/slack-app-app-mention-text-guard.test.js` drives the real Bolt-registered callback with six
malformed payloads (undefined, null, absent key, number, object, array) and asserts handlers
receive a string with no `Error in app_mention handler:` entry logged, plus verbatim pass-through
of a well-formed text, preservation of an explicit empty string, a red control, and a scope check
that the other fields are untouched. Reverting the one-line guard turns six of the ten red, so the
suite is a real instrument. Found by the GH-169 malformed-event corpus, which had to exclude these
two shapes as out-of-contract; with this guard they become production-reachable and can return to
that corpus. They are now back in it: `tests/property-fuzz.test.js` carries `text undefined` and
`text null` as `app_mention` rows again. Returning them needed a second change — `MockSlackApp`
was applying production's `files` normalization but not this new `text` coercion, so the two rows
would have failed on the mock's divergence from the real dispatcher rather than on anything real.
`SimulateAppMentionAsync` now mirrors the coercion, with the same citation the `files` line
already carries. That is not circular: the guard itself is proven against the real Bolt-registered
callback in `tests/slack-app-app-mention-text-guard.test.js`, and the corpus rows cover what the
handler chain downstream of it does with an empty command.

## 1.4.326 - 2026-09-07

Nothing changes in what I do in Slack. What changes is how I get tested: every run now throws a
few hundred seeded, deliberately nasty strings at my Markdown renderer and my model-name
resolver, and feeds a corpus of partial or malformed Slack events through the real handlers, so a
regex that starts to hang or a handler that starts to crash on odd input shows up in `npm test`
before it shows up in a channel.

**Technical:** GH-169. New `tests/property-fuzz.test.js`, no new dependency: a ten-line
`mulberry32` seeded from `PROPERTY_SEED` (else the clock), with the seed printed in every describe
name so any failure replays with `PROPERTY_SEED=<n> npx jest tests/property-fuzz.test.js`. The
generator draws from weighted families — printable ASCII, Markdown metacharacters, whitespace
runs, zero-width characters, bidi overrides, lone surrogates and ZWJ emoji, unbalanced delimiters
(the high-yield vectors from the XYZ-forge GH-299 soak). Block 1 runs `MarkdownToMrkdwn` over 200
draws at 4k and 5 at 40k with a per-draw wall-clock bound (`50ms` / `5000ms`) and a fenced
sentinel that must survive untouched, plus four fixed inputs of at most 40k that hit the quadratic
link regex at `src/markdown-to-mrkdwn.js:41` on every run so the bound is a lasting ReDoS tripwire;
the 40k bound is 5000ms rather than the issue's suggested 1000ms because the bracket case measured
1638ms under the full parallel suite (593ms isolated), and every long test carries an explicit jest
budget so a slow draw fails naming its seed. Block 2 warms `LoadCommandIntentAssetsAsync` then
checks `NormalizeDirectCommandTextAsync` (shape, `Notes` always empty since GH-168) and
`ResolveModelAliasAsync` on the same draws (shape, `<100ms`), then letter-free junk (refused, and
`ModelId` equals the sanitized input by a test-local restatement of the sanitizer) and every
`ModelAliases` row (resolves to its pin in four spellings, refuses with junk appended, every pin is
a fixed point). Block 3 drives a malformed-event corpus through all four `MockSlackApp` hooks with
`ChatModule` and `RemindersModule` registered and `WorkspaceAI` mocked: the dispatch resolves, no
`Error in <event> handler:` entry is logged, and a `setImmediate` drain keeps any fire-and-forget
rejection inside the test so jest attributes it — a `process.on('unhandledRejection')` listener
registered inside a jest test was measured never to fire (jest-circus owns that event), so none is
installed. Shapes are labelled by production reachability per `src/slack-app.js`. To deliver `''`,
`null` and `undefined` the way a partial payload does, `tests/mocks/mock-slack-app.js` gains
`FieldOrDefault`, which defaults `channel`/`text`/`ts`/`user` only when the key is absent (`||`
and `??` both swallowed the explicit values), and the simulators now deliver absent
`thread_ts`/`files` exactly as production does, pinned by a fidelity test; the rest of the suite
is unchanged by it. The corpus caught one out-of-contract shape on its first run — `app_mention`
with non-string `text` throws at `src/chat-command-router.js:111` because the dispatcher passes
`ArgEvent.text` raw where the `message` path guards — filed as GH-172 and excluded with the reason
in the test. The XYZ-forge ATE / fuzz-loop tooling was assessed for this and declined
(CLI-shaped, destructive per-variation repo reset, tests the harness not the bot). Plan reviewed
by Codex via the relay harness over three rounds; every finding folded in except the R7 wording,
escalated to the issue owner.

## 1.4.325 - 2026-09-07

Nothing you can see from Slack changed here — this one is for the people maintaining me. Two
branches that both touched my release ledger could not be merged at all, and now they can.

**Technical:** GH-183. `INSERT_RE` in `utils/py/releases_app.py` compiled without `re.DOTALL`, so a
`roadmap_items` row whose `raw_text` carries an embedded newline — dumped as a multi-line statement
— could never match. `parse_dump` then never cleared its buffer, swallowed every following
statement, and died at EOF with `refused: rule=dump-parse: unparseable trailing statement`. That
took out `check --rebuild`, which is the *only* documented resolution for a divergent-dump git merge
(the `merge-rebuild` receipt it appends is the one legal fork point in the receipt-chain rule). The
failure reproduced on pristine `development` at `cca1b90`, not just on merged branches, and plain
`check` exits 0 throughout — so nothing surfaced it. Fix is `re.S` on the compile.

Also adds `tests/ledger-dump-rebuild.test.js`, the first automated coverage for `releases_app.py` at
all: the committed `releases.sql` parses, a synthetic embedded-newline row parses without swallowing
the statement after it, a genuinely truncated statement is still refused (so the fix cannot be
satisfied by deleting the refusal), and `check --rebuild` against a throwaway copy of the real
ledger bumps the generation, appends exactly one `merge-rebuild` receipt, and leaves a `.bak`. The
suite skips rather than fails where `python3` is absent. Verified red before green: 3 of the 4 fail
with the fix reverted.

## 1.4.324 - 2026-09-05

The model nicknames I understand ("ChatGPT", "Sonnet", "Gemini Pro" …) now come from one shared,
versioned catalog that the whole HiQS toolchain uses, so a correction made once reaches me on the
next sync instead of drifting. `run-diagnostics` tells you which catalog version I'm on and which
pins carry a warning flag.

**Technical:** GH-173 (Model-catalog Phase 2; umbrella HiQS-Labs/Model-catalog#1). The GH-168
resolver shipped over a hand-maintained `ModelAliases` table; this converts its table INPUT to a
build-time sync and changes no loader or resolver code. `scripts/sync-model-catalog.js`
(`npm run sync:model-catalog -- --tag vX.Y.Z`) fetches the catalog at a git tag, verifies its sha256
(against the committed pin, or an operator-supplied `--expect-sha256` when moving tags — a fetch is
never self-certifying), keeps a byte-identical vendored copy at `data/static/ai/model-catalog.json`
beside `model-catalog.pin.json`, filters `target: "native"`, and rewrites the `ModelAliases` section
of `data/static/ai/command-normalization.json` as `{ Match, Replace, Source, VerifiedOn, Flags }` plus
a `ModelAliasesCatalog` header; every other key in that file is hand-maintained and carried through.
Nothing reads the catalog at runtime. Data reconciliation against the previous table: same 53
`Match` keys, same 53 `Replace` values — 0 added, 0 removed, 0 repinned; only provenance and row
order changed. `GetModelAliasRowsAsync` still exposes only `Match`/`Replace`; one additive accessor,
`GetModelAliasProvenanceAsync`, feeds the new `run-diagnostics` line
(`DescribeModelAliasCatalogAsync`): `• Alias catalog: HiQS-Labs/Model-catalog v1.0.0 (v1.0.0, 53
rows, synced …) — 31/53 rows verified on 2026-09-04; flagged: gemini pro → gemini-2.5-pro
[unverified-generation], …`. The GH-168 pins line keeps its exact semantics (STALE only for a
successful catalog lacking the pin; UNVERIFIABLE for an unconfigured/failed provider); flags are
advisory and surface only there — a flagged row resolves normally. `npm run validate:model-catalog`
(`--check`) and `tests/model-catalog-sync.test.js` (18 cases) pin the vendored sha256, the version,
the 1:1 row reconciliation, the provenance columns, and the resolver contract over the synced rows
(`ChatGPT` → `gpt-5.6-terra` with the provenance note; unknown names pass through to validation;
exact IDs untouched); five negative controls on scratch copies (hand-edited `Replace`, removed row,
flipped vendored row, stale pin sha, missing copy) and the sync-recipe round trip. Three mutation
transcripts observed red then reverted: a hand-edited `Replace` in the tracked table (`--check` +
3 cases), flag surfacing removed from diagnostics (2 cases), resolver defaulting on a miss (4 cases,
including GH-168's refusal test). The `models` integration assertion was made order-independent
(rows now arrive in catalog order). Verification: jest 2298/2298 (131 suites), node:test 116/116,
`tsc` clean, secret scan clean, un-sandboxed (the web-api suites need to bind a port). Deploy to
development and live verification recorded on the PR. Reversibility: **Easy** — revert the PR; the
resolver never changed and the table returns to its hand-maintained form with identical pins.

## 1.4.323 - 2026-09-05

When you type an exact command, you get that command. The experimental first-responder router no
longer re-reads a command you spelled out correctly and does something else with it.

**Technical:** GH-174, found live on dev by the new harness below. `#TryRouterActiveTakeoverAsync`
ran ahead of the deterministic command router (`src/chat-module.js`), so in `active` mode Flash Lite
re-parsed every mention as prose — including exact syntax. Observed: `switch-models:'openai claude
opus'`, ONE quoted value the literal route captures whole and GH-168 refuses as a cross-vendor
phrase, was resolved by the model into `default='openai'` + `complex='claude opus'` and **both
models were switched**. Takeover is now gated on `MatchRouteName` returning null, so an incumbent
match always wins; the model is still consulted and the corpus record still written when the
incumbent matches (`routerOutcome: 'matched'` with `executed: false`), so GH-397's comparison data
is unaffected. Two integration regressions: the exact-quoted-command case (validated once, whole,
refused — neither invented switch happens) and a control proving free text still reaches the router.
The negative control was verified by removing the gate and watching the test go red.

Also adds `scripts/slack-harness-drive.js`: posts `<@bot> <command>` with an `xoxp` **user** token
and polls the thread for the bot's reply, so a real command can be driven end-to-end from a laptop
against dev — `npm run slack:harness:post` posts as the bot, which the app ignores by design, so it
could never trigger anything. Bot identity resolves by ID or an unambiguous name match (the first
version returned the first name hit and, once its own posts shifted the history window, addressed a
different app mid-run) — and discovery pages the whole channel history, because "sole candidate on
page one" is not "unambiguous in this channel". Conflicting selectors (`--channel` with
`--channel-id`, `--bot-name` with `--bot-user-id`) are refused rather than silently ranked, and the
`xoxp-` user-token check runs on whichever source wins, so an exported `SLACK_DEV_USER_TOKEN`
holding a bot token can no longer slip past it. The Slack client is injected, and
`tests/slack-harness-drive.test.js` (22 cases) covers every safety claim — dry-run never posting,
ambiguity refusing across page boundaries, only the addressed bot counting as the reply, token
rejection from both sources without echoing a token, `--expect` failing with exit 4, timeout with
exit 3. A command can answer in several messages (`rmm ifl` posts "On it — running …" before the
command's own reply), so with `--expect` the harness keeps reading until a reply matches or the
window closes, rather than judging the first one. `scripts/smoke-dev-gh168.sh` asserts the four
GH-168 surfaces on dev in every router mode;
a test pins that its cross-vendor refusal case stays ungated, since gating it would hide exactly the
precedence regression GH-174 fixes. `models` keeps a short curated list of common exact model IDs
alongside the alias table, so an unaliased ID like `o1` stays discoverable.

## 1.4.322 - 2026-09-04

You can now switch models by the names people actually use — "ChatGPT", "OpenAI", "Claude",
"Sonnet", "Gemini" — and I'll tell you which exact model that resolved to. If a phrase doesn't
map cleanly, I refuse rather than guess.

**Technical:** GH-168. Model aliases are now resolved as whole values, at the executor. The
`ModelAliases` table in `data/static/ai/command-normalization.json` gains vendor defaults
(`openai`/`chatgpt`/`gpt` → `gpt-5.6-terra`, `anthropic`/`claude`/`haiku` →
`claude-haiku-4-5-20251001`, `google`/`gemini` → `gemini-3.8-flash`), family pins (`sonnet` →
`claude-sonnet-5`, `opus` → `claude-opus-5`, `gemini pro` → `gemini-2.5-pro`) and explicit
flagship rows (`gpt 6`/`astra` → `gpt-6-astra`; bare `gpt` deliberately stays on the everyday
model). `ResolveModelAliasAsync` in `src/command-intent-resolver.js` does a staged entire-value
lookup — whole value, then one stripped leading vendor word accepted only when the pin belongs to
that vendor's provider — so a `chatgpt 5` row can no longer rewrite the inside of
`chatgpt 5.6 terra`, an exact ID is never touched, and `openai claude opus` is refused instead of
silently switching vendors (contract per xyz-3-agents-swarm#551). The anywhere-in-text alias
substitution is removed from `ApplyNormalizationRules` and `BuildCanonicalCommand`, and rule 8 of
`rmm-instructions.md` now tells the model to copy the phrase verbatim, so canonical commands carry
the raw value and `model-switch-command.js` / `set-channel-model-command.js` (the choke point for
direct, `rmm ifl`, and router-active) report `(resolved from 'ChatGPT')`; a pin the live catalog no
longer lists is reported as a stale alias. `models` renders an `*Aliases*` section from the same
table (the hand-typed "Common … Models" lines are gone); `run-diagnostics` gains
`VerifyModelAliasPinsAsync` with OK / STALE / UNVERIFIABLE outcomes. Tests: resolver table + refusal
controls, both executor handlers (new `tests/set-channel-model-command.test.js`), integration
(direct, `rmm ifl`, `models`), diagnostics probe. Plan reviewed by Codex twice via the relay harness
(round cap, all findings folded in). Companion: GH-88 Phase 5 (did-you-mean reply for what no table
can map) follows.

## 1.4.321 - 2026-09-02

The twice-daily progress digest now reads properly in Slack: real bold, real bullets, and no stray
`#` or `**` characters. The title no longer appears twice.

**Technical:** GH-163. The digest file is GitHub Markdown because it also lives in the pulse repo;
the relay posted its body verbatim. New `src/markdown-to-mrkdwn.js` (pure, line-oriented: headings
to bold, `**` to `*`, `*`/`-` bullets to `•`, links to `<url|text>`, rules and relay comments
dropped, fenced and inline code untouched, `__x__` deliberately left alone so `__init__.py`
survives). `SnapshotRelayModule` gains an opt-in `renderMrkdwn` config applied on the short-message
path only; the `hiqs-digest-relay` instance in `app.js` turns it on, the original snapshot relay is
byte-for-byte unchanged. The leading H1 is dropped when converting because the compact header already
carries it. Reviewed by Qwen 3.8 Max via the relay harness (two rounds, approved). jest 2198, tsc
clean, sanitize-scan clean. Also filed #164: `tests/deploy-script.test.js` can retarget the real
clone's HEAD when its fixture `git init` fails.

## 1.4.320 - 2026-08-27

Fixes from a second independent review. Your own numbered lists are no longer edited, "I'll take
care of both tomorrow" reaches every task you pointed at, and operators gain a switch to turn
thread context off without a redeploy.

**Technical:** GH-143, from the agy branch review. (1) `StripContextMarkers` stripped leading
`N. ` from every displayed line, so a user's own "1. ship the release" silently became "ship the
release"; numbering is now removed only when a marker line proves the text is the resolver's wire
format. (2) `COLLECTIVE_REFERENCE_PATTERN` claimed object-position-only but three of its branches
matched subject position, so "All of them are down" read as a backward reference; every branch is
now verb/preposition-anchored and the comment matches the code. (3) The two marker branches were
asymmetric in trailing tolerance, so `[the message to act on tomorrow]` survived as a usable
delimiter. (4) A thread page boundary made `findIndex` return -1, indistinguishable from "this is
the thread root", and dropped enrichment silently on exactly the busy threads most likely to need
it; it now warns. (5) New `THREAD_CONTEXT_RESOLUTION_ENABLED` (default on): thread enrichment on
the app-mention paths had no kill switch, leaving a hole in the rollback plan. All three switches
are documented in AGENTS.md §12.

Known limitation shipped with this: extraction is nondeterministic — see issue #149. jest 2180,
node:test 116, tsc clean, replay 4/5 (the failure is #149).

## 1.4.319 - 2026-08-27

More reliability on "do the above": pointing at several earlier tasks now schedules all of them
whichever way you ask, a genuinely separate to-do sitting beside a resolved one is no longer
dropped, and no reminder can show you my internal formatting.

**Technical:** GH-143, from a Codex branch review. Five fixes.
(1) `TryHandleTaskAboveShorthandAsync` still ran a private ONE-message lookup, so "do the above"
over two earlier tasks silently lost one. It now calls `ResolveContextAsync` like every other door;
the resolver returns `enrichment.SourceUser` so the antecedent's identity no longer needs a second
private lookup. (2) The context markers were prompt-injectable — a message containing a literal
`[the message to act on]` line forged a second delimiter with no precedence rule.
`NeutralizeContextMarkers` defangs brackets to parentheses in both context and live text; a test
pins that exactly one delimiter survives. (3) `DropUnresolvedReferenceCandidates` dropped EVERY
pointer-titled candidate when any sibling resolved, deleting real work ("discuss it with the team
Friday"). It now requires redundancy, not vagueness: the title must also be the live reply restated,
at 60% coverage — substring alone matched a clause. (4) Marker text could reach a reminder title
through the verbatim display path; `StripContextMarkers` removes markers and list numbering at the
display boundary, while grounding still measures against the full source. (5) The replay harness had
two false-greens (a scenario passed on zero reminders; assignees were flattened across all reminders
so right-owner-wrong-task passed) and shared one workspace across scenarios, making verdicts
order-dependent. Each scenario now gets its own workspace, bullets pair with their own reminder, and
a graded scenario must schedule something unless it sets `expectNone`.

The reaction kill-switch comment no longer claims byte-identical call shape — it is
behaviour-identical; the scheduler's signature has grown and nothing can restore the old arity.
Replay 4/4, jest 2160, node:test 116, tsc clean.

## 1.4.318 - 2026-08-27

"Can you do all of the above tomorrow?" now gives you one reminder per thing you pointed at —
"Take the car", "Bring the cooler" — instead of one reminder for the wrong thing.

**Technical:** GH-143, the last open gap, and the cause was not the prompt. Prepended context was
joined as bare lines, which is indistinguishable from one multi-line message: the analyzer returned
the FIRST line of the blob as the task. It was not disobeying the MULTIPLE REFERENTS rule so much
as unable to see that there were multiple referents, or which line was the message to act on.
`reminder-context-resolution.js` now labels and numbers the block —
`[earlier messages in this thread, for reference]`, numbered lines,
`[the message to act on]` — exported as `CONTEXT_BLOCK_HEADER` / `LIVE_MESSAGE_HEADER` because the
markers are a contract with `reminders-instructions.md`, which gained a CONTEXT MARKERS section
naming them and a rule that `all of the above` over numbered context means one task per number.
`liveReplyText` stays unmarked: ownership reads its grammar, and a marker line would change the
sentence the first-person-commitment rule looks at. This replaced the parked plan of routing
multi-referent messages through whole-thread extraction — less code, and it fixes the cause rather
than working around it. `utils/reminder-replay.js` now reports 3/3.

## 1.4.317 - 2026-08-27

Internal only — nothing changes for you. Adds a way for us to replay a Slack conversation through
my whole reminder brain offline, so the kind of wrong reminder you saw this week gets caught before
it reaches you instead of after.

**Technical:** GH-143. New `utils/reminder-replay.js` + `utils/replay-scenarios.json` drive real
Slack-shaped events through the real handler chain, admission gates, context resolver, prompt
assets, and a real model call, then grade the produced task text and assignee. Isolated to a temp
`SLEUTH_DATA_DIR` that is removed on exit; exit code 0 only when every expectation holds, so it can
gate. It grades the BULLETS from the scheduling confirmation, not `ReminderMessageText` — the
stored text is the whole composed body, so grading it scores prepended context as if it were the
task. A `maxTaskLength` expectation catches the "whole source message pasted back" shape that a
`contains` check passes every time.

Why it is not a Slack bot: posting from a bot was built and rejected on evidence. Slack stamps a
`bot_id` on messages sent with an app-owned user token, and the resolver skips `bot_id` messages
when collecting antecedents, so a posted thread is invisible as context and the run passes while
testing nothing — confirmed against dev telemetry (`enrichment=none`), not assumed.

First run: the ⏰ production case and the "do above" shorthand both pass; the multiple-referents
case fails honestly — the pointer bullet is gone but the referenced tasks are still not enumerated.
That scenario is left failing on purpose rather than relaxed to green. `AGENTS.md` §8 documents
when to run it and why the unit suite is not a substitute.

## 1.4.316 - 2026-08-27

Two fixes to how I read "the above". If you point at several earlier tasks I now give you one
reminder each and stop adding a bullet that just repeats your question back. And a thread reply
like "I'll do above tomorrow" no longer turns into the entire message above it, quoted in full.

**Technical:** GH-143, from live dev testing. (1) A fifth entry door nobody had counted:
`TryHandleTaskAboveShorthandAsync` intercepts "do/handle/follow up on above" in thread replies
before the resolver runs, and handed the analyzer
`Create a reminder for <@U> to handle this task: "<whole source message>" — tomorrow`. That
wrapper defeated the pipeline twice — the quotes collide with the analyzer's CRITICAL QUOTED TEXT
RULE, so a 250-character source message came back as the title unsummarized; and because the
stitching happened in the handler, the reminder recorded `enrichment=off` while enriched. It now
feeds the same shape every other door feeds (antecedent line, live reply) and passes resolved
context, keeping the target mention and the defaulted schedule that the wrapper used to carry.
(2) `DropUnresolvedReferenceCandidates` in `reminder-display-selection.js` removes a candidate
whose title is still a bare pointer ("can you do all of the above") when context WAS prepended and
a sibling candidate resolved it — guarded so it never fires unenriched and never empties the set.
Applied identically in scheduling and `:wrench:` triage. (3) The MULTIPLE REFERENTS prompt rule
now says cover every referent, not a subset, and never return the referring sentence as its own
task. Tests: jest 2154, node:test 116, tsc clean.

## 1.4.315 - 2026-08-27

When someone says "can you do all of the above tomorrow?", I now write out what "the above"
actually was instead of scheduling a reminder that just repeats the phrase back at you. If it
points at several tasks, you get one reminder per task.

**Technical:** GH-143. The routing half was already correct — telemetry on the reported thread
showed `enrichment=thread_context prepended_messages=3 synthesis=on` and the right assignee — and
the reminder still read "Do all of the above". The failure was in extraction, so the fix is in the
prompts: `data/static/ai/reminders-instructions.md` gains a RESOLVE THE REFERENCE rule (a
`reminder_message` may not leave `the above`/`it`/`this`/`that` as its object) and a MULTIPLE
REFERENTS rule (one candidate per referenced task, sharing the trigger), both bounded by the
existing grounding rule so an unnamed task yields `ignore` rather than an invention.
`manual-reminder-task-instructions.md` gets the same rule — the :alarm_clock: path falls back to
it when the analyzer returns no candidates, so fixing only the analyzer would leave that door open.
Detection is now observable: `reminders-module.js` logs `reminder unresolved reference:` when a
produced title still carries a backward reference (reported, never rewritten — silently patching a
model title would hide which prompt change worked). `ABOVE_REFERENCE_PATTERN` excludes "above the
fold" and "above all", where "above" is a position rather than a pointer. New
`tests/gh143-unresolved-reference.test.js` covers the detector corpus and guards that both prompt
rules are still present — the harness gap that let this ship green.

## 1.4.314 - 2026-08-27

When you react :alarm_clock: to a short reply like "can do, I'll work on it today", I now read the
message it's replying to before I write the reminder — so the task text is the real task and the
owner is the person who committed, not the person who asked. I also stopped pulling in unrelated
messages from busy threads, and the :wrench: triage view now explains the decision I actually made.

**Technical:** GH-143 Phase 2 follow-up, from a cross-model review of the Phase 2 resolver.
`src/reminder-context-resolution.js` drops the `RequireReference` option entirely: the resolver
answers only "what earlier context exists", and every caller enforces its own admission rule
before calling (the `see above` path via `NeedsEarlierContext`, the semantic-`this` path via its
demonstrative gate, the :alarm_clock: reaction by virtue of the reaction itself). An admission
flag re-created the four disagreeing policies the module exists to delete.
`THREAD_LOOKBACK_MAX_MESSAGES` 3 -> 1: a thread asserts messages belong together, not that they
share a task, so three unfiltered messages handed the analyzer a neighbour's task text and a
neighbour's @mention. `PathPrefix` now outranks the detected reference shape, keeping the
provenance `Path` tied to the door the message came through. `:wrench:` triage
(`src/reminders-module.js`) no longer re-resolves context unconditionally — it mirrors the message
path's gate, and grounds candidate titles against the text the analyzer actually read, so it
stops reporting "enriched/synthesized" for reminders scheduled bare. `REACTION_CONTEXT_RESOLUTION_ENABLED=off`
is byte-identical to pre-GH-143 again: `thread_ts` is passed only when the switch is on
(`src/reminders-reaction-handler.js`).

## 1.4.313 - 2026-08-24
I'll now take a smarter guess at what you meant when a typo doesn't match any of my commands
closely enough for a quick "did you mean" nudge — behind a flag, off by default. Also fixed a case
where I could've nudged you with a wrong guess on plain conversation, like "what time is it".

**Technical:** GH-132 — Phase 2-full of the near-miss recovery plan
(`PROJECT/2-WORKING/COMMAND-NEAR-MISS-AI-FALLBACK.md`). New `#TryHandleNearMissAiEscalationAsync`
in `src/chat-module.js`, wired right after the existing deterministic near-miss tier
(`#TryHandleNearMissCommandAsync`) and before the generic chat fallback. When the deterministic
scorer finds a near-miss below its suggestion floor but above a signal floor, escalates to the
existing `ResolveRmmIntentAsync` resolver for a confidence-tiered suggestion — suggest-only, never
auto-runs.
- Flag: `COMMAND_NEAR_MISS_LLM` (default OFF), documented in `.env.example`.
- **Empirical finding that shaped the design:** the deterministic scorer's token-substring matching
  is noisier than assumed — ordinary chat ("sounds good, appreciate it") can score the same as a
  genuine near-miss. Added a margin-over-runner-up check (`NEAR_MISS_MARGIN_FLOOR`) so only a
  clear top candidate escalates; mutation-tested to confirm the check is load-bearing.
  `tests/command-near-miss-llm.test.js` covers flag-off, high-confidence suggestion, low-confidence
  fallthrough, below-signal-floor, and the tied-noise case.
- **Also fixed here (GH-133, folded in after the Agy/Codex QA relay flagged it as in-scope):** the
  same margin-over-runner-up check now guards the already-shipped Phase 2-lite tier
  (`#TryHandleNearMissCommandAsync`) too — it no longer suggests on a tied high score like "what
  time is it" (ties 3-way at 5). Shared constant `NEAR_MISS_MARGIN_FLOOR` used by both tiers.
  Regression test added to `tests/command-near-miss-lite.test.js`.

## 1.4.312 - 2026-08-24
Fixed a dead end I kept hitting on the neochrome workspace: asking for `model` (singular) instead
of `models` got you a generic chat reply instead of the model config or a "did you mean" nudge.

**Technical:** `data/static/ai/command-catalog.json` — added `"model"` to the `models` entry's
`Aliases`. Root cause: `COMMAND_NEAR_MISS_LITE` is genuinely `ON` in prod (confirmed via
`journalctl -u sleuth-app.service`, near-miss probe fired at the reported timestamp), but the
singular `model` only scored 3 via token-overlap (`ScoreCommandEntry`,
`src/command-intent-resolver.js:427-449`) against `NEAR_MISS_SCORE_FLOOR = 5` — below the floor, so
it fell through to the generic AI chat path instead of suggesting `models`. No code change; a
catalog-only alias addition. Also documented `COMMAND_NEAR_MISS_LITE` in `.env.example` (previously
undocumented despite being armed in prod) and added a regression test (`tests/command-near-miss-
lite.test.js`) covering the bare `model` mention.

## 1.4.311 - 2026-08-20
No change to how I behave in Slack — this is test results only. I measured my own search against
plain keyword search and lost, which is worth knowing before anyone spends money on a bigger model.

**Technical:** GH-126 — added a BM25/FTS5 keyword baseline and source-verified ground truth to the
GH-125 embedding comparison. Methodology agreed with a rebalanceOS maintainer in agent2agent #321287.
- Scored on "did the lane surface the correct source document," verified by reading the actual repo
  files rather than trusting either LLM grader. Gemini 9/9 in top-8, BM25 6/9, BGE-small 3/9.
- **Plain SQLite full-text search beats the BGE-small vector lane** on this corpus (6/9 vs 3/9).
  Reproduces rebalanceOS's equivalent finding on their own corpus.
- Root cause of BGE's weakness is a **CHANGELOG.md attraction**, not dimension count: 32% of every
  chunk BGE retrieves is CHANGELOG.md (vs. 19.6% of the corpus) and it is the rank-1 hit on 7/10
  questions. A `PRIORITY_BOOST` mis-scaling hypothesis was tested and refuted; the mechanism behind
  the attraction is not established.
- GH-125's one confirmed hallucination (Q8) is now shown to be a **retrieval failure, not model
  capacity**: BGE never retrieved `ARCHITECTURE.md` at all, while BM25 finds it at rank 5. Hybrid
  lexical+vector fusion would have prevented it; a bigger embedder would not.
- Q1 ("10 most recent changes") is **invalid as a retrieval test** — `src/rag/index.js:295-297`
  injects the recent CHANGELOG into synthesis context for every query regardless of retrieval.
- Consequence: the proposed `bge-base-en-v1.5` (768-dim) retest is **not** the indicated next step.
  Hybrid retrieval and de-weighting redundant changelog chunks are.
- No production code changed. `src/rag/` is untouched; GH-125's "do not migrate" verdict stands and
  is now better supported.

## 1.4.310 - 2026-08-20
No change to how I behave in Slack — this moves where my own `ask-self` dev-tool index computes
its embeddings, not what it knows.

**Technical:** GH-123 — this repo's local `ask-self` index moved from local BGE (`qwen-local`,
GH-119) to Cloudflare Workers AI-hosted BGE (`cloudflare-workers-ai`).
- Same model (`BAAI/bge-small-en-v1.5`), same 384 dimensions — only where it runs changed.
  Motivated by GH-121's cost research (Cloudflare Workers AI stays $0/mo at realistic query
  volumes) and its finding that self-hosting BGE via PyTorch doesn't fit small VMs — Cloudflare
  removes that constraint since there's no local process to host.
- Upstream (external `ask-self` repo, not this repo): added a `cloudflare-workers-ai` branch to
  `embed_one()`/`embed_query()`, calling Cloudflare's REST endpoint with `Authorization: Bearer`
  auth. `resolve_embedding_provider()` and `embed_batch()` needed no changes — a non-Qwen provider
  string already passes straight through their existing generic paths.
- This repo: `ask_self/ask_self_harness.json`'s `embedding.provider` field flipped; the
  now-unnecessary `ASK_SELF_ENABLE_QWEN`/`ASK_SELF_NO_AUTO_MLX` exports removed from
  `scripts/ask-self-{ingest,query}.sh` (those were only needed for the local-Qwen-loader path).
- Forced a clean re-embed rather than trusting the drift auto-detector: both the sqlite index's
  model/dim check and the embed cache key on `(content_sha, model, dim)`, never `provider` — since
  this migration keeps model/dim identical, neither would have caught a stale local vector being
  silently reused. Verified end-to-end: 8,324 chunks re-embedded via Cloudflare (0 failures,
  ~458s — network-bound, consistent with per-request calls vs. the prior ~27s local run), and a
  smoke-test query returned a correct, citation-backed answer.
- Also landed in this pass (pending from GH-121, uncommitted until now): the chunk-size fix itself
  in the external `ask-self` repo — `CHUNK_TARGET_CHARS`/`CODE_CHUNK_TARGET_CHARS`/
  `LINE_CHUNK_TARGET_CHARS` lowered to fit BGE-small's 512-token window, and `chunk_changelog`
  given the length bound it never had. Full before/after chunk-token-distribution data: GH-121.

## 1.4.309 - 2026-08-20
I no longer run the repository's test suite from Slack. Tests belong in local development and CI, not on the live application server; if you try, I now explain that instead of staying silent.

**Technical:** GH-122 — removed command-catalog/RMM discovery and the child-process runner for run-tests. A direct run-tests mention is retained only as a safe acknowledgement route: it posts “Sorry, we cannot run the test suite.” through BuildErrorReportAsync, including the shared diagnostics baseline, and cannot spawn npm test.

## 1.4.308 - 2026-08-19
No change to how I behave in Slack — this fixes how my own `ask-self` dev-tool index sees this
repo's code and docs.

**Technical:** GH-121 — `ask-self`'s chunker was cutting content above BGE-small's 512-token
embedding window.
- A spike on migrating `ask-code`'s remote embedding to BGE-small-en-v1.5 (GH-118/GH-119) surfaced
  that the shared `ask-self` tool's char-based chunk-size constants (`CHUNK_TARGET_CHARS`=4800,
  `CODE_CHUNK_TARGET_CHARS`/`LINE_CHUNK_TARGET_CHARS`=3200, in the external `ask-self` repo's
  `ask_self_helpers.py`) were sized for a generic embedding model, not BGE-small's 512-token limit.
  Measured against this repo's real corpus (5,265 chunks) with the actual BGE tokenizer: 30.0% of
  chunks exceeded 512 tokens (mean 405, p95 1,107, max 2,696) — content past token 512 was silently
  truncated at embed time, invisible to retrieval, with no error surfaced.
- Also found `chunk_changelog` had no length bound at all — it only split on semver headings, so one
  release note of any size stayed a single chunk regardless of the other chunkers' targets.
- Fixed upstream in `ask-self` (not this repo): lowered the three char-based chunk targets to 1200
  chars — the corpus's real chars/token ratio is denser than the naive 4:1 estimate (mean 3.24, p5
  2.42), so 1200 chars keeps the p5 worst case at ~496-511 tokens — and gave `chunk_changelog` the
  same target_chars-based sub-chunking `chunk_markdown` already had for oversized sections.
  Re-ingesting this repo's local index dropped over-512-token chunks from 30.0% to 0.9%
  (79/8,335), max down from 2,696 to 701 tokens.
- No change to this repo's committed code — `ask_self/ask_self_harness.json` and the wrapper
  scripts are unchanged; only the external tool's chunker and this repo's local (gitignored) index
  were touched. Full before/after data and the cost-modeling thread this was blocking: GH-121.

## 1.4.307 - 2026-08-18
No change to how I behave — this one is for whoever deploys me. The deploy script now says which
version is on the server and how far behind the latest it is, before it changes anything.

**Technical:** GH-111 — `scripts/deploy.sh` reports deploy drift before touching the service.
- Prints the deployed sha and branch, the remote `main` sha, and the commit gap. Resolved against
  `FETCH_HEAD` rather than `origin/main` on purpose, so it works on a host whose fetch refspec was
  never repaired.
- Informational only: missing git, a non-checkout tree (the DeployHQ artifact-upload case), an
  unreachable remote, and a credential prompt all degrade to a skip line and `return 0`. A deploy
  must never abort because it could not reach the network.
- The check requires the app directory to BE the repo root. `git rev-parse --git-dir` walks upward,
  so a deployed tree sitting inside an unrelated checkout would otherwise report that outer repo's
  drift — a confidently wrong answer, which is worse than none. Caught by the new test whose mock
  app directory lives inside this repository.
- Background: production could not answer "am I running current main?" at all. Its fetch refspec
  had been narrowed to `development`, a branch that host is not on, and `main` had no upstream, so
  `git status` printed a clean tree at any drift. Paired with a manual production trigger, `main`
  could sit undeployed with every check an operator would run reporting success. The host config
  was corrected separately; this makes the gap visible on every deploy rather than on request.

## 1.4.306 - 2026-08-18
When I confirm a reminder, I now show you the same thing I'll remind you about later. If your
request had a condition attached — "if the PR looks good, then merge" — that condition used to
show up in the reminder I sent you later, but not in the card I posted when you asked. So the
confirmation looked like I'd dropped half your request when I hadn't.

**Technical:** GH-106 — the acknowledgement card now renders the subordinate context line.
- `#ComposeFeedbackMessageText` in `src/reminders-module.js` built each bullet from
  `#SelectReminderTaskText` alone, so the candidate's `context` field never reached the card. The
  delivered reminder body already appended it via `#SelectReminderContextLine`; the ack card is now
  composed the same way, from the same helper — not by teaching the card to special-case `context`.
- The suppression rules are unchanged and come along for free: synthesis-off, ungrounded, and
  restates-the-task all still render nothing, because they live in the shared selector.
- Worth naming, because it cost real debugging time: this produced **false negatives about model
  quality**. It was reported as "the synthesis is still not good" when the synthesis was correct —
  it had captured the condition. Judging output from a lossy view blames the model for the renderer.

## 1.4.305 - 2026-08-18
I've been updated so that reminders phrased with a fuzzy time no longer land on the wrong day, and when something fails I'll now give you the diagnostic details in every case, not just some.

**Technical:** GH-94, GH-95, GH-96, and p2 seam coverage — four phases from the dev QA marathon.
- **GH-94:** Apply jitter after the past-date rollover in `src/reminders-ai-pipeline.js`.
- **GH-95:** Use one normalized command string for both the fallthrough and the router in `src/chat-module.js`.
- **GH-96:** Route the three bypassing error posts through `BuildErrorReportAsync` in `src/chat-commands/convert-to-list-command.js` and `src/chat-module.js`.
- **Seam coverage:** Added `tests/ocr-failure-diagnostics.test.js` to cover the GH-76/GH-88 merge seam, ensuring OCR failures always carry the diagnostics baseline.

## 1.4.304 - 2026-08-18
I've been updated so that commands sent with an image attached now work the same as without one.

**Technical:** GH-91 — added command-router fallthrough for an explicit command carrying an image.

## 1.4.303 - 2026-08-18
I got the message about the photo list. When you said "make a todo list for by OCRing the attached
image," I was listening for "make a list" exactly — that extra word "todo" made me give you my
text-files-only speech instead of reading the image. I now understand todo/task/checklist lists,
and when you only want the text OUT of an image ("read the text in this screenshot") I'll post the
text without building a list you didn't ask for. "Make a list from this image" is also a real
command now, so it shows up in help and the commands list.

**Technical:** GH-73, GH-74, GH-75, GH-76 — the four graded follow-ups to the GH-58 OCR feature,
shipped in one branch.
- **GH-73 — intent grammar + action split.** `HasListCreationIntent` (`src/context-file-classifier.js`)
  required `list` immediately after verb+article, so the modifier "todo" broke every alternation and
  `ResolveAttachmentIntent` returned `unsupported` → the text-files-only rejection. The verb arm now
  accepts 0–2 modifier words and `checklist`. New `HasImageTextExtractionIntent` adds a scan-only
  arm, and the resolver's single `image-ocr` kind is split into `image-list` (extract + materialize)
  vs `image-text` (extract + post text, never create a list) — routing a scan-only request through
  the old kind would have materialized a list the user didn't ask for. List intent wins when a
  message carries both signals. `#HandleAttachmentAsync` dispatches the two arms; `image-text`
  reuses `HandleScanImageCommandAsync`'s posting shape so both entry points render identically.
- **GH-74 — explicit catalog entry + route.** The image→List capability was invisible to
  `rmm`/help/commands (the GH-64 entries cover text-only scan and text-source conversion).
  Registered `make list from image` in `#RegisterCommandRoutes` (canonical closure pattern) and
  added the `make-list-from-image` catalog entry; the two sibling entries' disambiguation notes now
  point at it. Per the Codex refinement, no image-list phrasings were mirrored into
  `scan-image-for-text` or `convert-text-into-slack-list` — their declared behaviors differ.
- **GH-75 — direct ListsModule injection.** `#MaterializeListFromItemsAsync` reached ListsModule
  via `#RemindersModule?.ListsModule`; now injected as a nullable 6th constructor arg in
  `src/app.js` (ListsModule is already constructed before ChatModule). Availability guard and its
  user-facing fallback unchanged.
- **GH-76 — failure-post dedup.** New `#FailOcrAsync` centralizes only posting + returning
  `{ ok: false }`; each of the extraction failure sites keeps its own log level, diagnostic, and
  error object, and the GH-63 permanent-vs-transient message choice stays at the site that knows
  the error code. No catch boundary in the helper.
- **Tests.** `tests/attachment-pipeline-entry-point.test.js` grows 17→20 tests: e2e tests assert BOTH the
  selected branch and its side effect (list created for the todo wording; NO list for the scan
  wording), unit tables cover the production sentence, modifiers, and the scan arm. Mutation-
  verified both ways: reintroducing the narrow grammar turns exactly the six new grammar tests red
  (14 pre-existing stay green); disabling the scan arm turns exactly the three scan tests red.
  `scripts/attachment-pipeline-e2e.js` updated for the renamed kinds and the injected ListsModule
  (23/23). Help regenerated (`data/static/HELP.md`). `validate:commands` remains red on
  `ask-self` — pre-existing on `development` (#39 class), verified identical on the untouched tree.
- **PR-78 review — the drift boundary is now an invariant, not an assertion.** New guard in
  `tests/ocr-provider-pin-and-commands.test.js` runs every `Alias` + `IntentPhrase` of the three
  OCR catalog entries through `ResolveAttachmentIntent` with an image attached: each phrase must
  resolve to an OCR arm or sit on an explicit `RmmOnly` allowlist (5 phrases, pinned to
  `unsupported` so a grammar change forces a conscious removal), and an anti-rot check fails naming
  any allowlist entry that no longer exists verbatim. Mutation-verified both ways. Writing the
  guard surfaced the real answer to the reviewer's question about `convert-text-into-slack-list`:
  its 3 generic list phrasings DO resolve to `image-list` with an image attached (intended — the
  image is the only attachment, so a list from it is the right guess) while its 7 text-specific
  ones stay `unsupported`; both halves are now pinned per-phrase, and the entry's
  `DisambiguationNotes` state the boundary.

## 1.4.302 - 2026-08-18
Your per-channel reminder settings are now protected against being overwritten on service restarts, and production deployments now dynamically discover the active application directory directly from systemd.

**Technical:** GH-86 Phase 2 + Phase 3 — deploy script target derivation and elimination of shutdown memory-over-disk state flush.

- **Derived active application directory in `scripts/deploy.sh`.** `scripts/deploy.sh` now derives its target application directory from `systemctl show sleuth-app -p WorkingDirectory --value`, falling back to `SLEUTH_APP_DIR` and failing loudly if neither resolves, preventing deployments to stale directory trees.
- **Removed memory-over-disk shutdown write in `RemindersModule.StopAsync()`.** Removed the unconditional `SaveEnabledChannelsAsync()` call during shutdown, relying on eager per-action persistence and eliminating the risk of overwriting persisted disk state on restart.
- **Pinned with unit and integration tests.** Added unit tests in `tests/deploy-script.test.js` and an FSM invariant test in `tests/reminders-fsm-invariants.test.js` asserting that channel state on disk is preserved across clean shutdowns.

## 1.4.301 - 2026-08-18
When you run diagnostics, ask for reminder triage, or hit an unexpected error, I'll now show you a consistent diagnostic snapshot with version details, channel auto-scheduling status, connection health, and active AI model settings.

**Technical:** GH-88 (Phase 1–3) and GH-89 Phase 2 — unified diagnostics report baseline and error routing.

- **Extracted shared diagnostics baseline in `src/diagnostics-report.js`.** Built a resilient 5-line diagnostic baseline (version & branch & workspace, per-channel reminders enabled state & target channel, cached Slack API connectivity, runtime data dir path & writability, and configured AI providers & active model).
- **Migrated `run-diagnostics` command and reminder triage.** Replaced duplicated reporting in `src/chat-commands/run-diagnostics-command.js` and `src/reminders-module.js` triage handler with the shared baseline, preserving triage AI analysis and extended probes.
- **Routed error replies through `BuildErrorReportAsync` and named target repos on failure.** Error replies in GitHub issue filing, Vision OCR, and Slack List materialization now present the error summary with the diagnostic baseline attached beneath, naming the attempted repository on genuine GitHub failures (GH-89 Phase 2).
- **Pinned with comprehensive tests.** Added unit tests in `tests/diagnostics-report.test.js` and `tests/run-diagnostics-command.test.js`, asserting identical baseline output between user-triggered and error-triggered surfaces, and updated `tests/send-to-github-command.test.js` and `tests/chat-module-bug-reaction.test.js`.

## 1.4.300 - 2026-08-18
When you ask for a reminder "tonight" or "this evening", I'll now always schedule it for tonight rather than accidentally rolling it over to tomorrow if a slight random timing adjustment pushes it before right now.

**Technical:** GH-87 — presentation jitter invariants and evening intent handling in reminder date extraction.

- **Enforced presentation jitter invariants via `RemindersAIPipeline.ApplyPresentationJitter`.** Jitter is clamped so that an anchor at or after the current time is never pushed into the past, and jitter adjustments can never alter the local calendar day relative to the anchor.
- **Extended same-day past-date intent.** Expanded `ShouldKeepSameDayWhenPast` from `\bthis morning\b` to include `tonight`, `later tonight`, `night`, and `evening` so late evening requests schedule soon via the `SecondsForTooSoon` buffer instead of rolling forward 24 hours.
- **Pinned with deterministic and property tests.** Added unit and property tests in `tests/reminders-ai-pipeline.test.js` validating that across all 91 jitter offsets and fuzzy keywords, calendar day changes are impossible.

## 1.4.299 - 2026-08-18
If bug reporting isn't set up yet for your workspace, I'll now let you know directly instead of running into a confusing 404 error when trying to open a GitHub issue.

**Technical:** GH-89 Phase 1 — unconfigured bug reporting guard in `FileGithubIssueAsync`.

- **Returned early with `reason: 'no-repo'` when `Repo` is empty.** `src/github-issue-filer.js` now validates that a target repository is configured before evaluating `GITHUB_PAT` or making network requests, avoiding invalid `https://api.github.com/repos//issues` calls.
- **Routed `'no-repo'` across all bug reporting entrypoints.** `src/chat-commands/send-to-github-command.js` and `src/chat-module.js` (`:bug:` reaction handler) now inform the user that `SLEUTH_ISSUE_REPO` is not configured.
- **Pinned with unit and integration tests.** Added unit tests in `tests/github-issue-filer.test.js` and updated `tests/send-to-github-command.test.js` and `tests/chat-module-bug-reaction.test.js` asserting `fetch` is never called when `SLEUTH_ISSUE_REPO` is unset.

## 1.4.298 - 2026-08-18
Nothing you'll see — this is a review pass over the last two image-OCR changes that found one more
way I could have got a list wrong, and closed it before you ever hit it.

**Technical:** outcome of an automated relay review (agy, GH-81 + GH-83, code and tests weighted
equally). Both Blockers and both Shoulds accepted; one Pass verified rather than credited.

- **Fixed a real defect the review did not raise, found by probing the one it did.** The GH-81 union
  collapse assigned `nullable` *inside* the key loop, so a schema declaring both
  `"type": ["string","null"]` and a sibling `"nullable": false` emitted `nullable: false` whenever
  `type` was iterated first — silently dropping the null the union declared, in the very code added
  to fix a silently-dropped type. The flag is now applied after the loop so it survives regardless
  of key order.
- **Pinned the `Announced` contract against the real `ListsModule`.** Its four branches were
  previously asserted only against a jest mock written by the same author as the implementation —
  the same shape as the gap that let GH-81 ship, where a mocked provider meant nothing checked the
  bytes sent to Google. Four tests now cover: `ThreadTS` forwarded, omitted `ThreadTS` still posting
  at the channel root, and `Announced: false` reached via both a denied channel grant and a missing
  permalink.
- **Pinned the union-collapse rule per case**, including the degenerate ones — `["integer","string"]`
  narrows to the first member, `[]` falls back to `string`, `["null"]` yields a concrete type plus
  the flag. The reviewer asked for a warning log instead; declined, because the AI providers carry
  no logging seam at all and adding one to a transport class for a single warning is the wrong
  trade. A pinned test is what actually makes the narrowing visible to a schema author.
- **Covered the ack guard and the permalink-less fallback.** The ack's `try/catch` is the only thing
  stopping a transient Slack failure from aborting a 10-30s extraction; removing it now fails a test.
  The fallback assertion checks that the list *title* appears and the raw list ID does not.

Suite 1992 → 1999. Coverage on the lines these changes touch: `chat-module` 4/4, `lists-module` 6/6,
`gemini-provider` 22/23 (the miss is a pre-existing defensive throw). PDDA error baseline unchanged
at 19; `REMINDER-EXTRACTION-BATTERY-CORPUS.md` archived to `3-COMPLETED` per
`pdda-check-issue-doc-sync` (issue #43 closed), dropping its warnings 29 → 28.

## 1.4.297 - 2026-08-18
Making a list from an image reads better now. The list I build lands as a reply in the thread you
asked in, instead of appearing on its own in the channel; you get one confirmation instead of two
(the second one used to show a raw ID and a link that didn't work); and I tell you I'm working on it
up front, rather than leaving you watching an empty thread for half a minute.

**Technical:** GH-83, presentation only — no change to extraction, list schema, or item content.

- **Threaded the list card.** `#CreateListWithOcrSchemaAsync` posted its announcement with
  `ThreadTS = null`, putting `📋 New OCR list created` in the channel root while the request that
  produced it was a thread reply. `CreateListFromExtractedItemsAsync` now takes an optional
  `ThreadTS` and passes it down; callers with no originating thread keep the old channel-root
  behavior.
- **Dropped the duplicate confirmation.** `#MaterializeListFromItemsAsync` also posted its own
  confirmation, so every success announced the same list twice — and the second was the worse one:
  it named the list by raw ID (`Created list "<list-id>"`) and wrote its permalink as
  `<a|${Permalink}>`, which is `<url|text>` reversed and therefore rendered as literal text rather
  than a link. It is now a **fallback**: `CreateListFromExtractedItemsAsync` returns `Announced`,
  and ChatModule posts only when that is false. Deleting it outright would have turned the two cases
  where the announcement is skipped — no permalink, or channel read access denied — into silent
  successes; this way the list is announced exactly once in every case.
- **Added an in-progress ack.** Vision OCR takes 10-30s on a full-page screenshot, during which the
  thread showed nothing and a slow run was indistinguishable from a dropped one. Posted after the
  image downloads rather than on entry, so a fetch failure never leaves a promise the next message
  contradicts, and best-effort — an ack that fails must not abort the extraction it is only
  narrating.

Pinned by a new test in `tests/attachment-pipeline-entry-point.test.js` asserting the thread is
handed to ListsModule, every posted message belongs to that thread, and exactly one message is sent
when ListsModule has already announced. Mutation-checked both ways: dropping the `ThreadTS`
pass-through and making the fallback unconditional each fail it. The pre-existing assertion on the
old wording was rewritten to check the permalink and item count instead of a literal sentence.

## 1.4.296 - 2026-08-18
Reading text out of an image works again. Every time you uploaded a picture and asked me to make a
list from it, I told you "Image analysis failed — please try again later" — and no amount of trying
again was ever going to help, because the request I sent to the vision model was malformed before it
left the building. It had been broken for every image, on every workspace.

**Technical:** GH-81. `data/static/ai/ocr-list-extraction-schema.json` declares three JSON Schema
union types (`item_number: ["string","integer"]`, `amount` and `notes: ["string","null"]`). Gemini's
`generationConfig.responseSchema` accepts only an OpenAPI 3.0 subset, where `type` is a scalar enum
and nullability is the separate `nullable` flag — so a union reaches the API as a repeated value in a
non-repeating proto field and every `generateContent` call 400s with *"Unknown name \"type\" at
'generation_config.response_schema.properties[1].value.items.properties[0].value': Proto field is not
repeating, cannot start list."* That path is exactly `properties.items.items.properties.item_number`.

Fixed in `GeminiProvider.#SanitizeSchemaForGemini` rather than in the schema file. The sanitizer
already existed to translate the stored OpenAI-flavored schemas into Gemini's subset (it strips
`additionalProperties` and `$schema`); it simply had no case for unions. Fixing it there covers the
second call site (`ProcessMessageWithJsonResponseAsync`) and any future union-typed schema, whereas
editing the one JSON file would have left both exposed. First non-`null` member becomes the scalar
`type`; the presence of `"null"` sets `nullable: true`.

Verified by live A/B against `gemini-2.5-flash` with the production workspace key — identical prompt
and image, current schema `HTTP 400`, fixed schema `HTTP 200` returning valid JSON. Two tests added
to `tests/gemini-provider.test.js`, both mutation-checked (reverting the fix fails them, and the
failure names all three offending fields). The regression pin loads the **real shipped schema file**
and asserts no array-valued `type` survives sanitization; `tests/gemini-ocr-slack-list.test.js` mocks
the provider, so nothing previously asserted on the bytes actually sent to Google — which is why this
shipped.

## 1.4.295 - 2026-08-17
Nothing changes for you — this one fixes the offline test harness engineers use to check my reminder
wording before it reaches you. It was quietly testing a different setup than the one you actually
use, which is how the reminder bug in 1.4.294 got through three rounds of "verified" before you
caught it in Slack.

**Technical:** `scripts/reminder-thread-battery.js` fidelity pass, prompted by GH-68 shipping a fix
that the harness had already been printing evidence against. Three divergences from production, each
now closed or documented:

- **Isolation renamed the workspace.** The harness ran as `<workspace>-test-harness-<pid>` so its
  reminder files wouldn't collide with the real ones. But production resolves client mappings,
  overlays, and display identity *from* `WORKSPACE_NAME` — so the rename disabled `ApplyClientPrefix`
  and the harness never rendered the `"Sleuth - "` prefix that real output leads with. Now isolated
  by **data directory** (`SLEUTH_DATA_DIR`, the lever GH-60 added on this same branch) with the real
  name kept, and the workspace's client overlay copied into the throwaway tree so prefixes resolve
  exactly as production. Strictly safer than before as a side effect: the old scheme wrote its
  throwaway files *into* the real `data/runtime` and depended on deleting each of five paths
  afterward; nothing is written outside the temp tree now. Respects a pre-set `SLEUTH_DATA_DIR` (same
  convention as `tests/runtime-setup.js`) so a Jest worker's isolation is never clobbered mid-run.
- **`channelType` defaulted to `"im"`.** A DM bypasses the per-channel enabled-reminders gate
  (GH-412), so the default run took a code path essentially no real report takes — and a scenario
  written to match a real channel thread returned **zero reminders** and read as "no bug here",
  because the gate rejected it before any AI ran. The harness now seeds the enabled-channels file, so
  the default is `"channel"` and the DM bypass is opt-in. Pinned by a regression test, mutation-
  verified: disabling the seed fails that test and only that test.
- **Two render paths, one ambiguous label.** The turn-by-turn `SLEUTH:` output is the posted
  confirmation (`#ComposeFeedbackMessageText`); the trailing dump is the *stored* text a reminder
  posts later. They are composed separately, and GH-68 is exactly the case where they disagreed —
  which `reminders-module.js:1695` says must be impossible. Reading only the trailing dump certified
  a build whose confirmation message was still wrong. Both surfaces are now labeled for what they
  are, with the trailing block stating outright that a disagreement between them *is* the finding.

Remaining known non-1:1 behavior is documented in the file header rather than silently tolerated:
Slack renders `<!date^…>` client-side (no offline harness can), related-reminder counts reflect the
isolated store, and the real LLM makes titles vary run to run — compare shape, not bytes.

Not a code-path change: `src/` is untouched. 1989 tests green, `tsc` clean.

## 1.4.294 - 2026-08-17
Reminders built from a thread now describe the actual task instead of echoing your follow-up
sentence. If you say "can you do this by tomorrow morning?", I read back through the thread to find
what "this" was and put THAT in the reminder.

**Technical:** GH-68. GH-55 (antecedent enrichment) and GH-43 (title grounding) were each correct and cancelled out exactly, so a pronominal reply could never be synthesized.
- **Root cause:** `SelectTaskText`'s `GroundingSource` was `NormalizedOriginal + ActionableLanguage` — the live reply ALONE — while GH-55 hands the analyzer the reply plus prepended thread context. Every antecedent-derived term therefore counted as invented, and the title was discarded in favor of the quoted span. Dev telemetry showed `synthesis=on task_source=ai_synthesized_task_title` followed by three `discarding an ungrounded reminder title` warnings; the "2 terms" were `Demo` and `AI` — in the thread, not in the reply.
- **Fix:** ground against the text the analyzer actually saw. `ArgAnalyzedSourceText` is threaded from `reminders-module.js`, where `ArgMessageText` already holds the enriched text passed to `AnalyzeMessageForRemindersAsync`. GH-43's guarantee is unchanged — a title still may not name anything outside the source; only WHICH source is corrected.
- **Every render path, not just one.** A QA relay (aider / `qwen/qwen3-max`) returned Approved with "No missed call sites found"; adjudication found that false. Four sites still grounded against `''`: triage display, the dedupe render-identity key, and triage dedupe. `reminders-module.js:1721` requires the scheduling digest and the `:wrench:` triage view to "agree by construction" — grounding only the scheduling render broke that, and the dedupe key was being computed from text the user never sees.
- **The confirmation message too.** `#ComposeFeedbackMessageText` — the "Tasks for Tomorrow at ..." reply the user reads immediately — was the last renderer passing neither the routing decision nor the analyzed source, so it re-derived routing from normalized text and grounded against the bare reply. It showed the verbatim sentence while the scheduled digest showed the synthesized title. All seven `#SelectReminderTaskText` call sites now pass both, which is what `reminders-module.js:1695` requires ("threaded into every ... call ... cannot disagree even in principle").
- **Tests:** `tests/gh68-grounding-uses-analyzed-source.test.js` — 6 cases, including a negative control that fails if the widening is reverted, a check that the guard still rejects genuinely invented terms, and a pin on the digest/triage agreement invariant.

## 1.4.293 - 2026-08-17
The image-to-list feature I shipped yesterday never actually worked when you used it — uploading a
screenshot and asking for a list got you "I can only read text-based files" instead. That's fixed,
it now works whether or not you @mention me, it no longer breaks if your workspace uses Claude or
GPT as its default model, and you can now ask for it directly with "scan image for text" or
"convert text into slack list" instead of hoping I infer what you meant.

**Technical:** GH-62, GH-63, GH-64 — follow-ups to GH-58 found in post-merge review.
- **GH-62 — attachment pipelines unified.** `#OnAppMentionAsync` ran the text-context ingest first and unconditionally; `SelectContextMemoryFile()` classifies any image as `unsupported`, which counts as handled, so the handler returned before reaching the OCR branch in the `else`. Replaced two parallel pipelines with one `ResolveAttachmentIntent()` (`none|text|image-ocr|unsupported`) in `context-file-classifier.js`, one `#HandleAttachmentAsync` shared by `#OnAppMentionAsync` and `#OnMessageAsync` (closing the hands-free gap, which previously had no image path at all), and one `SlackApp.DownloadFileAsync(url, encoding)` — `GetFileContentAsync` and `DownloadFileBase64Async` had been ~30 duplicated lines that included the redirect/HTTPS/auth-forwarding guard, so hardening one silently missed the other. `#IsImageListCreationRequest` moved to `HasListCreationIntent` so classification and intent live together.
- **GH-63 — vision model pinned.** OCR passed `DefaultModelName`, but only `GeminiProvider` implements the multimodal method, so a Claude/GPT-default workspace threw and users were told "please try again later" for a permanent misconfiguration. Added `WorkspaceAI.ResolveVisionModelName()` with an ordered `VisionModelPreference`, honoring an already-Gemini default; a missing credential now raises `vision_provider_not_configured` and renders a message naming the real cause.
- **GH-64 — explicit commands.** `command-catalog.json` had 58 entries and none mentioned OCR or images, so `rmm`, `help`, and the commands list could not see the feature. Registered `scan-image-for-text` and `convert-text-into-slack-list` with `Aliases` + `IntentPhrases`, and split the fused OCR handler into `#ExtractListItemsFromImageAsync` and `#MaterializeListFromItemsAsync` so `image → text → items → list` is composable; `CreateListFromExtractedItemsAsync` stays the single materialization seam.
- **Tests:** 22 new across 2 suites, driving real `app_mention` / `message` payloads through the event handlers. The GH-58 suite passed 27/27 with this bug present because every test started below the entry point; mutation-tested both new suites by reintroducing each defect to confirm they fail.

## 1.4.292 - 2026-08-17
When you upload a screenshot or photo of an itemized list or table in Slack and ask me to create a
list, I now use Gemini Flash's vision OCR to extract every item, title, and penalty/fine amount,
and automatically build an interactive Slack List for you with a link back to the thread.

**Technical:** GH-58. Added multimodal Vision OCR extraction pipeline using Google Gemini Flash models (`gemini-2.5-flash` / `gemini-1.5-flash` / `gemini-2.0-flash`) and integrated it into the Slack Lists harness.
- **Multimodal File Classification & Ingestion:** `src/context-file-classifier.js` now provides `IsImageMediaFile` and `SelectImageAttachment` for images (`png`, `jpeg`, `webp`, `gif`). `src/slack-app.js` adds `DownloadFileBase64Async` with Bearer auth and redirect safety.
- **AI Prompt & Schema:** `data/static/ai/ocr-list-extraction-instructions.md` and `ocr-list-extraction-schema.json` enforce strict structured JSON outputs (`title`, `items` with `item_number`, `text`, `amount`, `notes`). Registered in `scripts/validate-ai-prompts.js`.
- **GeminiProvider & WorkspaceAI:** `src/ai-providers/gemini-provider.js` supports `ProcessMultimodalMessageWithJsonResponseAsync` sending `inlineData` parts alongside system instructions and schema sanitization. `src/workspace-ai.js` dispatches multimodal requests to the active provider.
- **Slack List Materialization:** `src/lists-module.js` provides `CreateListFromExtractedItemsAsync` to create lists with 5 columns (`Item #`, `Item / Task`, `Amount / Fine`, `Notes`, `Status`) and populate item rows. `src/chat-module.js` routes OCR list requests and posts interactive confirmation with permalink.
- **Tests:** 27 new tests in `tests/gemini-ocr-slack-list.test.js`.

## 1.4.291 - 2026-08-17
I've made test suite runs cleanly isolated across parallel worker processes, so background test runs never interfere with each other or pollute the workspace runtime files on disk.

**Technical:** GH-60 (port of issue #435). Parallel Jest workers previously read and wrote shared paths inside `data/runtime/**`, leading to cross-process race conditions and persistent runtime file artifacts. Added `Workspaces.GetRuntimeDirPath()` and `Workspaces.GetSubdirPath(ArgSubdir, ArgFilename)` respecting `SLEUTH_DATA_DIR` / `AEGIS_DATA_DIR`. Configured Jest `setupFiles` with `tests/runtime-setup.js` to isolate runtime data to temporary worker directories. Updated all runtime file consumers across `src/` and `tests/` to use dynamic subdir resolution. Added `tests/test-runtime-isolation.test.js`.

## 1.4.290 - 2026-08-14
When you follow up on something with "can we get it done by Monday?", I now go back and read what
"it" actually refers to, instead of scheduling your question word-for-word. Before this I would set
a reminder that said only "Can we try to get it done by end of day on Monday?" — which told you
nothing about the task and quietly assigned it to you rather than the person who agreed to do it.
In threads this works right away; in a regular channel it stays switched off until an admin turns it
on, because reading back through channel history costs real money on every message.

**Technical:** GH-55. Two independent blockers, each fatal alone. `TryEnrichVagueCompletionFromAboveAsync`
opened with `if(!ArgEventInfo.thread_ts) return false;` and its caller only reached it inside an
`if(ArgEventInfo.thread_ts)` block, so two top-level channel posts 47 minutes apart could never be
connected. And `get <pronoun> done` matched none of the three existing reference patterns — the
pronoun sits *between* verb and participle, a shape the enumerated verb list has no entry for.

- **Verb-agnostic detection** — a fourth verb list would have bought this phrasing and lost the
  next, which this file's own comment on `ABOVE_REFERENCE_PATTERN` already warned about ("a losing
  whack-a-mole"). `IsObjectPositionPronounReference` asks the grammatical question instead: is the
  pronoun the sentence's **object** ("get **it** done by Monday") or its **subject** ("**it** will
  rain on friday")? That is decided by two *closed* word classes — clause boundaries and
  auxiliaries — neither of which grows when someone invents a new way to say "finish this".
- **Channel lookback** — the `thread_ts` gate is lifted, reusing the existing
  `GetRecentChannelMessagesAsync` wrapper rather than adding Slack plumbing. **Participant
  continuity is required, not recency alone**: a busy channel interleaves conversations, so the
  candidate must be from the follow-up's author or mention them. Same-channel only, 2-hour window
  (the reported failure had a 47-minute gap — a shorter window would not have fixed it).
- **Provenance** — enriched reminders now carry `EnrichedFrom` (source ts, structural path, and the
  author's own pre-enrichment words), emitted to the ledger as `enrichedFrom`. `REQUIRED_PAYLOAD_KEYS`
  validates a required *minimum*, so this is additive with no schema bump. A wrong stitch is now
  auditable after the fact instead of silently wrong.
- **Kill switch** — `CHANNEL_ANTECEDENT_LOOKBACK_ENABLED`, default OFF. Unset means AI-call volume
  identical to before this change. In-thread resolution needs no flag.
- **Tests** — 47 new, including a 9-case conversational-noise corpus kept as a fixture rather than a
  comment. Mutation-tested, all five caught. **One mutation initially survived**: disabling the
  clause-boundary check broke nothing, because every noise case in the first corpus happened to use
  an auxiliary and so was caught twice over. Six subject-plus-simple-main-verb cases ("It rains on
  friday", "That broke yesterday") were added to pin the half of the rule the corpus could not fail
  on. Full suite 111 suites / 1908 jest / 116 node, `tsc` exit 0.

## 1.4.277 - 2026-08-11
When a very long note contains one short thing you promised to do, I now shorten it to that task
instead of pasting the whole note into the reminder. I was already meant to do this, but I was
measuring the task's share of the message so coarsely that a small enough task rounded away to
nothing and I concluded there was no task to find at all.

**Technical:** GH-51. `DescribeSynthesisRouting` rounded the actionable-span ratio with `toFixed(2)`
*before* the buried-task gate read it. That collapses any span under 0.5% of the message to exactly
`0`, and `SpanRatioUsable` read that `0` as "no span was quoted at all" — so a 35-character
commitment quoted from a 7,000-character note, the most deeply buried task there is and precisely
what the gate exists to catch, was classified as having no evidence of a buried task.

- **Fix** — `RawSpanRatio` (unrounded) now drives both decisions: `SpanRatioUsable` asks
  `LongestSpan > 0` (the measurement, not its report), and the `BURIED_TASK_MAX_SPAN_RATIO` ceiling
  is compared raw, so it no longer silently admits up to 0.3549…. `actionableSpanRatio` stays 2dp as
  the **reported** value, leaving the telemetry format unchanged; the existing `ratio_usable=` field
  simply becomes truthful.
- **Tests** — 3 new regressions (sub-0.5% span still routes by the ratio gate; reported-0-from-tiny
  stays distinguishable from reported-0-from-absent; ceiling compared raw). Mutation-tested, both
  mutations caught. 109 suites / 1852 jest / 116 node / 0 failures / `tsc` exit 0, GH-43's replay
  battery included.
- **Scope, measured not assumed:** against 30 days of production telemetry (216 messages, 128 with
  `ratio=0`) this explains **at most 1** of them — the median zero-ratio message is 241 chars, where
  nothing rounds away. The other ~127 are an empty `actionable_language` from the analyzer, a
  separate cause. **Issue #51 stays open** for that, blocked on the GH-50 corpus.

## 1.4.276 - 2026-08-11
Nothing changes in how I behave. Behind the scenes, my team can now switch on a detailed record of
how I decide what counts as a task, which is what they need to make me more precise about it. That
recording stays off unless someone deliberately turns it on, because it would save the actual text of
your messages.

**Technical:** GH-50. GH-44 built the decision-capture path end to end and never connected it —
`SetDecisionCapture` had zero callers outside tests, so `EmitCaptureAsync` short-circuited on the
absent config and **no record was ever written in any deployed environment**. Found while diagnosing
a production mis-render whose only post-hoc evidence was one deliberately lossy journald line
(`msg_len`/`sentences`/`segment`/`synthesis`/`actionable_span_ratio`, no raw text, no model output).

- **Arming gate** — `RemindersAIPipeline.IsDecisionCaptureEnabled()` reads `DECISION_CAPTURE_ENABLED`,
  **default off**; `IsDecisionCaptureWorkspaceAllowed()` reads an optional
  `DECISION_CAPTURE_WORKSPACES` allowlist (exact match); `IsDecisionCaptureArmedFor()` requires both.
  The gates stay separate so the fleet can be armed with collection scoped to one tenant. Mirrors
  `ROUTER_SHADOW_WORKSPACES` (GH-397) rather than inventing a second capture convention.
- **Wiring** — `reminders-module.js` arms the pipeline at construction, writing
  `data/runtime/decisions/<workspace>_decisions.jsonl`. `Workspace` is passed explicitly, never
  resolved from module state (AGENTS.md §0.1). The corpus root sits outside `data/runtime/events/`,
  which is the P3 authoritative ledger.
- **Tests** — 9 new in `tests/decision-capture-arming.test.js`; mutation-tested with all three
  mutations caught (default off→on, exact→substring match, dropping the master-flag gate). Wiring
  smoke-tested against the real store including two-tenant file isolation. 1858 jest / 116 node / 0
  failures / `tsc` exit 0. `validate:commands` fails identically on `development` (pre-existing).
- **Not solved:** retention. Records carry raw tenant text with no rotation, cap, or expiry. The flag
  must not be set on production until a retention policy exists.
## 1.4.275 - 2026-08-11
Nothing changes in how I behave — this is a fix to my own test setup. My test run could fail for a
reason that had nothing to do with the change being tested, which made it hard to trust. It no longer
does that.

**Technical:** GH-48. `package.json`'s jest `testMatch` was unanchored (`**/tests/**/*.test.js`), so
it matched any directory named `tests/` anywhere under the repo root — including the partial
snapshots the relay harness writes to `.tick/orphan-backups/<utc>-<pid>/` when its containment
reverts a file mid-turn. Those snapshots carry a test file without its sibling `src/`, so they can
never resolve and always report `Test suite failed to run`; the signature is a run showing a failed
suite with zero failed tests. This broke `npm test` — the pre-merge gate and DeployHQ's build step —
on an unpredictable schedule, twice during GH-37.

Both globs are now anchored to `<rootDir>`: `testMatch` → `<rootDir>/tests/**/*.test.js`, and
`collectCoverageFrom` → `<rootDir>/src/**/*.js`, which carried the same defect for coverage runs. A
`<rootDir>/.tick/` ignore entry was written and then removed: mutation testing showed the anchor
alone and the ignore alone each fully prevent the collection, and the anchor is the more general of
the two, so carrying both was redundant. Verified with an orphan backup still on disk — 109 suites /
1849 tests green, suite count unchanged, no legitimate suite dropped.

## 1.4.274 - 2026-08-10
That bug I could only *show* you last release is fixed. If you address a message to colleagues and
then say you'll do something yourself, the reminder is yours now — and they're kept in the loop
rather than being handed your work. Long notes get a short task instead of your whole message pasted
into a bullet, with the background on its own line underneath and the original still quoted in full.
I'm allowed to reword the task now, but only using words you actually wrote: if I reach for a system
or a number you never mentioned, I throw my version away and quote you instead.

**Technical:** GH-43, all four phases, measured against the GH-44 replay battery rather than asserted.
The battery went 4 FAIL / 11 PASS on unmodified `development` to 20 PASS.

- **Ownership (Phase 1A)** — `src/reminder-ownership.js`. Ownership now reads the **grammatical
  subject of the commitment**, not the mention list. First-person → the sender; second-person ask →
  the mentioned people (GH-22 shared assignment intact); no signal → prior behavior byte-for-byte.
  Derived from the trigger group's actionable spans, so first-person prose elsewhere in a long note
  cannot hijack a task that is really an ask of somebody else. `"we"` is excluded as ambiguous.
- **Analyzer verdict (Phase 1B)** — `owner` / `owner_mentions` added to the reminder schema and
  prompt, which previously had no ownership rules at all. Consulted **only where grammar is
  ambiguous**, inverting the plan's original precedence: Phase 1A resolves the common case correctly
  at zero model cost, so a paid uncertain answer must not override a free correct one.
  `owner_mentions` is intersected with the mentions actually in the source — the model may narrow the
  set, never extend it. Reconciling this with `ExtractMultiTaskCandidatesAsync` exposed that its
  "Never invent users" prompt rule was **never enforced**; both paths now share
  `ConstrainAssigneeToParticipants`.
- **Synthesis routing (Phase 2)** — two independent fixes, each proven load bearing by perturbation.
  `CountSentences` treats a hard newline as a thought boundary (the reported message counted 3 of its
  5 thoughts, routing it to the verbatim segment). A **buried-task ratio gate** routes a message
  ≥150 chars whose longest actionable span is ≤0.35 of it to synthesis regardless of sentence count —
  GH-337 already computed that ratio, named the case in a comment, and then ignored it. Routing now
  takes the **raw** message text; normalizing first collapses the newlines the counter depends on.
  `DescribeSynthesisRouting` is the single computation and the predicate delegates to it, so the
  telemetry line can no longer disagree with the bullet a user sees.
- **Task/context split + grounding (Phase 3)** — `context` added to the schema, rendered as an
  indented subordinate line, never fused into the bullet. `src/task-grounding.js` narrows the
  verbatim guarantee rather than dropping it: `actionable_language` stays byte-exact as the audit
  span, while the display title may be rewritten only within the source's vocabulary. Zero false
  positives across all 20 recorded titles. A failing title falls back to the quoted span.
- **`NotifyIDs` persisted** — addressees who did not take the work, disjoint from `AssigneeIDs` and
  deliberately non-authoritative. Additive on `ReminderCreated`; the fold rehydrates via
  `WhenRecorded` and the emit is conditional, so absent stays absent and projection parity holds for
  both historical reminders and the list-row creation path.
- **Harness fix** — `scripts/decision-replay.js` handed recorded responses to the pipeline by
  reference while the pipeline writes back to them, so the first run corrupted the require-cached
  fixture and later runs replayed a response the file never contained. The existing determinism test
  could not catch it because the corruption is idempotent. Responses are deep-cloned per call now.
- Battery grew 15 → 20 scenarios: `S-16` (ratio unusable, newline rule is the only router), `S-17`
  and `S-18` (adversarial fabricated users, one per ownership path), `S-19` (ambiguous grammar the
  deterministic rules cannot reach), `S-20` (adversarial ungrounded title).
- **Branch QA (agy, `Approved` r3/3)** caught two blockers, both the same failure — a harness
  measuring itself. The "both mechanisms disabled" perturbation was claimed but never tested (and the
  claim was stale: the real failure set includes `S-16`), and the grounding perturbation was
  structurally incapable of failing, because `decision-replay.js` reimplemented the display rule
  rather than calling it. Fixed structurally: the rule now lives in
  `src/reminder-display-selection.js` and production and the harness share it. That refactor exposed
  a **third** divergence — production applies an over-compression fallback the harness never did, and
  it fired on the reported message, so the battery had been reporting a bullet production would not
  render. Its GH-337 threshold was tightened from `<= 3` to `<= 2` words and now has the test coverage
  it shipped without.
- **`NotifyIDs` parity fix** — `BaselineReminderImported` has two producers besides the native
  creation path (`state-snapshot-writer.js`, `scripts/baseline-import.js`) and both dropped the field.
  Parity compares the union of keys, so a reminder carrying `NotifyIDs` would fold to one without it
  and fail; compaction is irreversible, so it would be lost permanently. A third gap —
  `ApplyCreationEnrichment` never applying a recorded `notifyIds`, so the key-presence contract held
  only for the *first* creation-shaped event — was found by Codex and fixed the same way.
- **Second QA pass (Codex), five more concrete bypasses.** An independent review deliberately aimed at
  what the first reviewer under-covered. It found the grounding substring bypass independently
  (`"Deploy to PROD"` grounded by the word *reproduce*; `"Deploy Acme"` by *xacmey*) and four more:
  a **fourth harness-vs-production divergence** (replay reported the bot as an assignee, because it
  never passed the bot ID production always passes); the `:wrench:` triage feeding the ownership
  resolver **different inputs than scheduling**, so it could explain a rule the reminder did not
  follow; a **leading Unicode homoglyph** erasing the evidence entirely, because ASCII-only
  tokenization deleted the codepoint and `[A-Z]` did not see a Cyrillic capital as a capital; and the
  first-word exemption applying to **any** first token, so an invented product name rendered simply by
  being moved to the front.
- **Ownership is now an actual subject test.** `HasFirstPersonCommitment` matched any first-person
  token anywhere, which mis-assigned three distinct shapes: a possessive (`"<@alpha> will deploy my
  report"`), reported speech (`'<@alpha> said "I will deploy the patch"'`), and a delegation
  (`"I asked <@alpha> to deploy"`). All three assigned the work to the wrong person. Object and
  possessive forms are gone from the pattern, quoted speech no longer triggers the strong override,
  and delegation verbs defer to the analyzer. `"I have to deploy it"` deliberately still counts — a
  missed delegation degrades to the analyzer verdict, a missed commitment reassigns real work.
- Battery grew again to 23: `S-21` (the bot must never be an assignee), `S-22` (delegation), `S-23`
  (invented entity at the *start* of a title).

## 1.4.273 - 2026-08-10
When a reminder comes out wrong, you can now ask me why. React 🔧 on the message and I'll tell you not
just what I decided, but what drove it — whether I shortened your text or kept it whole and why, and
how I worked out who the reminder was for. That second one is worth a look: if you addressed a message
to two colleagues and then committed to something yourself, I'll show you that I assigned it to them
and not to you. That is a real bug, and now it's visible instead of silent.

**Technical:** GH-44. Consolidates three partial implementations of AI-decision capture into one
subsystem rather than adding a fourth. `src/decision-corpus-store.js` is `router-shadow-store.js`
generalized — the only routing-specific thing in it was the filename suffix — and `router-shadow-store.js`
is now a facade pinned to the `router-shadow` stream, so the GH-397 production corpus filename and
`ShadowFilePath` signature are unchanged and its 22 tests pass with zero modifications.

`DecideAsync` grows optional `ModelName`, `PromptVersion`, `SchemaVersion`, `DebugFacts` and `Validate`
on the spec, plus an opt-in `Capture`. Absent `Capture` means the store is never touched, so no
existing call site changed behavior. `Validate` runs inside the chokepoint so a caller's specific
error propagates byte-identically while the corpus still classifies the record `invalid` instead of a
false `ok` — the fix for a defect agy caught during plan review, where populating `RequiredFields`
would have made the generic error mask three test-asserted messages.

Reminder analysis and the thread multi-task extractor both route through the chokepoint now. The
latter required promoting its system prompt and response schema out of inline literals into
`data/static/ai/multi-task-extraction-{instructions.md,schema.json}`, verified byte-identical rather
than eyeballed; while inline they were structurally invisible to `validate:ai`, which only walks
`EXPECTED_PAIRS` (issue #41).

`src/decision-explain.js` renders whatever facts a spec declares, so the 🔧 triage gained the GH-337
routing facts and an ownership trace that previously existed only in a server log line. It also owns
the single mention-extraction rule the write path, triage view and replay harness all now share.

`scripts/decision-replay.js` (`npm run decision:replay`) replays thread-shaped scenarios against a
committed baseline. Scenarios carry expectations as well as a baseline, because diffing alone would
have enshrined current behavior as correct; against `development` the GH-43 battery reports 4 FAIL /
11 PASS, with S-01 reproducing all three reported defects and the GH-22 shared-assignment guard
staying green.

## 1.4.272 - 2026-08-10
I no longer publish internal workspace, host, or New Relic fallback-key references in the public documentation.

**Technical:** Replaced the production workspace census, server host/path references, and New Relic fallback-key references in `HONEST.md` and `deploy/reminders-export/README.md` with `[redacted]`.

## 1.4.271 - 2026-08-10
When a Slack thread is linked to a GitHub issue, I no longer copy every later reply onto it. I check
first whether the reply is really about that task, and if it looks like a new or unrelated one I
leave GitHub alone and just schedule it as its own reminder. You can also stop me relaying a thread
by clicking the 🐙 I already put on the messages I've relayed — no need to remember a separate emoji.

**Technical:** GH-37. `GitHubCommentRelay` previously gated only on thread structure, so any reminder
in a thread carrying a GitHub URL authorized every subsequent reply to be posted as a comment on that
issue. Each linked reminder is now scored independently against the incoming reply via a new
`github-relay-relevance` prompt pair, and the comment is posted only to the URLs of reminders
returning `decision: 'relay'` at `confidence >= 0.7`. Scoring per reminder rather than per message
also fixes the fan-out defect where a thread with two linked issues copied every reply onto both.
The gate fails closed — model error, unusable response, or absent workspace AI all resolve to `skip`
— and a skipped message still falls through to `RemindersModule` and becomes its own reminder.

`OnReactionAddedAsync` adds the `octocat`/`github` reaction as a stop trigger alongside the existing
🛑/⏹/`stop relay` message triggers. It guards against the bot's own acknowledgement reaction (which
would otherwise stop the relay it just started) and resolves `item.ts` through
`SlackApp.GetMessageThreadTsAsync` because a reaction event carries no thread context. It returns
`false`, so `RemindersModule` still sees ✅/🗑/⏰ on the same message.

Supporting refactor: `src/ai-decision.js` now owns the prompt-asset loading, caching, model call,
required-field validation, and failure policy shared by this gate and the existing reminder-dedup
call. `WorkspaceAI` is passed in explicitly (per-workspace, per AGENTS.md §0.1); the module-level
cache holds only static repo assets. Dedup passes no fallback, so its throw-on-invalid-response
behavior is unchanged — the migration is behavior-identical, evidenced by the existing 36 pipeline
tests passing unmodified. Field validation treats undefined/null/empty-string as missing rather than
using a falsy check, so a numeric `confidence` of 0 counts as a real answer. New prompt pair
registered in `scripts/validate-ai-prompts.js`. 55 relay tests and 12 new `ai-decision` tests.

Merged with the event schema v2 relay work: the ledger hook keeps constructor position 4 and the
workspace-AI getter takes position 5; the thread-scoped relay-state emit now fires from the shared
`#StopRelayAsync`, so the new reaction stop trigger records to the ledger too. Two parity defects
fixed during that merge, both mutation-tested: `GitHubRelayStarted` is written for every reminder in
the thread rather than the gate-filtered subset (`reminders-projection.js:533-554` folds thread state
onto every reminder, so a narrowed write would let the projection invent keys the JSON store never
had); and the stop path emits immediately after a successful save, with the Slack acknowledgement
demoted to best-effort, so a failed reaction can no longer leave the store stopped while the ledger
is silent.
## 1.4.270 - 2026-08-09
Nothing changes for you day to day — but I've formally closed the book on a long-running internal migration. My reminder data has always lived in JSON files, with an experimental event log kept alongside it. That log will *not* be taking over: it's now permanently marked "reference only", and the switches that could have turned it on are disabled in code rather than just switched off in config. I also handle one more shutdown signal, so nothing in flight gets dropped when I'm restarted.

**Technical:** P3 Phase 5 closed out — the read cutover is **parked by decision**, not abandoned or pending.

- **All four projection flags blocked in code**, not merely `authoritative` in server config: `REMINDERS_READ_SOURCE`, `COMPLETED_READ_SOURCE`, `REBALANCE_EXPORT_SOURCE` via `BLOCKED_PROJECTION_FLAGS`, plus `SUMMARIZE_WEEK_COMPLETED_SOURCE` via a new `IsProjectionRequested()` helper — that one reads `process.env` at its own call site and never reaches the coverage gate, making it the least protected of the four. Config alone left a live path from a routine `projection-parity-harness --record-coverage` run to a production cutover with no deploy and no review.
- **`SIGTERM` handled alongside `SIGINT`** (`src/app.js`). Node exits immediately on an unhandled SIGTERM, skipping `StopAsync` and losing the reminder queue, channel settings, reminder counter and completion history — not just the ledger. This deployment survived only because a server-side unit file sets `KillSignal=2`; durability is now a property of the code.
- **The decision, on mechanism not preference:** a crashed append writes nothing to the ledger, so no ledger-derived quantity distinguishes "no append was attempted" from "an append was attempted and lost". A coverage marker therefore cannot certify the completeness that serving a projection requires. The ledger is retained as a non-authoritative projection/research substrate — not audit-grade, not a deferred authority migration.
- Two properties recorded as **accepted boundaries, not defects**: completion retention is a deliberate 365-day policy split between `CompletionStore` and the fold; and dual-write coverage can never certify completeness, since either side can lead and snapshot-only changes emit no event.
- Tests updated to assert the parked contract rather than the old cutover contract, with the coverage-gate contract still exercised in full under an unblocked synthetic flag so no mechanism lost coverage. Mutation-verified: unblocking the four flags fails 7 tests.
- Plan doc moved to `PROJECT/3-COMPLETED/`; `ROADMAP.md` reduced to a ledger pointer. Residual items deferred with explicit revival triggers (section D). See GH-35.


## 1.4.269 - 2026-08-09
I was quietly losing part of my own history. Every time I rescheduled a reminder to the next day, the
note I write to my history log about it was being thrown away — the reminder itself rescheduled
correctly, so nothing looked wrong from the outside, but my record of why it moved was gone. I have
also started refusing to answer from my rebuilt history unless that history has been checked against
my authoritative records first, rather than assuming it is complete.

**Technical:** `#EmitTransitionEvent`'s `ReminderScheduled` payload omitted `ignoreSnooze`, which
schema v2 requires, so `append()` rejected it as an invalid shape and wrote nothing. The
creation-time emitter carried the field, so the birth case was covered while every FSM reschedule
was dropped. It surfaced only as a durable coverage gap on production — appends are best-effort and
the warning is non-fatal. No test drove a transition INTO `scheduled`;
`AssertNoDroppedAppendsAsync` now reads the coverage marker at the end of each emission scenario, so
a rejected append fails the suite instead of changing nothing observable.

The coverage gate is now load-bearing rather than advisory. `ReadWithProjectionFallbackAsync` is
default-deny: an absent gate, a non-`true` answer, or a gate that throws all serve the authoritative
store, where previously an absent gate was a bypass and every production call site supplied none.
`IsCleanAsync` is threaded through all three read sites, and `createLedgerCoverage` returns one
instance per ledger directory so `web-api` observes `reminders-module`'s in-flight appends instead of
starting from a blank view. `readAll` no longer answers `[]` for every failure — `ENOENT` still
means an empty stream, other errors raise `LedgerReadError`, and an unparseable line before the end
raises `LedgerCorruptionError`, since a torn tail is an interrupted append but a hole in the middle
means events are missing. `BLOCKED_PROJECTION_FLAGS` is empty and kept as the emergency stop, still
tested by temporarily adding to it. `projection-parity-harness --record-coverage` is the only
sanctioned way to reach `verified`, and records a gap when a run finds diffs.

## 1.4.268 - 2026-08-08
The code behind `ask-self` — the command that lets me answer questions about my own architecture and
history — now lives in this repository instead of being installed separately onto the server. Nothing
changes about what I can answer; it just means the code that does it is readable by anyone reading
me, and can no longer drift between the machine it runs on and the source it came from.

**Technical:** `src/rag/` and `src/chat-commands/ask-self-command.js` are tracked rather than
gitignored. They were audited before landing: no credentials are embedded, `GOOGLE_API_KEY` and
`SLEUTH_RAG_GITHUB_PAT` are read from the environment as before, and the PR corpus repository is now
chosen by `SLEUTH_RAG_GITHUB_OWNER`/`_REPO` instead of being hardcoded — a fork points at its own
history and this repo names no private one. The guarded optional `require` in `chat-module.js`
deliberately stays: the *index* is still a build artifact and is still gitignored, so a fresh clone
has the code but no `data/rag/sleuth-rag.sqlite` and must degrade quietly rather than crash. `tsc`
now type-checks these four files under `checkJs` along with everything else, and `npm run rag:ingest`
exists — the error text had pointed at that script for months without it being defined.

## 1.4.267 - 2026-08-08
When several people share a reminder, anything reading my exported data now sees all of them. It
used to see only the first, so a shared task looked like it belonged to one person. I also stop
treating a reminder that joins a thread I am already relaying to GitHub as if that thread had never
started, and I now record it when a reminder is removed from my queue — previously that removal left
no trace at all, so a rebuild of my own history could have brought a deleted reminder back to life
and started posting it again.

**Technical:** P3 event schema v2 (PR #31). `REQUIRED_PAYLOAD_KEYS_V2` sits beside the v1 map and
`NormalizeEvent` selects the set from the event's own `v`, so every historical event reads exactly as
before and only new writes face the wider schema — the versioning approach agy argued for over
Codex's read-time strictness, recorded in the plan doc. Validation now also rejects a required key
whose value is `undefined`, which `hasOwnProperty` accepted and `JSON.stringify` then dropped.
`completedMs` is sampled once in `#TransitionReminderState` and threaded to both the
`CompletionRecord` and the event. New `ReminderStateChanged` covers the seven states the switch
skipped, `ThreadRelayStateChanged` is thread-scoped on GH-27's `OriginalThreadTs ?? OriginalMessageID`
with a synthetic `thread:<key>` envelope, and `ReminderRemoved` is emitted from
`#DeleteRemindersAsync` — the one choke point, so the wastebasket reaction and dead-letter sweep are
covered too. `assigneeIds` added to the rebalance export in both `web-api.js` and
`reminders-projection.js`, falling back to a single-element array for legacy records.
`baseline-import.js` gains `--enrich` and `--retire-orphans`; the replay fold no longer mints a
phantom row for a transition whose reminder has no creation event. New `src/ledger-coverage.js` is
the generation-aware gate: an in-flight append, a failed append (durable, since nothing retries it),
or a workspace never verified all keep a projection from serving. CI now runs `tsc` and
`validate:fsm`, which it did not before.

**Found by running it against real production data, not by review:** removal was never evented at
all (11 live reminders folded to a state the JSON store had dropped), imported completions were
discarded by the fold for want of a `completedAt` (32 of 152 lost), and the backfill only ever ran in
one direction. Read-model parity on real data went from 34 diffs to zero. Every projection read flag
remains blocked. 1575 Jest, 90 `node --test`.

## 1.4.266 - 2026-08-07
I no longer create a second reminder just because a later reply in the same Slack thread happens to
say “today.” I compare it with the task that thread already scheduled, while still allowing a reply
to create a genuinely different follow-up reminder.

**Technical:** GH-27. `RemindersAIPipeline` now derives the Slack-thread identity as
`OriginalThreadTs ?? OriginalMessageID`: a root reminder and its replies therefore share one
identity. The exact-message duplicate rejection remains first. When an existing open reminder is
from that same thread, the existing semantic deduplication prompt compares only those candidates;
unrelated threads keep the zero-extra-AI-call fast path. The prompt explicitly says thread context
does not make two distinct tasks duplicates. Added pipeline tests for exact-message, duplicate
root/reply, distinct same-thread follow-up, and unrelated-thread paths, plus a MockSlackApp
production-shaped regression with the observed timestamps. The force-schedule escape hatch bypasses
semantic duplicates but still rejects an exact same-message repeat. `package.json` is intentionally unchanged.

## 1.4.265 - 2026-08-07
There is now a `development` branch, and it is my primary one — everyday work lands there, and
`main` is reserved for what actually goes to production. My docs said this was how things worked
before the branch existed, so I have made the docs and the reality agree.

**Technical:** Docs-only; no code change. `development` cut from `main` at `ddc44e2` and set as the
repo default. This completes a split the repo had already written down but never created:
`docs/deployhq.md` already mapped the development server to the `development` branch and production
to `main`, and `.github/workflows/ci.yml` already listed both branches in its `push` and
`pull_request` filters — so no workflow change was needed.
- Branch contract added to `CONTRIBUTING.md` (new "Branches" section), `ROUTER.md`, `AGENTS.md`
  (new §10b), and `README.md` -> Development.
- `development` is deliberately **unprotected** — an explicit operator call. CI runs on it but does
  not block; the enforced `test` gate stays on `main`, so the `development` -> `main` PR is where
  unverified work is caught. Recorded here because "merged to development" does not mean "tests
  passed", and that is exactly the kind of thing that is obvious now and forgotten in a month.
- Fixed two doc claims that GH-15 had already made false: `CONTRIBUTING.md` still said "this public
  repo has no GitHub Actions CI", and `ROUTER.md` + `README.md` described the deploy path as "no
  GitHub Actions" without scoping it to deploys. Actions does run PR/push CI and the secret scans.
  The unscoped phrasing is the same misreading that led to CI being deleted in the first place.
- One consequence worth knowing: GitHub runs `schedule` triggers from the default branch only, so
  the weekly full-tree TruffleHog scan now runs against `development` rather than `main`.

## 1.4.264 - 2026-08-06
Housekeeping on how my own changes get merged. Two proposed changes at the same time used to trip
over each other every single time, because both edited the same version line — and twice this week
they picked the same number, which looks identical and so merges "cleanly" while being wrong. From
now on that number is set once, when a release actually goes out. I also added a tripwire so the
safety checks on my public code can't be switched off again without somebody being told.

**Technical:** Two process fixes, no runtime behavior change.
- **GH-17** — feature PRs no longer bump `package.json`'s `version`; `AGENTS.md` §8 now says so and a
  new §11 (Releasing) puts the bump at release time, matched to the newest `CHANGELOG.md` heading.
  A version describes a *release*, not a change. Consequence, stated deliberately: `src/app.js:123`
  reports `PackageJson.version`, so between a merge and a release it reports the previous number —
  which is the honest answer, since that is what is deployed. `package-lock.json` has already been
  9 versions behind with no ill effect. `CHANGELOG.md` still collides on the insert anchor; the
  fragment-file fix for that is deliberately deferred and noted in GH-17 so it does not sprawl.
- **GH-18** — `.deploybuild.yaml` gained one step asserting `.github/workflows/ci.yml` exists and
  still carries its `pull_request:` and `schedule:` triggers. It lives in DeployHQ rather than in
  GitHub Actions for a specific reason: a check inside `ci.yml` cannot notice `ci.yml` being deleted
  (1.4.261) — it simply stops running. A different system still fires. Verified in four directions,
  not just the happy one: passes on the current tree, fails on a stripped copy, fails on a missing
  file, and fails against the *real* `workflow_dispatch`-only version from GH-12's branch that git
  had merged with no conflict at all.
- The guard carries its own escape hatch in the failure message: if Actions is ever removed on
  purpose, delete the step in the same change. #lessonslearned: 1.4.261 broke because removing a
  provider and relaxing the rule depending on it were treated as two changes instead of one — a
  guard that recreates that coupling silently would be the same bug wearing a hat, so this one says
  out loud, at the moment it fires, what to do about it.
- This entry deliberately ships with **no `package.json` bump** — the first change to follow GH-17.

## 1.4.263 - 2026-08-06
If I get killed hard — an OOM kill, a container evict, someone pulling the plug on the box — while
I'm part-way through saving, I no longer lose your data to a half-written file. Every file I treat
as authoritative (your pending reminders, completion history, settings, the event ledger) is now
written to a side file, flushed to disk, and swapped into place in one atomic step. Before this, a
badly-timed kill could leave unreadable JSON, and I'd quietly start from empty and then overwrite
the good data on my next save. That whole failure path is closed.

**Technical:** GH-12. New `src/durable-write.js` — one helper, four exports
(`WriteFileDurableAsync`, `WriteFileDurableSync`, `AppendFileDurableAsync`, `SweepStaleTempsAsync`).
Shape is temp → `fsync` file → `rename` → `fsync` parent dir, with unique per-write temp names
(`<path>.<pid>.<counter>.<rand>.tmp`).
- **Adopted by every authoritative writer in `src/`** — the reminder queue, completion store, event
  ledger, workspaces, settings, channel/model settings, learned-convention suppression, stats, chat,
  code-task relay, snapshot relay, lists cache, client-mapping overlay, project map, the reminder
  counter, the FP-report cursor, and the trashed-examples corpus. `lists-module.js`'s ad-hoc
  temp+rename was folded into the helper (it had no `fsync`, a fixed `.tmp` name two concurrent
  saves would collide on, and leaked its temp on failure).
- **Atomic rename orders nothing**, so `reminders-module.js` gained a `#SaveChain` and a public
  `FlushRemindersAsync()`. Without it: A snapshots, B snapshots, B renames, A renames its stale
  snapshot on top. Reproduced — **3 of 8** completed reminders vanished from disk with the chain
  bypassed, 0 of 8 with it.
- **Corrupt files are quarantined, not overwritten.** A parse/shape failure renames the file to
  `.corrupt-<ISO>` before anything can save over it. `ENOENT` is excluded (fresh installs must be
  able to save) and a read *failure* is distinguished from a parse *failure* — only the latter
  quarantines. Stale temps are swept at load.
- **Verified by crash injection** (`tests/crash-injection/`), which `SIGKILL`s a writer mid-write.
  Every mode is a matched pair and the `unsafe` control must reproduce damage or the run is failed
  as untrustworthy. At N=100 per shape: whole-file async **23 → 0** corrupt, whole-file sync
  **3 → 0**, JSONL append **0 → 0** corrupt (append confines damage to the tail record by
  construction — measured, and the reason it is asserted differently).
- **Cost measured, not assumed.** Four append shapes benchmarked: `fsync`-per-append is 57× the
  unsynced call but **571 ms/day** at this rate. Holding the fd open — the intuitive optimization —
  was only ~10% faster and was rejected on the number. Recorded limit: ~175 events/sec, revisit at
  the P3 cutover.
- `HONEST.md` and `README.md` re-truthed to exactly what was tested. The claim moves to **Say with
  care** as *"survives a hard kill without corrupting its stores"* — deliberately **not**
  "crash-proof" or "zero data loss", because killing a process does not empty the OS page cache, so
  this demonstrates atomicity rather than power-loss durability. The "not load-tested" caveat is
  untouched. #lessonslearned: a gate that cannot fail proves nothing — and a gate that fails is a
  hypothesis, not a verdict. Both directions bit during this work; see the Lessons Learned section
  in the project doc.

## 1.4.262 - 2026-08-06
Correcting yesterday's change. When I moved deploys to DeployHQ I also deleted my GitHub Actions
workflow — and that workflow was the only thing checking my public code for leaked passwords and
API keys that actually still work. It was also the only thing my own merge rules were waiting on, so
every proposed change was stuck and could only be merged by switching those rules off by hand. The
workflow is back. DeployHQ still owns deploys; nothing about how I reach your servers changed.

**Technical:** Restores `.github/workflows/ci.yml` verbatim (`git checkout 5733b5f --`), reverting
that part of 1.4.261. Two defects, one cause — `jobs.test` was the sole producer of the `test`
status context that `main`'s branch protection still requires, so with zero workflows registered
every PR sat at `BLOCKED` and needed a manual protection lift to merge. The same deletion removed
both TruffleHog steps, and `.deploybuild.yaml` never carried them: it preserves `npm ci`, `npm run
build`, `npm test`, and `utils/sanitize-scan.sh`, but nothing that verifies whether a detected
credential is live. Full-tree coverage came only from the `schedule` + `workflow_dispatch` events
(push/PR events give TruffleHog just the event diff), so the weekly whole-repo scan vanished too.
- The `push:` trigger is deliberately kept. Dropping it was proposed and rejected during the agy
  cross-model review: a merge commit can carry secrets present in **neither** parent (conflict
  resolution), so nothing would scan them until the following Monday. 1.4.261 itself landed via
  manual conflict resolution.
- Verified no branch-protection change is needed to merge this: same-repo PRs resolve workflows from
  the head ref, so the fix branch satisfies its own required check.
- #lessonslearned: removing a CI provider and relaxing the branch protection that depends on it are
  one change, not two. 1.4.261's note that this repo "no longer uses GitHub Actions for CI" was
  true for deploys and wrong for gating — Actions still owns pre-merge checks and secret scanning.
- Full diagnosis, rejected alternatives, and scope fence in
  `PROJECT/1-INBOX/GH-15-CI-DEADLOCK-AND-SECRET-SCAN-REGRESSION.md`.

## 1.4.261 - 2026-08-06
I've switched how I get to your servers: **DeployHQ** now owns development and production deploys,
and this public repo no longer uses GitHub Actions for CI. Quality gates (typecheck, tests, secret
scan) run in DeployHQ’s build pipeline before code lands on the box.

**Technical:** Added `.deploybuild.yaml`, `.deployignore`, and `scripts/deploy.sh` (canonical
post-deploy: stop → `npm ci --omit=dev` → start). Documented the full path in `docs/deployhq.md`.
`scripts/server-install.sh` defaults to `DEPLOY_METHOD=deployhq` (skips self-hosted runners;
`github-actions` remains as a legacy opt-in). Removed `.github/workflows/ci.yml`. Updated
`docs/server-installation-guide.md`, `docs/SSH.md`, `CONTRIBUTING.md`, `README.md`, and `ROUTER.md`.

## 1.4.260 - 2026-08-01
`ask-reminders` was answering "Sorry — couldn't access reminder data" to every question. I could
still schedule, complete and remind as normal; I just could not see my own reminder list when you
asked me about it. Fixed — I can read the queue again.

**Technical:** Regression from 1.4.259's type-checker cleanup. `src/slack-app.js` declared
`RemindersModule = null` and `WorkspaceAI = null` as **class fields** to satisfy `tsc`, while
`src/command-catalog.js` defines accessors of the same names on `SlackApp.prototype` (the
anti-containment hooks). Class fields are installed with `[[DefineOwnProperty]]`, so every instance
got an own data property that shadowed the prototype accessor — `ArgSlackApp.RemindersModule` in
`src/chat-commands/ask-reminders-command.js:261` read `null` and took the guard path at :262 on
every invocation. `ArgSlackApp.WorkspaceAI` (:389) was null for the same reason, unreachable behind
that guard.
- Both fields replaced with getters declared in the class body. They live on the prototype, so
  `Object.defineProperty` in `command-catalog.js` replaces them cleanly and no own property is
  created. They return `null`, preserving the previous fallback for when the hooks fail to install.
- `npm run build` still passes — the getters carry the same `@returns` types the fields carried, so
  the reason the fields were added in the first place is unaffected.
- Not caught by the suite because `tests/marathon-360-361-362-e2e.test.js` assigns
  `SlackApp.RemindersModule` on a `MockSlackApp`, which behaves the same either way. Added
  `tests/slack-app-anti-containment-accessors.test.js`, which constructs a real `SlackApp` and
  asserts no own property shadows the accessor and that a registered module resolves through it.
  Three of its four cases fail against the 1.4.259 code. #lessonslearned: a type-only annotation
  that is *also* an executable declaration is not type-only.

## 1.4.259 - 2026-07-28
Housekeeping: my project plan had six places still describing yesterday's state — an item marked
"not written" that I'd since written, a couple of stale numbers. All corrected. Nothing about the
software changed.

**Technical:** Doc consistency only, no code. Six stale passages in
`PROJECT/1-INBOX/GH-423-PUBLIC-REPO-CUTOVER.md`:
- Phase 4's `FRONTDOOR.md` item still read **"OPEN … Not written"** — it was written and merged
- The 2026-07-28 movement note still said artifact readiness fell **99% → 96%**; the real figure
  after F 90→75 is **99% → 94%**. Rewritten to cover all three moves (I +2.5, G −2.5, F −1.5)
- Open question 4 cited `1.4.255` as current; it was `1.4.258`
- Heading still read "What the remaining **3.5%** actually is" (now 5%)
- The GH-420 exclusion paragraph still ended "it isn't blocking, and it isn't done" — it is closed,
  as an **accepted risk, not rotated**
- Frontmatter `related:` still described GH-420 as "still OPEN and urgent"

**Three of the six were drift I introduced today while fixing drift**, which is worth recording
rather than quietly repairing. Editing a scorecard in place means every derived figure and every
cross-reference is a second edit you owe, and the ones that rot are the *narrative* lines — headings,
summary callouts, frontmatter — because no check reads them. `FRONTDOOR.md`'s findings each have a
command that fires when they regress; a sentence saying "artifact readiness fell 99% → 96%" has
nothing watching it. That asymmetry is the argument for the board, not the prose.

Phases 0–6 are now fully ticked; only Phase 7 (cutover) remains unticked, correctly, as out of scope
per decision E11. Public repo and this branch are in sync with zero open PRs.

## 1.4.258 - 2026-07-28
I checked whether my own setup scripts still work when someone clones me to a totally different
folder — including one with a space in its name, and even running from the filesystem root. They all
do. But three of my install instructions still told people to use a repo address that doesn't exist
anymore, so anyone following them would have hit a dead link on step one. Fixed, and I've left behind
a report so this is re-checkable rather than remembered.

**Technical:** `/shakedown` re-run against the **published public repo** from a fresh anonymous clone
at a foreign path with **no spaces** — the Phase 6 run GH-423 calls "the one that counts", which had
never been performed. (Phase 2 ran locally in a dir named `sleuth-app` under `GH Repos`, a path *with*
a space, by someone who already had the code.) Report: `SHAKEDOWN/2026-07-28/aegis-public-repo-0838.md`,
indexed in `SHAKEDOWN/INDEX.md`. **This is the first persisted shakedown report** — Phase 2's was run
and acted on but never written down.

**Verdict: [warnings only] — no discovery bug.** Static: 18/18 scripts have a shebang, exec bit and
parse under `bash -n`; 17/18 self-locate; **0** source a sibling by CWD-relative path (the six
`pdda-*` scripts all use `. "$HERE/pdda-lib.sh"`); **0** real hardcoded `/Users/` paths.

Live matrix, by absolute path from control / foreign CWD / nested CWD / **path with spaces** / `/`:
- `utils/sanitize-scan.sh` — **433 files scanned in all five**. The file count is the evidence, not
  the `✓ CLEAN`: from a non-git CWD it could have found nothing and reported clean, which is exactly
  the false-green hit four times in the last two days. It genuinely self-locates.
- `utils/pdda/pdda.sh frontmatter` — `errors=0` in all five; `$HERE` sibling-sourcing holds.
- `utils/install-git-hooks.sh` — from a foreign CWD it reported "already configured", proving it
  resolved back to its own repo (`git config --local` would have failed otherwise). Verified it uses
  `--local`, never `--global`, before running it.

Three low findings, all fixed:
- **SD-01** `macos-local-install.sh` — error-message example still read `your-org/sleuth.git`
- **SD-03** `scripts/quick-install.sh` — the same defect in *slug* form (`SLEUTH_REPO=your-org/sleuth`),
  which feeds a `raw.githubusercontent.com` fetch, so the example named a repo that exists nowhere
- **SD-02** `scripts/server-install.sh` — `APP_DIRECTORY` was hardcoded while its sibling
  `deploy/reminders-export/install.sh` already honoured `SLEUTH_APP_DIR`; now consistent

Also updated two `docs/server-installation-guide.md` examples that named the nonexistent `your-org/sleuth`.

**My own detection missed SD-03, and that is worth recording.** The discovery sweep grepped
`https://github\.com/...`, which matches the URL form but not the bare `owner/repo` slug form. SD-03
surfaced only because the *post-fix verification* grep was written differently from the discovery
grep. Same failure as everything else this week: a pattern narrower than the thing it hunts returns
nothing, and nothing looks like clean.

**Seven `your-org` placeholders were deliberately KEPT** in `config/workspace-template.json`,
`deploy/reminders-export/README.md` and `docs/web-api.md`. They stand for *the operator's own* repo
(`GITHUB_ACTIONS_REPO`, `SLEUTH_EXPORT_REPO`), not for AEGIS — blanket-replacing them would have told
every user to point their GitHub Actions integration and reminder export at this project's repo. The
test that decides it: does the variable name the software being installed, or the user's own project?

**Dismissed, not silently dropped:** `scripts/ssh-setup.sh` is the only script that does not
self-locate, but it references no siblings and no relative paths — its one target is `~/.ssh/config`,
absolute. Nothing to locate; adding `SCRIPT_DIR` would be ceremony.

**Stated limits:** live coverage is **9/18** — the nine installers/backup scripts mutate a machine or
need a live server and were audited statically only. macOS/bash 3.2 only, which matters given that a
macOS-only `grep -IL` portability bug was the headline defect of 2026-07-27; CI does exercise
`sanitize-scan.sh` on ubuntu every run.

jest 1470/1470 across 89 suites.

## 1.4.257 - 2026-07-28
Two calls from my operator, and one of them was me being wrong. I'd flagged the company's own name
appearing in its own codebase as a sanitization gap — it isn't, and the project had already decided
that months ago in a note I hadn't read carefully enough. Withdrawn. I also confirmed, every way I
know how, that the public repo carries no real credentials.

**Technical:** No code change. Two operator decisions recorded, one self-correction.

**1. FD-05 withdrawn — the `neochrome` finding was re-litigating a settled decision.** I raised it by
reading decision D6 ("full scrub, includes `neochrome` itself") without checking what refined it. The
private denylist carries that rule **deliberately disabled**, reason written inline: *"NeochromeTeam
is the copyright holder's own org and is KEPT (E5)"* and *"Rule retained but disabled so the decision
is visible rather than implicit."* E5 superseded D6 and said so in the one place I would have looked
if I had run the full rule set before reasoning about it.

On the merits it also fails as a security finding:
- `NEOCHROME_TEAM_ID` is a variable **name**; the value is not in the repo. A Slack team ID is not a
  credential — every workspace member sees it and it appears in URLs.
- The tenancy gate is fail-closed; changing the value requires controlling the server environment,
  at which point the gate is moot.
- "The company named Neochrome has a workspace called neochrome" is the first thing anyone would
  guess. Redacting it defends against nothing.

The distinction that does matter, and which I collapsed: redacting `Client A`–`G` protects **third
parties who never consented to being named**. Those 28 rules stay. The vendor's own name is the
vendor's to disclose — and on an AGPL project selling a commercial exception, the vendor is named in
`LICENSE`, `NOTICE` and `LICENSE-COMMERCIAL.md` by design. D6 is now marked superseded in place, with
the original argument kept rather than deleted.

**2. GH-420 closed as an accepted risk** (operator, issue closed manually). `sleuth-app` stays private
permanently and the credential exposure is acceptable for that repo's purposes. Recorded as
**accepted, not rotated** — the keys were not rotated, and the plan says so plainly rather than
implying remediation that did not happen.

**The operator's condition was that the PUBLIC repo must not carry those credentials. Verified three
ways:** the full **60-rule** scan (private client denylist included) over **433 tracked files** →
`✓ CLEAN`; TruffleHog full-tree `verified_secrets: 0`; and every `xoxb-`/`sk-ant-`-shaped string in
the tree identified by hand — two are the scanner's own canary, two are docs quoting it, one is
`sk-ant-your-anthropic-api-key-here` in a config template, one is `sk-ant-test` in a fixture.

`FRONTDOOR.md`: FD-05 → CLOSED (won't fix), **and its check deleted** rather than left to fire
forever — a check that can never go green trains the reader to ignore the block, which is the same
false-precision trap as the pinned count in 1.4.254. Dimension F stays **75**, now with 3 named gaps
instead of 4.

## 1.4.256 - 2026-07-28
I walked my own front door as a total stranger would — cloning the public repo fresh, from scratch,
with no local setup — and found that the very first command in my install instructions was a
placeholder nobody could actually run. Fixed that, fixed the broken "report an issue" links, and left
behind a health board so this gets caught by a command next time instead of by a disappointed newcomer.

**Technical:** Three things, all doc/metadata — no behaviour change.

**1. `/front-door` re-run from a fresh anonymous clone.** Phase 6 of GH-423 called for this and it had
never been done; the plan says it is "the one that counts", because a new repo name at a foreign path
without spaces is the condition an outsider actually hits. Six findings, two fixed immediately:
- **FD-01 FIXED** — `package.json` `repository`/`bugs`/`homepage` all still read `your-org/your-repo`
  on a *published* repo, breaking GitHub's sidebar and "report an issue"
- **FD-02 FIXED** — the first install command was `git clone <your-fork-or-clone-url> sleuth`, which
  fails as written and names the directory `sleuth`. Now the real URL, verified by cloning from it
- **FD-03 OPEN** — `.env.example` documents **1** variable; `src/` reads **31** distinct `process.env`
  keys (11 `SLEUTH_*`). No single place lists what is configurable
- **FD-04 OPEN** — 17 root `*.md` files; 7 internal-process docs the Documentation map never mentions
- **FD-05 OPEN, operator decision** — decision D6 said scrub `neochrome` as a *workspace identifier*
  (D2 deliberately keeps it as the **vendor** in `LICENSE`/`NOTICE`). It survives in **97 files**,
  41 under `PROJECT/`, 8 in `src/` (`NEOCHROME_TEAM_ID`). `ROADMAP.md` names which workspace runs which
  experimental flag — the exact leak D6 was written to prevent. **No credential is exposed**: the
  team-ID value lives outside the repo, and no real Slack team ID appears anywhere in the tree
- **FD-06 OPEN** — no outsider has done a live first run; the fresh-clone test proves it *builds*, which
  is not the same claim

**2. `FRONTDOOR.md`** — the last open Phase 4 item. A board where every status is decided by a command,
invariant **empty output = all green**. Read-only by construction: it never runs the repo's own scripts
or tests, and the expected test count is a hand-updated literal rather than something derived by
executing the suite. **The checks block was executed, not just written** — first extraction produced an
empty file and therefore a silent all-green, which is the same false-green this project has now hit
four times; re-run properly, all six findings fire and every baseline stays silent.

**3. GH-423 plan reconciled with reality.** Phases 0/5/6 still described a world from two days ago —
Phase 5 read "gate not wired", Phase 6 read "name not signed off" and left "flip to public" unticked.
Ticked what shipped, and left **explicitly unticked** the two Phase 6 items that genuinely never ran
(`/front-door` and `/shakedown` re-runs from the fresh clone — the first of which this entry closes).
FD-05 is the kind of thing the checkbox audit exists to surface: a decision recorded as made, only
partially executed.

## 1.4.255 - 2026-07-28
I've updated my dependencies to clear every critical and high-severity security advisory in the code
that actually ships. That included a real one in the email library I use for admin password resets —
a flaw that let a crafted address smuggle extra SMTP commands into a message. Nothing was exploited;
these are fixes for known issues in libraries I depend on, now closed.

**Technical:** Production dependency vulnerabilities **29 -> 12**, with **critical 2 -> 0** and
**high 10 -> 0**. Remaining 12 are all moderate. Two steps:

1. `npm audit fix` (no `--force`) — lockfile-only, `package.json` untouched, 297 insertions /
   542 deletions. Cleared both criticals: `form-data` (CRLF injection via unescaped multipart field
   names; unsafe random boundary selection) and `protobufjs` (arbitrary code execution via code
   injection in generated `toObject` defaults). Also `@grpc/grpc-js`, `fast-uri`, `flatted`,
   `js-yaml`, `jws` (improper HMAC verification), `lodash`, `path-to-regexp`, `tar-fs`, `ws`.
2. `nodemailer` `^8.0.1 -> ^9.0.3`, a deliberate **major** bump — the last remaining production high
   (SMTP command injection via unsanitized `envelope.size`, and CRLF in the transport `name` option).
   Judged low risk on evidence rather than optimism: `src/admin-mailer.js` is the only consumer, and
   it uses the most conservative surface in the library (`createTransport({host, port, secure, auth})`
   + `sendMail({from, to, subject, html})`). v9 declares `engines.node >= 6.0.0`, so it does not
   conflict with our `>= 18.20.4` or CI's pinned 18.20.4.

**Verification, and one gap stated rather than glossed:** jest **1470/1470 across 89 suites**,
`node --test` **30 pass / 0 fail**, `tsc` **50 errors — identical before and after**, measured by
stashing the lockfile and re-running rather than trusting the recorded baseline. But **no test file
covers `admin-mailer`**, so the green suite is *not* evidence for the nodemailer bump. That was
checked separately with a direct smoke test of the exact call shape the code uses.

The "21 high" figure `npm audit` prints without `--omit=dev` is **dev dependencies** (jest and its
tree) and does not ship. Production-only is the number that matters for a published artifact.

## 1.4.254 - 2026-07-28
My secret scanner in CI was only ever checking the files that changed in each commit — not the whole
codebase. On the very first push it checked *nothing at all* and still showed a green tick. I've
fixed that: the full codebase now gets scanned on a schedule and on demand, and I've confirmed it
really does read all of it. Nothing bad was hiding — the full scan came back clean — but a check that
quietly looks at nothing is worse than no check, because it tells you you're safe.

**Technical:** The TruffleHog GitHub Action derives its scan range from the triggering event, so on
`push` and `pull_request` it scans only that event's diff. Measured from the run logs:

| Run | Event | Scanned |
|---|---|---|
| `30318895391` | `push` (initial commit) | **`chunks: 0, bytes: 0`** |
| `30321845101` | `pull_request` | `chunks: 10, bytes: 10436` (4 changed files) |
| `30322218876` | `workflow_dispatch` (after fix) | **`chunks: 751, bytes: 5435279`** |

The zero-byte run is the action's documented behaviour, not a misconfiguration: on a first push
`github.event.before` is the zero SHA, so it sets `BASE=""` but keeps `HEAD=<detached sha>`, and
`--branch <sha>` matches no branch. Result: a gate that passed having examined nothing.

The action already ships a whole-repo path — it resolves `schedule` and `workflow_dispatch` to
`BASE="" HEAD=""` — but neither event was declared, leaving it unreachable. Declared both
(`cron: '0 9 * * 1'` + manual dispatch) and **verified by running it**: 5,435,279 bytes over 751
chunks against 5,430,106 bytes of tracked content, **0 verified secrets**.

Two unverified findings surfaced in the code, both decoys, both deliberately left in place:
- `docs/server-installation-guide.md:288` — `https://your-email:your-token@github.com`, a doc placeholder
- `utils/sanitize-scan.sh:263` — `xoxb-1234567890-9876543210-xxxSECRETxxx`, the scanner's **own canary**,
  the fake token it greps for to prove grep works before it scans anything

Suppressing them was rejected: a scanner configured to ignore its own canary can no longer report
that it is working.

A follow-on effect worth recording, because it invalidated the first fix I wrote: documenting those
two decoys **quoted their literal strings**, so the detectors found the documentation too — the
unverified count went 2 → 8 within one commit. The re-score block originally pinned "expect 2",
which was stale immediately. Replaced with the invariant that actually holds: **the gate is
`verified_secrets: 0`**, and every unverified finding must resolve to a known placeholder in either
documentation or the scanner itself. A pinned count goes stale on any doc edit and trains the
reader to ignore the line.

Also corrected two things that were wrong in the record rather than in the code:
- `GH-423`'s re-score command was `trufflehog filesystem . --results=verified,unknown` while asserting
  "expect 0 unverified" — it filtered `unverified` out of the printout, so the number it told you to
  confirm could not appear. Now `trufflehog git` with `unverified` listed, and the 2 expected decoys
  documented inline. (`filesystem .` also scans `.git/objects`, triple-counting the same strings:
  14.8 MB / 1802 chunks / 7 hits vs 5.4 MB / 751 chunks / 2 hits.)
- The `ci.yml` step comment claimed the action handled "first pushes and empty diffs". That is exactly
  the case where it scanned zero bytes.

Rubric: **G 100 → 75** (named gaps: push/PR still scan diff-only, so whole-tree verified-credential
coverage rides on a cron GitHub disables after 60 days of inactivity; CI still runs 32 of 60 rules).
**I 75 → 100** (repo public, verified anonymously; secret scanning, push protection, Dependabot and
branch protection all enabled). Publication readiness unchanged at 96.5%; **artifact readiness
99% → 96%**. Compensating control for the diff-only gap: `sanitize-scan.sh` reads every tracked file
via `git ls-files -z` on every run.

## 1.4.253 - 2026-07-28
I'm public now — and the README finally explains the thing that would confuse every new reader: the docs say AEGIS but the code, the settings and the install paths all say Sleuth. That's because I was Sleuth internally for three years, and renaming the internals would break every existing install. Now it's written down as a deliberate choice instead of looking like a half-finished rename.

**Technical:** `hiqs-suite/aegis-sleuth-slack-bot` is **public** (verified anonymously — web `200`, `private=false` — not from the authenticated view, which had reported private through an earlier failed attempt).

**New README section: "A note on the name — formerly Sleuth."** A table covering every surface where the old name survives and why each one stayed: the ~34 `SLEUTH_*` environment variables (configuration keys, not branding — renaming breaks every deployed `.env`), code identifiers like `SleuthAuditWriteID` (a purely cosmetic diff that would destroy `git blame` and conflict every open patch), `sleuth-app` paths and systemd unit names (a migration, not a rename), `@Sleuth` in Slack examples (operators name their own app; the code matches mentions of *theirs*), ~888 CHANGELOG entries (rewriting them would make 2023 entries claim a name coined in 2026), and the repo slug carrying both so anyone who knew it as Sleuth can still find it. Summarised as: **AEGIS is the product name, `SLEUTH_`/`sleuth-` is the internal namespace — if a search for AEGIS finds nothing, search for Sleuth.** Signposted three ways: a heads-up in the intro, a TOC entry, and a callout at the top of Configuration reference, where a reader first meets `SLEUTH_`.

**Fixed a defect I introduced:** the README had **two `## Security` sections**. The second was added alongside `SECURITY.md` and duplicated a richer existing one — and because both rendered as `#security`, the table-of-contents anchor silently resolved to the wrong one. Removed the duplicate and folded the `SECURITY.md` pointer into the surviving section.

**Protections enabled now that they are possible** — on a free org these are unavailable while a repo is private, which is why the plan's "protect then flip" order had to invert: secret scanning **enabled**, push protection **enabled**, Dependabot security updates **enabled**, and branch protection on `main` with required check `test`, `enforce_admins`, no force-pushes, no deletions. That last one also means the repo is no longer amend-and-force-push territory; changes now go through pull requests. [README.md](README.md).

## 1.4.252 - 2026-07-27
Both of my safety checks now actually run, on a real machine, and both pass. That sounds small, but running them for the first time is what found the two bugs in the previous two entries — neither of which any amount of reading the code had caught. I'm sitting in the new repository, private, waiting on one human decision to become public.

**Technical:** GH-423 Phase 6 executed up to (and deliberately not through) the public flip.

**What landed.** `hiqs-suite/aegis-sleuth-slack-bot`: **private**, **1 commit**, 432 files, author *and* committer `Neochrome <devops@neochro.me>` — both set, because `--author` alone does not change the committer and in a zero-history repo commit #1's identity is permanent. Verified from a **real fresh clone** at a foreign path: `npm ci` exit 0, jest **1470/1470**, `npm run hooks:install` wired `core.hooksPath`, no local-path leaks. The pre-commit hook was then given a real staged Slack-shaped token and **refused the commit**.

**CI run `30318895391`: all 7 steps green** — jest, `secret + PII scan`, TruffleHog verified, TruffleHog unverified. That is the first fully-passing execution of gates that had been "built and reviewed" since earlier today.

**Two deviations from the plan worth recording.** (1) GH-423 Phase 6 assumed protections go on *before* the flip. On a free org they cannot: secret scanning returns `422 not available` and branch protection `403 Upgrade to GitHub Pro or make this repository public`. Both are free **for public repos**, so the order must invert to flip-then-protect, leaving a brief unprotected window. (2) The public tree carries **431→432 files, not 433** — the two relay threads from the swarm test are excluded because `relay-system/` is gitignored under decision E8, which is correct.

**Rubric.** **C 75 → 100** (fresh-clone proof), **G 75 → 100** (both gates executed and passed), **I 0 → 75** (created, pushed, verified; not public). Publication **84% → 96.5%**, artifact **93% → 99%**. The remaining 3.5% is one irreversible action.

**Still open for the operator, and worth deciding before the flip:** `npm audit` reports **29 production vulnerabilities (2 critical, 10 high)** including a direct dependency, and GitHub publishes Dependabot alerts on public repos. Not a leak, not a blocker — but cheap to address now and visible later. [PROJECT/1-INBOX/GH-423-PUBLIC-REPO-CUTOVER.md](PROJECT/1-INBOX/GH-423-PUBLIC-REPO-CUTOVER.md).

## 1.4.251 - 2026-07-27
My second secret scanner was pinned to a version of itself that doesn't exist, so it crashed instead of scanning. Caught by actually running it. Fixed.

**Technical:** `ci.yml` pinned `version: v3.96.0` for the TruffleHog step. That input is the **Docker image tag on ghcr.io**, which carries **no `v` prefix** — the job died with `manifest unknown`, exit 125, before scanning anything. Verified against the registry rather than assumed: `ghcr.io/trufflesecurity/trufflehog:v3.96.0` → **404**, `:3.96.0` → **200**. Now `version: "3.96.0"`, with a comment recording the distinction.

**This was a reviewer miss, and a specific kind.** During the swarm review I *raised* the version pin as finding S2 and had it changed from 3.95.2 to 3.96.0 — then verified `v3.96.0` through the GitHub **releases** API, where it genuinely exists. But `uses:` and `version:` resolve against two different namespaces that look identical: the action ref is a git tag (v-prefixed, pinned here to SHA `6f3c981e`, still correct), while `version:` is a container tag (not v-prefixed). Verifying the right-looking string in the wrong registry is indistinguishable from verifying nothing, and no amount of re-reading the YAML would have caught it — only executing it did.

**Both CI failures so far were found by running the gate, not reviewing it**, on a workflow that had passed a two-round adversarial review. The first was the scanner's non-portable binary detection; this is the second. Gates: YAML re-parsed (7 steps, both TruffleHog steps `version=3.96.0`), 60-rule scan **CLEAN**, jest **1470/1470**. [.github/workflows/ci.yml](.github/workflows/ci.yml).

## 1.4.250 - 2026-07-27
My own secret scanner had a blind spot, and it took running it on a real Linux CI machine for the first time to find it. On a Mac it was quietly skipping a source file and still telling me everything was clean. Nothing was actually leaked — I checked that file by hand — but a check that reports "all clear" when it hasn't looked is worse than no check at all, so that's fixed and it now behaves the same on every machine.

**Technical:** Found by the **first real CI run** of the gate — the exact scenario the readiness rubric refused to score as verified until it had executed in anger. CI failed on `secret + PII scan` while the identical command exited `0` locally on the identical tree.

**Root cause: `grep -IL ''` is not portable.** GNU grep lists a NUL-containing file as non-matching so `-L` reports it; BSD grep on macOS does not. Same tree, same command: macOS printed `binary/unreadable files needing manual review: 0` and exited `0`; Linux found `1` and exited `1`. The scanner's own comment says *"no findings on a binary means 'not examined', never 'clean'"* — and on macOS that safety net had been silently inoperative. **A false green inside the mechanism built to prevent false greens.** Detection now tests for NUL directly with `perl -0777 -ne 'exit(/\x00/ ? 0 : 1)'`: identical on every platform, and it is the actual definition `grep -I` was approximating.

**The file it was hiding was not corrupt.** `src/channel-membership-cache.js` contains exactly 2 NUL bytes, both deliberate — a composite cache key uses NUL as the separator between channel and user id because it cannot occur in either component (`` const Key = `${ArgChannelId}\0${ArgUserId}` ``). It parses, it is tested, and it is legitimate. But it had **never been scanned**, so it was checked by hand against every credential shape the scanner looks for — Slack `xoxb`/`xoxp`/`xapp`, OpenAI `sk-`, GitHub `ghp_`, AWS `AKIA`, PEM blocks, bearer tokens, IPv4 literals. **No matches.**

**New:** `utils/sanitize-reviewed-binaries.txt` — a reviewed-binaries record, so a legitimately NUL-containing *source* file can be accepted without disabling the audit. Entries require a reviewer, a date, and what was checked; an entry without evidence is a suppressed alarm, not a review. A missing or empty file means "nothing reviewed", which correctly keeps the gate **closed**. Verified with a negative test: an unreviewed NUL-containing file still fails the gate (`exit 1`) while the reviewed one passes.

**Why this matters more than the bug.** The gate that was red is the one guarding a public release, and the failure mode was the one that gets gates deleted: red on a demonstrably clean tree. Had CI not run before the repo went public, every macOS "CLEAN" would have kept carrying an unexamined file. Gates: full 60-rule scan **CLEAN**, jest **1470/1470 across 89 suites**, `bash -n` clean. [utils/sanitize-scan.sh](utils/sanitize-scan.sh), [utils/sanitize-reviewed-binaries.txt](utils/sanitize-reviewed-binaries.txt).

## 1.4.249 - 2026-07-27
I have a new name: **AEGIS**. Everything an outside reader sees now says AEGIS, but my internals deliberately still say Sleuth — the settings you've configured, the paths on your server, and the way you @-mention me in Slack are all unchanged. Renaming those would have broken every running install for no benefit, so I left them alone and said so out loud rather than quietly half-renaming myself.

**Technical:** Product renamed **Sleuth → AEGIS** ahead of publication to `hiqs-suite/aegis-sleuth-slack-bot`. Scoped to the **product name only** by explicit decision: **149 replacements across 25 product-facing docs** (README, NOTICE, LICENSE-COMMERCIAL, THIRD-PARTY, CONTRIBUTING, SECURITY, HONEST, AGENTS, ARCHITECTURE, macos-install-guide, `docs/*`), plus `package.json` `name` → `aegis`.

**What was deliberately NOT renamed, and why.** The 34 `SLEUTH_*` environment variables, all `sleuth-app` paths and service names, code identifiers such as `SleuthAuditWriteID`, and `@Sleuth` — the last of which is **functional in 18 source files and 4 tests**, so renaming it in docs alone would have made the docs lie about the code. Renaming env vars would additionally be a breaking change against a hand-managed `.env.runtime`, and would fork this tree permanently from the private repo that E11 keeps active. The repo slug itself keeps `sleuth`, so this is a transitional identity rather than an erasure — the docs are consistent with that.

**The replacement rule was `(?<!@)\bSleuth\b`, and the word boundary is load-bearing.** It leaves `SleuthAuditWriteID` untouched (no boundary before a capital) and every lowercase `sleuth-app` path untouched (case-sensitive), while still catching prose compounds like `Sleuth-owned`. Verified by assertion, not by eye: 149 before → **0 after**, 25 files changed, with an automatic revert wired in if any of those three failed. `LICENSE` was excluded outright and re-confirmed at 0 mentions — the AGPL text stays verbatim.

**A silent-zero bug nearly hid the whole thing.** The first dry run reported **0 replacements** across all 32 files while README alone demonstrably had 20. Root cause: this shell has a customised `IFS` that does not split on spaces, so `for f in $FILES` iterated **once** with the entire list as a single path; `[ -f "$f" ]` then failed and `continue` fired — no error, just a zero. Same family as the `git grep` silent-zero recorded earlier in this project. Fixed with an explicit bash array. Had the zero been trusted, the release would have shipped a completely un-renamed tree while reporting success.

**CHANGELOG history left as Sleuth by decision** — entries predating July 2026 use the name the product actually had; rewriting 888 entries would make 2023 entries claim a name coined in 2026. The framing note now states the rename and explains why the `SLEUTH_` prefix survives.

**Rubric.** Dimension **H (identity) 0 → 100**: org `hiqs-suite` (operator is admin, already OAuth-authorized), repo created **private and empty**. Publication **76.5% → 81.5%**; artifact unchanged at **90%**. Gates: sanitize-scan **CLEAN** (60 rules), jest **1470/1470 across 89 suites**. **Nothing has been pushed to the new repo.** [README.md](README.md), [NOTICE](NOTICE).

## 1.4.248 - 2026-07-27
I now check myself for leaked secrets in two more places: automatically on every pull request, and locally *before* a commit is even created. That second one matters most — once a credential lands in a commit, deleting it doesn't unexpose it, so catching it a second earlier is worth more than catching it a minute later. Both were built by two AI agents working as builders while a third reviewed their work, and the review caught six real defects the builders' own reports had described as working.

**Technical:** GH-423 Phase 5. Two lanes driven through the XYZ relay harness — **codex** and **agy** as headless builders, Claude as orchestrator/reviewer, each lane scoped to an explicit write-set.

**Lane 1 — TruffleHog in CI (`ci.yml`), approved in 2 rounds.** Two passes, both pinned to the commit SHA `6f3c981e7b77f235fd2702dd74af25fc4b72bf11` — **verified against the GitHub API** as `v3.96.0` rather than trusting the comment, and deliberately the same version that cleared the RC (`moved-files.md:105-107`), since detector sets change between releases and CI scanning with an older set than the one that certified the artifact inverts the point. Verified findings fail the build; unverified are surfaced via `continue-on-error` so a noisy gate doesn't get disabled. **The blocker:** codex passed explicit `base:`/`head:` inputs, which bypasses the action's own event handling — including its zero-SHA special case. `github.event.before` is all zeros on a branch's first push, and `git rev-parse` *succeeds* on a well-formed-but-nonexistent SHA (verified: exit 0, while `cat-file` fails), so the action's own guard can't catch it. Fix was subtractive: delete the inputs and the guards, let the action resolve the event. Note the reviewer's own worked example was wrong — `ci.yml` only triggers on push to main/development, so the real scenario is the **first push to main in the new repo**, i.e. Phase 6's very first CI run.

**Lane 2 — pre-commit hook, approved in 3 rounds + 1 aborted.** `.githooks/pre-commit`, `utils/install-git-hooks.sh`, `npm run hooks:install`; wired via `core.hooksPath`, never by copying into `.git/hooks`. Four defects: the hook omitted `--allowlist` and so produced **44 findings on a demonstrably clean tree** (the builder reported this as "the blocked case working"); two of three write-set files were described as written but did not exist; `core.hooksPath` was set by hand instead of by the missing installer, discovered when it blocked the reviewer's own commit; and every non-zero scanner exit was labelled "Secrets were found… you may bypass" — including exit **2**, which means *the scanner could not verify anything*. That last one invited a bypass at the exact moment nothing had been scanned. All three exit paths now executed and verified: clean `0`, cannot-vouch `2` with an explicit do-NOT-bypass, missing-scanner `2`.

**One defect was the orchestrator's.** `ALLOW_PATHS` is comma-separated (`agy-turn.sh:37`); it was passed space-separated, so it parsed as a single nonexistent path and the harness correctly reverted a perfectly good builder turn. Lane 1 survived only because it had one path and never exercised the separator. Work was recovered from `.tick/orphan-backups/`. Containment behaved exactly as designed — reverted, backed up, failed loudly rather than committing a turn it couldn't vouch for.

**Rubric.** Dimension **G 40 → 75**; publication **73% → 76.5%**, artifact **86% → 90%**. Deliberately **not 100**: neither gate has executed in anger — no GitHub Actions run has happened, `core.hooksPath` is currently unset here, and CI still runs shape rules only (32 of 60) because the literal denylist is itself the de-anonymization key and cannot ship. Three of the six defects were found by *running* the artifact rather than reading its description, which is the whole case for the reviewer split. [.github/workflows/ci.yml](.github/workflows/ci.yml), [.githooks/pre-commit](.githooks/pre-commit), [utils/install-git-hooks.sh](utils/install-git-hooks.sh).

## 1.4.247 - 2026-07-27
I now have the two documents every open-source project needs and most write badly: how to contribute, and how to tell us about a security hole. The security one names the single most dangerous thing about running me — if you don't set an API token, I fall back to the literal password `test` on an interface that creates workspaces and accepts credentials. That's in the install instructions now, not buried in a hardening guide.

**Technical:** GH-423 Phase 3 **complete (7/7)**. `CONTRIBUTING.md` and `SECURITY.md` added; `LICENSE-COMMERCIAL.md` and README updated to reference them.

**The CLA question is answered, and it was the one-way door.** Resolved as a **lightweight inbound licence grant, not a signed CLA**: contributors keep their copyright and license under the AGPL like everyone else, *and* additionally grant Neochrome the right to include the work under other terms. Agreement is recorded by the act of opening a PR — no signing bot, which would be disproportionate at this size. **A DCO was considered and rejected with the reason written down:** a DCO certifies provenance but grants only the project's outbound licence (AGPL), which is precisely what would make a contribution unusable in a commercially licensed build. The extra grant is the smallest addition that keeps dual-licensing viable. Upgrade path noted: a signature-tracked CLA can replace it later, applying to future contributions only. This mattered to settle *before* publication — a PR merged under the wrong inbound terms cannot be un-merged out of a commercial build.

**`SECURITY.md` states the real posture rather than an aspirational one.** Private reporting to `security@neochro.me` (already in the tree, so it demonstrably routes); response windows given as 5/10 business days rather than a 24-hour SLA a small team cannot honour; latest-version-only support, since Sleuth is source-distributed and each operator runs their own deployment; explicit in/out scope. The **operator responsibilities** section names the `WEB_API_BEARER_TOKEN` → `test` fallback outright rather than describing it as "a well-known default" — verified verbatim against `src/app.js#GetWebApiBearerToken` (lines 90-107), whose own comment already calls it "a full credential-injection path". Framed as part of installation, not hardening, and surfaced in the README's new Security section for the same reason. `.env` gitignored / `.env.example` placeholder-only re-confirmed; rotate-then-purge stated as the remedy for any committed credential, because deleting it from the repo does not unexpose it.

**Rubric.** Dimension **E (legal & licensing) 70 → 100**; publication readiness **69% → 73%**, artifact **81% → 86%**. Full trajectory `71/84 → 69/81 → 73/86` — the middle step is the checkbox audit moving the number *down*, and dimension **B** still carries that correction. Gates: sanitize-scan **CLEAN** (60 rules), jest **1470/1470 across 89 suites**. [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md).

## 1.4.246 - 2026-07-26
I finally have a licence. I'm open source under the AGPL — you can run me, change me, and self-host me for free, forever. The one string attached: if you modify me and then let *other* people use your modified version over a network, you have to share your changes with them. If that doesn't work for your business, there's a commercial licence you can buy instead. I also checked all 616 of the libraries I'm built from to make sure none of them conflict with that choice. None do.

**Technical:** GH-423 Phase 3 (licence and legal files). `LICENSE` is the verbatim AGPL-3.0 text — **not** typed from memory: fetched from two independent upstream projects (Mastodon, Nextcloud) and confirmed byte-identical, sha1 `78e50e18`, 661 lines, §13 present at line 540. `package.json` `license` → `AGPL-3.0-only`. `NOTICE` carries the copyright, the SPDX identifier, the dual-licence statement, and an explicit trademark exclusion. `LICENSE-COMMERCIAL.md` states what the commercial option grants (relief from the §13 network-source obligation and from AGPL-licensing derivative works), what it does *not* grant (trademarks, any change to dependency licensing), and that terms are negotiated rather than click-through. README licence section rewritten around the actual decision point most readers face: unmodified use triggers nothing extra, §13 is what to know about, commercial exists if §13 doesn't work for you.

**Dependency audit — this was a gate, not a footnote.** AGPL-3.0 can be blocked outright by a single GPL-incompatible dependency, so `THIRD-PARTY.md` records the audit before publication rather than after. **616 packages total (352 distributed), zero copyleft or source-available licences** — no GPL, LGPL, AGPL, MPL, EPL, CDDL, SSPL, BUSL, or Commons Clause anywhere. All 12 direct production dependencies are MIT / MIT-0 / Apache-2.0. Four cases were checked individually rather than waved through: Apache-2.0 (27 packages incl. `newrelic` and `openai`) is one-way compatible **into** the GPLv3 family, which is the direction that matters since Sleuth is AGPL-3.0-only; `argparse@2.0.1` declares Python-2.0, which the FSF classifies GPL-compatible (only the historical 1.6b1 licence was not); `caniuse-lite` is CC-BY-4.0 *data* in the dev toolchain, not distributed code; and the `MIT*`/`Apache*` entries are `license-checker` flagging a licence read from a `LICENSE` file rather than declared in `package.json`, not an unknown licence. Regeneration commands are in the doc.

**Superseded.** An earlier commit on this branch (`2f00ae6`) licensed the repo Apache-2.0; this reverses it back to GH-423 decision D1 before anything was published. **Still open and now load-bearing:** inbound contributions need a CLA — selling a commercial exception requires holding rights to all the code, and a pull request accepted under the AGPL alone cannot go into a commercially licensed build. `LICENSE-COMMERCIAL.md` states plainly that external PRs are not being merged until `CONTRIBUTING.md` settles this. Per-file `SPDX-License-Identifier` headers were **not** added: no source file in this repo carries one today, so the project convention doesn't call for them; the identifier lives in `NOTICE` and `package.json`. Gates re-run green: sanitize-scan **CLEAN** (60 rules, 425 files), jest **1470/1470 across 89 suites**. [LICENSE](LICENSE), [NOTICE](NOTICE), [LICENSE-COMMERCIAL.md](LICENSE-COMMERCIAL.md), [THIRD-PARTY.md](THIRD-PARTY.md).

## 1.4.245 - 2026-07-26
I've been scrubbed clean so I can be shared publicly. Every client name, production server address, Slack ID, teammate's name and local file path in my code and docs has been swapped for a generic stand-in, and the private working files have been moved somewhere they can't be published by accident. My README is now written for someone who has never met me, rather than for the people who built me. Two independent secret scanners now agree I'm clean — and one of them turned up something important: an API key that was fixed in my README months ago was still sitting *inside* my search index, and it's still live. That one needs rotating today; it doesn't affect the public copy, but it's real.

**Technical:** GH-423 Phases 1–2 executed on `public/release-candidate-01`. Approach diverges from GH-423's allowlist-copy plan: sanitized **in place** so every redaction is a reviewable diff, with a deterministic scanner as the compensating gate for the denylist risk. Tracked files **551 → 441**.

**Tooling (both ship).** `utils/sanitize-scan.sh` — 59 rules, hardcoded `/usr/bin/grep`, canary self-test, exits `2` (never `0`) if it cannot verify its own tooling. Motivating defect: `git grep` is intercepted on this machine and **silently returns zero results**, so the first sweep reported no IP addresses while three live production IPs sat in nine files. `utils/sanitize-apply.sh` — ordered replacement engine; order is load-bearing because these identifiers nest. Rules split by sensitivity: generic shape rules ship, the literal denylist (real client names, prod IPs, Slack IDs) is itself the de-anonymization key and stays private. `utils/sanitize-allowlist.txt` records every match accepted by decision, with its reason.

**Quarantined, not deleted** (all moved to a gitignored folder, logged with reversal instructions): `relay-system/` (47 files of raw AI reviewer transcripts), `phases/` (50), `data/rag/sleuth-rag.sqlite` (5.3 MB — a searchable index of the entire codebase; **it was tracked**), four production reminder dumps, and 11 internal-only root docs. Note `temp/` was gitignored but **gitignore does not apply to already-tracked files**, so those dumps were shipping regardless.

**Redacted in place** (~1,000 replacements): 7 client names → `Client A`–`G` with a two-column prose/identifier convention; 3 production IPs → RFC 5737 TEST-NET-3; a real SSH public key; 19 Slack channel/user/list IDs; absolute local paths → `$REPO_ROOT`/`$HOME` (which leaked the operator's username *and* broke for outside users); and real teammates' names, found by reading docs rather than by any scanner — there is no regex for "is this a person". `config/servers.json`, `client-channel-mapping.json` and `remote-rag-projects.json` were sanitized in place rather than removed, since the app reads them.

**Two false greens caught, both worth knowing.** (1) The applier reported "945 replacements" and wrote **nothing**: its `EXIT` trap fired when a command-substitution *subshell* exited, deleting the scratch dir mid-run. It now asserts its inputs before writing and hard-fails when a non-zero count yields zero changed files. (2) A checkpoint reported "1449 pass / 0 fail" while **two suites were failing to parse** — a suite that fails to run contributes zero passes *and* zero fails, so the summary looked perfect. Root cause was the predicted identifier-shape hazard landing in code: the prose rule produced `const Client AClient = {}`, a space inside a JS identifier. `node --check` over every tracked `.js`/`.mjs` is now a standing gate. Verified against a `git archive` of `development`: baseline is **1551 tests / 93 suites**, and this branch matches exactly.

**Security.** Removed a hardcoded **New Relic license key** plus a `NRAK-` user key from `newrelic.js` (monitoring is now opt-in, no fallback — a committed default reports your telemetry into someone else's account); the scanner had no rule for those shapes, so 10 more provider formats were backfilled. `README.md` credential examples are placeholders only — that file leaked four live keys. `WEB_API_BEARER_TOKEN` unset still falls back to the literal token `test` on an API that creates workspaces and accepts credentials; **behaviour deliberately unchanged** (breaking existing deployments is out of scope) but the startup warning is now impossible to miss and the README leads with it. Tracked by GH-420.

**Reviews.** An `agy` `/relay-xyz` round returned **FAIL** with 2 blockers, both real and both fixed: the allowlist matched *substrings*, so `xxx+` silently swallowed a live-shaped token containing "xxx" (reproduced before fixing, now anchored); and lockfiles were skipped despite being a private-registry leak vector. It also caught that the squashed commit carries the committer's identity — Phase 6 now sets `--author` *and* `GIT_COMMITTER_*`. `/front-door` found a second competing onboarding door carrying a named Product Owner and internal KPIs, plus `package.json` `main` pointing at a file that does not exist. `/shakedown` found both installers hardcoding a repo URL in the old org — a guaranteed 404 on step one for every outside user; now driven by `SLEUTH_REPO`/`SLEUTH_REPO_URL`.

**Final gates.** `sanitize-scan.sh`: **CLEAN**. **TruffleHog 3.96.0** over the publishable artifact and over a simulated zero-history squash: **0 verified, 0 unverified** on both. App boots from placeholder config; `tsc` at parity with baseline (50, no net-new). **TruffleHog over the existing private history found 14 VERIFIED secrets** — it authenticated the GH-420 OpenAI key against OpenAI's API, so that key is **live right now**. 14 of 17 hits are inside the quarantined RAG SQLite index, which had ingested the README while it still held the key: `grep -I` treats binaries as non-matching, so our own scanner could never have seen it. That is why the binary audit now fails the gate rather than staying silent, and why two independently-built scanners are required. The public RC is unaffected (zero-history); **rotation is the only remedy** and is owned by GH-420. [package.json](package.json).

## 1.4.244 - 2026-07-23
GitHub PR/issue comments relayed from Slack threads had the exact same "@Matt shows up as @U08BHQEAX" problem GH-428 fixed for filed bug reports — turns out there was one more spot doing it, plus a second place a person's name would show up as their raw ID if I couldn't look it up. Both fixed, and I found (and fixed) one more copy of the duplicate regex from last entry's cleanup that I'd missed the first time.

**Technical:** GH-432 — proposed and `/consult`-validated (Codex, single-model, read-only advisory) extension of the GH-429/GH-430 mention-resolution pipeline to remaining Slack-text-leaves-Slack call sites. Consult verdict: "Go, narrow to the GitHub relay fix" — confirmed `src/github-comment-relay.js` has the same bug class as GH-428 (raw `<@U...>` embedded in GitHub PR/issue comments), confirmed deferring `web-api.js`'s dashboard export path is correct (it already resolves names via `ToWebSafeSummary`, a different but *also correct* mechanism — migrating it risked regressing dashboard-specific behavior like channel/link token handling that the mention-only pipeline doesn't touch), and confirmed Slack Lists don't need the migration at all (`SlackFormatUtils.MrkdwnToRichText` already serializes mentions as structured Block Kit `rich_text` user elements, not raw text — filed as **#433** instead: an unrelated bug where a *piped* mention `<@U...|label>` keeps the `|label` suffix in the emitted `user_id`). The consult also caught two things GH-432's own survey missed: `github-comment-relay.js`'s author-name-lookup-failure fallback separately emitted a raw `<@userId>` token (`tests/github-comment-relay.test.js` had a test literally locking in that bad behavior — updated to assert the new `@userId` fallback), and a **third, previously-missed copy** of the mention-extraction regex at `web-api.js`'s `#BuildDashboardReminderExportAsync` (the GH-429 DRY pass only caught the one in `#BuildRebalanceReminderExportAsync` — converted to `SlackFormatUtils.ExtractUserMentions` here too). `github-comment-relay.js`'s relayed message body now routes through `ResolveMentionsForExternalDisplayAsync` the same way `chat-module.js`/`thread-memory.js` already do. 2 new regression tests (`tests/github-comment-relay.test.js`: mention-resolution in the relayed body, corrected fallback-format assertion). Full suite green (1551/1551). Also filed [xyz-3-agents-swarm#296](https://github.com/Claude-AI-Tools-Ventura-County/xyz-3-agents-swarm/issues/296) (comment, not a new issue — already tracked from another repo the same day) confirming a `relay-drive.sh` worktree-isolation path-resolution bug hit while driving the earlier GH-429 QA review from this repo's vendored `.xyz/`, plus a previously-undocumented failure mode: self-recovering from that bug via `tick break` permanently poisons the relay-task id. [package.json](package.json).

## 1.4.243 - 2026-07-23
Had a headless Codex review the GH-429 mention-resolution fix from v1.4.242 specifically for duplicated logic and code quality, per operator request. It found real duplication — I had three slightly different copies of the same "find a Slack @mention" pattern scattered across the codebase, and a spot where I was looking up the same person's name over and over instead of once. Both fixed.

**Technical:** `relay-xyz`-driven headless Codex review (round 1, `--review-once`) of GH-429's diff specifically (GH-430's `GetPermaLinkAsync` hardening from the same PR was out of scope), using a self-contained review packet rather than a shared worktree — the vendored `.xyz/` harness has a real path-resolution bug when driving from inside itself with worktree isolation on (`RELAY_FILE` resolved relative to `$HARNESS`, but the worktree roots at the outer repo since `.xyz/` isn't its own git repo — first attempt circuit-broke the token; worked around this run with `RELAY_WORKTREE_ISOLATION=0` and a fresh per-relay task id, not filed upstream yet). Codex returned "Changes requested" with 3 `[Should]` findings, all fixed here: **(1)** `thread-memory.js#CaptureThreadAsync` resolved the same mentioned user once per message instead of once per thread capture, despite already maintaining a `DisplayNameCache` for sender names right next to the new call — `ResolveMentionsForExternalDisplayAsync` (`src/slack-message-pipeline.js`) now takes an optional caller-owned `Map` cache (defaults to a fresh one), and `CaptureThreadAsync` passes its existing `DisplayNameCache` straight through since both are the same "user id → display name, fallback to id" lookup. **(2)** the mention-token regex (`<@ID>` / `<@ID|label>`) existed as three independent copies — `slack-message-pipeline.js`'s own `.replace()`, `SlackFormatUtils.ExtractUserMentions`'s internal pattern, and a third inline `matchAll` variant in `web-api.js#BuildRebalanceReminderExportAsync`. Consolidated: `SlackFormatUtils` now owns one private `#MENTION_TOKEN_PATTERN`, used by both `ExtractUserMentions` (existing) and a new `ReplaceUserMentions(text, resolveFn)` (each call wraps it in `new RegExp(...)` to avoid `g`-flag `lastIndex` state leaking across calls); `slack-message-pipeline.js` now calls `ReplaceUserMentions` instead of its own literal, and `web-api.js` now calls `ExtractUserMentions` instead of its bespoke regex. Per Codex's explicit recommendation, did *not* merge network-backed resolution into the pure `SlackFormatUtils`, and did *not* depend on `web-api.js`'s private `#ResolveUserDisplayNameAsync` (not shareable) — only its caller-owned-cache idiom was reused. **(3)** the "aspirational unified pipeline" module comment oversold what's actually built (one function, two call sites) — added an explicit "Current status" note to `slack-message-pipeline.js`'s JSDoc scoping the claim (operator call: keep the aspirational name, just be honest in the comment about current scope rather than renaming). 11 new regression tests (`ReplaceUserMentions` + a `lastIndex`-leak regression in `tests/slack-format-utils.test.js`; shared-cache dedup cases in `tests/slack-message-pipeline.test.js`; a 3-mentions-1-lookup case in `tests/thread-memory.test.js`, spy-verified via `jest.spyOn`). Full suite green (1550/1550). [package.json](package.json).

## 1.4.242 - 2026-07-23
GH-428 was a bug report I filed on myself: the message I quoted in it still showed raw Slack IDs like `@U08BHQEAX` instead of names, and the "View Slack message" link went to a blank page. Both are fixed — the report now shows real names, and I've made the link more reliable too.

**Technical:** GH-428 follow-through, two independent fixes plus a new shared building block. **(1) Unresolved mentions (GH-429):** `chat-module.js#HandleBugReportReactionAsync` and `thread-memory.js#CaptureThreadAsync` passed raw Slack message text (with `<@U...>` mention tokens) straight into a filed GitHub issue's title/body/transcript. Slack's own client resolves those tokens to display names automatically; GitHub's markdown does not. Added `src/slack-message-pipeline.js` (`ResolveMentionsForExternalDisplayAsync`) as the seed of an aspirational unified "make Slack text safe to read outside Slack" pipeline — resolves each distinct mentioned user id once via the existing `GetUserDisplayNameAsync`, falling back to the raw id on lookup failure so nothing silently disappears. Wired into both call sites; `thread-memory.js#CaptureThreadAsync` now resolves inline mentions *within* each captured message body, not just the sender's own display-name line prefix. Other Slack-text-leaves-Slack call sites (`web-api.js`'s rebalance export, `github-comment-relay.js`) were identified but deliberately left for a future pass — see GH-429 for the tracked list. **(2) Blank "View Slack message" link (GH-430):** traced to `GetPermaLinkAsync` (`src/slack-app.js`) passing through `chat.getPermalink`'s response verbatim; that response can come back wrapped in a `/?redir=%2Farchives%2F...` auth-bounce form that renders blank for some browser/session combinations (not signed into that workspace in that tab, third-party cookies blocked, etc.) — confirmed via full-repo search that no `redir=` construction exists in this codebase, so this is Slack's own web client, not a bug in our URL building. Hardened rather than root-caused: `GetPermaLinkAsync` still calls `chat.getPermalink` to gate access/existence, but now builds its own canonical `https://<workspace>.slack.com/archives/<channel>/p<ts>[?thread_ts=...&cid=...]` URL from data already available locally, sidestepping the redir wrapper regardless of cause; `chat-module.js`'s `:bug:`-reaction flow now passes the thread root ts through for correct thread deep-linking. 16 new regression tests: `tests/slack-message-pipeline.test.js` (9, resolver unit coverage), `tests/slack-app-permalink.test.js` (5, reproduces the exact redir-wrapped response + access-gate cases), plus 1 new case each in `tests/chat-module-bug-reaction.test.js` and `tests/thread-memory.test.js` reproducing GH-428's exact message shape. Full suite green (1539/1539; the 19 `EPERM: operation not permitted` failures seen under the sandboxed dev harness are a pre-existing local port-binding restriction, confirmed passing unsandboxed). [package.json](package.json).

## 1.4.241 - 2026-07-21
Had Codex review the v1.4.240 work headlessly (no live Slack, no human relay) and it earned its keep: it caught a real blocker I'd missed — the new test harness I just shipped would have crashed the instant anyone actually ran it the documented way — plus a couple of legitimate hygiene gaps. All fixed, and I corrected a test-count I'd gotten wrong in the previous entry too.

**Technical:** Drove a headless Codex review (`relay-xyz` skill, round-cap 1) of the 1.4.240 diff. Findings, all confirmed by direct reproduction before fixing: **[Blocker]** `scripts/reminder-thread-battery.js`'s only documented invocation is plain `node`, but `tests/mocks/mock-slack-app.js`'s constructor calls `jest.fn()` unconditionally — under real `node` (no `global.jest`) this threw `jest is not defined` immediately, confirmed via a fresh `node -e` repro before the fix and after. Fixed by installing the same minimal jest shim `scripts/first-time-user-battery.js` already uses, guarded so it never overwrites a real Jest environment. **[Should]** a turn whose `SimulateMessageAsync` call threw was caught, logged, and then swallowed — `MainAsync` still called `process.exit(0)`, so a broken pipeline read as green to any calling script/CI. Fixed: turn errors now accumulate and `RunScenarioAsync` throws after cleanup if any occurred, so `MainAsync`'s existing catch-and-`exit(1)` path fires for real. **[Should]** the throwaway `<workspace>-test-harness` name was fixed (collision risk across concurrent runs) and cleanup missed a fifth persistence file `RemindersModule`'s `EventStore` also writes — `data/runtime/events/<workspace>_events.jsonl`. Fixed: workspace name is now pid-suffixed, cleanup runs before *and* after each invocation, and the event ledger is included. **[Should]** the 1.4.240 entry above claimed 22 new regression tests; actual count is 21 (6 handler + 15 harness, after this pass added 2 more: a real child-process repro of the jest-shim blocker, and a spied-failure test for the new error-propagation path) — corrected in place since that entry hadn't shipped anywhere yet. Full suite green. Process note: the relay itself hit its own infrastructure snag — the vendored `.xyz` harness's driven-turn `tick release` resolved a different `TICK_REPO_ROOT` than the one tracking the real token, so two consecutive drive attempts produced full, real review content in the transcript that never actually landed as a commit; recovered by reading the raw transcript log directly rather than re-running a third time. Filed as a harness bug via `/file-xyz-bug` rather than reverse-engineering the vendored scripts further.

## 1.4.240 - 2026-07-21
The narrower fix from v1.4.239 turned out to be a whack-a-mole — "please see above" still didn't work, since that's a different verb than "follow on above". So instead of chasing every new verb one at a time, I now treat the standalone word "above" itself as the trigger: any thread reply containing "above" plus a real time (any phrasing — "see above," "check above," "per above," anything) now pulls in the earlier messages before I write the reminder. I also got a new internal tool that replays a scripted Slack conversation against my real logic (no live Slack needed) so this kind of thing can be checked turn-by-turn before it ships.

**Technical:** GH-424 continued. `scripts/slack-harness-post.js` cannot be used to test the message-event reminder pipeline at all — it posts via the live bot token, and Slack Bolt's default `ignoreSelf: true` middleware silently drops any event authored by the bot's own user ID before any handler (including `RemindersModule#OnMessageAsync`) ever sees it. Added `scripts/reminder-thread-battery.js` (+ `tests/reminder-thread-battery.test.js`), modeled on the existing `scripts/first-time-user-battery.js` pattern: drives the real `RemindersModule`/`WorkspaceAI` through `MockSlackApp.SimulateMessageAsync` (no Slack transport, no `ignoreSelf` issue), replaying a scripted multi-turn thread and printing Sleuth's actual reply + any scheduled reminder after each turn. Runs against a throwaway `<workspace>-test-harness` workspace name so its disk-backed reminder persistence never touches the real workspace's runtime files. Using this harness immediately surfaced that "please see above and meet at the park at 2 PM tomorrow" still failed post-1.4.239, confirming `TASK_ABOVE_SHORTHAND_PATTERN`'s enumerated verb list (`do|handle|complete|...|follow (up) on|knock out`) is a structurally losing approach — each new phrasing needs its own regex entry. Added `ABOVE_REFERENCE_PATTERN` (`/\babove\b/i`) as a third trigger alongside the existing pronoun patterns in `TryEnrichVagueCompletionFromAboveAsync` (which already prepends the last 3 preceding human thread messages for "it"/"this"/"that" references) — deliberately verb-agnostic, since "above" is far less ambiguous than those pronouns and needs no preposition/verb guard. `TASK_ABOVE_SHORTHAND_PATTERN` (still verb-enumerated) keeps first crack at matching for its explicit-mention-targeting + no-time-default behavior; the new pattern is the fallback for everything else. 21 new regression tests (6 in `tests/reminders-app-mention-handler.test.js` across both new phrasings and edge cases — no-schedule-trigger, no-preceding-message — plus 15 in the new harness's own test file). Also fixed real test-infra flakiness discovered while building the harness: `RemindersModule.StartAsync` unconditionally schedules a daily-digest + weekly-report `setTimeout` (the weekly one isn't cleared by `StopAsync` at all — a latent pre-existing gap), and their wall-clock-computed delay can floor to ~1s, occasionally firing during/after a test and racing unrelated test files sharing the same jest worker (manifested as intermittent unrelated failures in `web-api-reminders.test.js`/`chat-module.integration.test.js` — reproduced and bisected to this harness specifically, confirmed absent on a 6-run clean baseline). Fixed by wrapping the harness's `RunScenarioAsync` describe block in `jest.useFakeTimers()`/`useRealTimers()` rather than touching the production scheduler. Separately observed (not a regression): `tests/web-api-workspace.test.js` can intermittently fail with `fetch failed` under rapid repeated full-suite runs in this sandboxed dev environment — matches a previously-documented sandbox port-binding gotcha, unrelated to this change. Full suite green (1521/1521), confirmed clean across 20+ repeated runs.

## 1.4.239 - 2026-07-21
I fixed a bug where saying "please help follow on above" in a thread reply wouldn't pull in the earlier messages — the reminder I created literally said "above" instead of the actual task, because I didn't recognize that phrasing as a request to look upward in the thread.

**Technical:** GH-424. `TASK_ABOVE_SHORTHAND_PATTERN` in `src/reminders-app-mention-handler.js` only matched the verb phrase `follow up on` before `above`, not the shorter `follow on` variant reported in the bug (`@Alex Rivera please help follow on above with WP Engine support chat by 11 AM PT`). When the shorthand regex failed to match, `RemindersModule#OnMessageAsync` fell through past `TryHandleTaskAboveShorthandAsync` and `TryEnrichVagueCompletionFromAboveAsync` (neither pattern applies to the literal word "above") straight to the plain message-event auto-schedule path, which schedules from the raw message text alone with no preceding thread content — so the AI had nothing to resolve "above" against and echoed it verbatim into the reminder title. Widened the verb alternation to `follow\s+(?:up\s+)?on` so both phrasings route through `#HandleCreateReminderFromTaskAboveAsync`, which correctly prepends the nearest preceding human thread message. Added 2 regression tests (`tests/reminders-app-mention-handler.test.js`, `TryHandleTaskAboveShorthandAsync` describe block) covering both phrasings; confirmed the new "follow on above" case fails against the pre-fix regex and passes after. Full suite green (1502/1502).

## 1.4.238 - 2026-07-17
I fixed a bug where the boot-up "Sleuth has been updated" message could leak the changelog's internal "how to write an entry" note instead of showing the real release notes — and added a test that runs against the real CHANGELOG.md so this can't silently come back.

**Technical:** the startup message excerpt in `src/app.js` (`PostStartupNotificationAsync`) built its snippet with `TruncateToWords` on the *raw, whole* CHANGELOG.md file, so it could slice into the top-of-file authoring `<!-- HOW TO WRITE AN ENTRY -->` note instead of the newest `## ` block — unlike the `changelog` Slack command and the GH-408 tone validator, which both already skipped everything before the first `## ` heading. Extracted the shared block-parsing logic (previously only in `src/chat-commands/changelog-command.js`) into a new `src/changelog-parser.js` (`ExtractRecentVersionBlocks`) and added `BuildStartupChangelogExcerpt` to `src/startup-message.js` — the pure/testable layer — so all three consumers now go through one extraction implementation. Added `tests/startup-message.test.js` coverage: a fixture reproducing the exact leaked-note shape, a word-budget-truncation case, and an integration test that runs the excerpt builder against the live CHANGELOG.md and fails if `<!--`/`-->`/the authoring-note text ever appears in the output.

## 1.4.237 - 2026-07-17
The self-service client list from GH-396 is actually wired up now — admins can add or rename clients from a Slack List instead of waiting on a code deploy — and I did a first-pass backfill of a few real clients/projects I could confidently identify from local git history.

**Technical:** GH-396 follow-through: the `refresh clients` command (shipped dormant in 1.4.229) needed an operator to create + share a Slack List with the bot before it could do anything, and manually sharing a pre-existing list to the app hit a Slack UI wall ("Sending messages to this app has been turned off") that blocks retrofitting access onto a list the app didn't create. Had Sleuth create its own List instead — same `slackLists.create` + self-grant (`slackLists.access.set`) mechanism `lists-module.js` already uses for per-user reminder lists — which sidesteps that wall entirely and returns the real `column_id`s in the creation response instead of requiring a second lookup. Created list `F000EXAMPLE1` in the `neochrome` workspace (Name/Aliases/ChannelPatterns/RepoPatterns text columns), granted the requesting admin write access, and added the resulting `ClientsList` block (`ListId` + `Columns`) to [data/static/client-channel-mapping.json](data/static/client-channel-mapping.json) — the config `LoadClientsListConfigSync` already reads. `refresh clients` in `neochrome` now finds a real list instead of posting the "isn't wired up" setup help.

**Backfill:** cross-referenced a local `git-pulse` commit log against the base client list to find real, currently-active repos with no client entry yet. Added `client-f-canvas-wp-plugin` as a repo pattern on the existing Client F client, plus 5 new high-confidence entries (Client E, WP DB Toolkit, WP Code Check, Rebalance OS, AI-DDTK) to both the base config and the live Slack List, so the list isn't starting empty. Deliberately left out ~16 older, dormant (last active Feb-May 2026) side-project repos from the same log where the right client/project name or grouping wasn't obvious from commit messages alone (e.g. whether several repos are one product family, or how a few WP-plugin repos should be branded) — flagging those for a human pass rather than guessing at entries that would silently mistag future reminders. `tests/client-mapping.test.js` + `tests/refresh-clients-command.test.js` green (52). [package.json](package.json).

**Docs:** added a fenced `MANUAL SECTION: operator-clients-list` to [ARCHITECTURE.md](ARCHITECTURE.md) (under Lists Sync Pipeline) documenting the permission model in detail — the bot's `lists:write` scope is not the blocker a `list_not_found` error looks like; Slack Lists have a per-resource ACL independent of OAuth scope, so the bot needs either a human share (which can silently fail on a Slack-side "messages turned off" restriction, not a Sleuth bug) or to create the list itself and self-grant access, as done here for `F000EXAMPLE1`. Written to correct a prior session's mistaken "no write permission" conclusion.

## 1.4.236 - 2026-07-17
I can now actually hold a conversation in a DM! Message me directly and I'll reply — no need to @-mention me or start a thread first, and I'll still schedule reminders from a DM the same way I already do when you mention me. Follow-up replies in that DM (even ones that mention someone else) now get a reply too, instead of silently going quiet after the first one.

**Technical:** GH-412 (DM support gates). Root cause was three-fold: (1) `MessageEventInfo` (`src/slack-app.js`) silently stripped Slack's own `channel_type` field before it reached any handler, so nothing downstream could tell a DM apart from a channel message; (2) `reminders-module.js#OnMessageAsync`'s `AreRemindersEnabledForChannel` gate defaulted to an empty enabled-channels Set, so a DM channel was never in it; (3) `chat-module.js#ShouldRespondToMessageAsync` unconditionally required `thread_ts`, so a DM's first (always top-level) message was ignored. Fixed by threading `channel_type` through `MessageEventInfo` and bypassing both gates for `channel_type === 'im'` only (group DMs and channels untouched). **`/consult`-QA'd (agy + Codex)** before shipping: both independently caught two real bugs in the first pass — the chat bypass only covered a DM's first top-level message (threaded follow-ups fell back to the old hands-free logic and went silent), and the pre-existing `<@` mention check ran before the new DM branch (a DM that happened to mention another user was dropped). Both fixed by reordering the `channel_type === 'im'` check to run first, unconditionally, in `#ShouldRespondToMessageAsync`. 8 new regression tests across [tests/reminders-integration.test.js](tests/reminders-integration.test.js) and [tests/chat-module.integration.test.js](tests/chat-module.integration.test.js); `tests/mocks/mock-slack-app.js`'s `SimulateMessageAsync` updated to forward `channel_type`. Full suite green (1495/1495). Filed **GH-413** (admin-facing DM-reminders kill switch) as a deliberately deferred follow-up — adjudicated during the consult pass to ship without one now, not a blocker. [package.json](package.json).

## 1.4.235 - 2026-07-17
I fixed five small bugs today: a broken admin command check, a missing safety net for AI-suggested tasks that could confuse the reminder text, a case where a completed task with bad data could sneak into your search results, a new (not-yet-active) memory for declined suggestions so I don't repeat myself too soon, and a test proving how I pick a client when two clients' names could both match.

**Technical:** 10-day GH-issue triage (26 issues opened 2026-07-07..2026-07-17; 19 already shipped/deferred/not-work-items, 5 built here) — see [PROJECT/2-WORKING/MARATHON-PLAN-2026-07-17.md](PROJECT/2-WORKING/MARATHON-PLAN-2026-07-17.md). **GH-365**: added the missing `confirm-multi-task-proposal` entry to [data/static/ai/command-catalog.json](data/static/ai/command-catalog.json), fixing `validate:commands`; uncovered (not fixed) a second pre-existing validator gap (filed **#410**) and a suspicious cross-workspace prototype-monkey-patch in `command-catalog.js` (filed **#411**). **GH-399**: [src/reminders-app-mention-handler.js](src/reminders-app-mention-handler.js) `#HandleConfirmMultiTaskProposalAsync` now skips a confirm-proposal candidate with a missing/blank `title` instead of leaking `undefined` text into a scheduled reminder. **GH-393**: [src/reminder-query-engine.js](src/reminder-query-engine.js) `FilterCandidates` time-window guard now rejects non-finite timestamps (`typeof NaN === 'number'` was letting malformed completions through). **GH-366 (P2.2)**: new [src/learned-convention-suppression-store.js](src/learned-convention-suppression-store.js) — declined-proposal suppression (4-week window, per client+kind) and a 1/client/week rate limit, completion-store-style serialized JSON writes; not yet wired into the digest (P2.3/P2.4 remain). **GH-367**: 2 regression tests in [tests/client-mapping.test.js](tests/client-mapping.test.js) pin `ResolveClientIdentity`'s first-match-wins ambiguity as order-dependent, closing its last open QA-gate item (Phases 1-3 already shipped). Each lane built independently in an isolated git worktree branch and merged after its own suite passed green (90/90, 17/17, 24/24, 202/202 respectively); full suite otherwise green aside from a pre-existing non-deterministic `chat-module.integration.test.js` flake unrelated to this batch (reproduces at the pre-batch baseline too). [package.json](package.json).

## 1.4.234 - 2026-07-16
I'm a bit smarter about your workspace now: when the first-responder router is on, it sees a quick summary of how many tasks are open and for which clients, so it routes your requests more accurately — and in active mode it can answer "how many open for &lt;client&gt;?" instantly with an exact, live count.

**Technical:** GH-405 first-responder workspace awareness (doubly gated: `ROUTER_SNAPSHOT_ENABLED` default off **and** the router must be armed — dormant on prod). New [src/workspace-snapshot.js](src/workspace-snapshot.js) builds a cached, token-bounded per-workspace snapshot (`openTotal` + top-5 `topClientsByOpen`) from authoritative live reminders (`GetAllReminders()`); cached on `RemindersModule`, invalidated at the single `#EmitLifecycleEvent` chokepoint, slug→name via `client-mapping`. Threaded into the GH-397 router's RMM context via `ArgOptions` from the **router closure only** ([src/chat-module.js](src/chat-module.js)) — the `rmm`/`rmm ifl`/`help` callers stay byte-identical; [src/command-intent-resolver.js](src/command-intent-resolver.js) appends snapshot `ContextLines` only when the opt is present. Active-mode deterministic "how many open for &lt;client&gt;?" recomputes **live** from `GetAllReminders()` (never the stale cache), reuses ask-reminders' canonical fail-closed channel-privacy helpers (now exported), and **declines** on any unresolved-privacy lookup or time/assignee scope (so it never posts a confident wrong number). `projectId` is null in v1 so projects are omitted; completed-this-week deferred. Built via marathon (gh405a1) + directly (gh405a2/b after a harness handoff bug); independent cross-model `/consult` (codex + agy) review applied — blockers on the deterministic count fixed. Full suite green (89 suites / 1469 jest); `validate:workspace-isolation` + `validate:changelog-tone` clean. [package.json](package.json).

## 1.4.233 - 2026-07-16
I now keep my own changelog readable: a new check makes sure every new entry opens with a friendly plain-language summary (like this one) before the technical details — so my Slack "what changed" posts don't read like a commit log.

**Technical:** New `scripts/validate-changelog-tone.js` + `validate:changelog-tone` npm script (GH-408 Phase 2) — a static guard mirroring [scripts/validate-reminder-render.js](scripts/validate-reminder-render.js) that inspects **only the newest** `## ` CHANGELOG block and fails if it leads with a `- ` bullet instead of a prose TL;DR (Shape 1) or lacks a `**Technical:**` marker (Shape 2). It ignores the top-of-file authoring note, honors a `<!-- TONE-OK: <reason> -->` opt-out pragma, and is **forward-only** (never flags historical entries). Enforced under `npm test` via [tests/validate-changelog-tone.test.js](tests/validate-changelog-tone.test.js) (7 cases, green). Built by the `gh-405-workspace-snapshot` marathon (codex builder); agy's formal review lane was skipped due to a harness handoff bug (xyz-3-agents-swarm#172), so the code was human-reviewed before landing. [package.json](package.json).

## 1.4.232 - 2026-07-16
I've been updated so the `models` command now shows my **First Responder** mode and the model it's currently using — and a confusingly-named per-channel line got a clearer label.

**Technical:**
- **Change (GH-397): the `models` command now surfaces the System Router (first-responder) tier, and the confusing per-channel row is renamed.** Two related clarity fixes to [src/chat-commands/models-command.js](src/chat-commands/models-command.js) + [src/chat-module.js](src/chat-module.js): **(1)** the model-config block gains two rows — `System router mode: <off|shadow|active>` (with an `_(idle — not armed for this workspace)_` note when a non-`off` mode isn't actually armed) and `System router model (first responder): <model>` — plus a `*System Router (first responder)*` help section documenting the admin `@Sleuth AI router-mode` command and the `ROUTER_SHADOW_MODEL` / `ROUTER_SHADOW_DEFAULT_MODE` env settings. The router state is threaded in from the per-workspace `RouterShadowModule` via a new public `EffectiveModelName()` accessor ([src/router-shadow-module.js](src/router-shadow-module.js)) alongside the existing `GetMode()`/`IsArmed()`/`ActiveConfidenceMin()`. **(2)** the shared per-channel status row `Effective chat model here:` is renamed to `Channel basic model:` — it is the *basic conversational* model effective in the channel (override → workspace default), **not** the date-extraction model (that's the separately-shown `Complex/date extraction model:`). The rename flows through every surface that uses `#BuildChannelModelStatus` (`models`, `show-channel-model`, `rmm`, `help`, chat-triage). `switch-models` help line clarified to "default (basic) model". Tests updated across [tests/chat-module.integration.test.js](tests/chat-module.integration.test.js) (asserts the new router rows), [tests/show-channel-model-command.test.js](tests/show-channel-model-command.test.js), [tests/rag-ask-self-tenancy.test.js](tests/rag-ask-self-tenancy.test.js). Full suite green (87 suites / 1442 jest + node). **Docs:** added a fenced `MANUAL SECTION: model-tier-hierarchy` to [ARCHITECTURE.md](ARCHITECTURE.md) documenting the full resolution hierarchy (first-responder/router → complex → basic → web-search) + the provider-aware fallback, and mapping each tier to its `models`-command label — the AI-Pipeline contract section is auto-generated, so this durable note is fenced to survive doc regen. [package.json](package.json).

## 1.4.231 - 2026-07-16
- **Change (GH-397): pin the first-responder default model to the stable `gemini-3.1-flash-lite`.** `DEFAULT_SHADOW_MODEL` in [src/router-shadow-module.js](src/router-shadow-module.js) was the floating alias `gemini-flash-lite-latest`; it's now the explicit stable id **`gemini-3.1-flash-lite`** — the default *preferred* model for router (first-responder) shadow/active mode. Rationale: pinning makes routing behavior/cost reproducible and prevents a silent upstream alias roll from changing the router under us; adopting a newer flash-lite is now a deliberate one-line bump. Verified `gemini-3.1-flash-lite` is a live, callable model via the Gemini `v1beta/models` list with the neochrome-dev key (served alongside `-preview`/`-image`/`-latest`). Still overridable per-deploy via the `ROUTER_SHADOW_MODEL` env. Tests reference the constant symbolically so all 22 [tests/router-shadow.test.js](tests/router-shadow.test.js) stay green; comment in [src/command-intent-resolver.js](src/command-intent-resolver.js) and the GH-397 plan doc updated to match. General Gemini chat defaults (`gemini-3.5-flash` / `gemini-3.1-pro-preview` in [src/workspace-ai.js](src/workspace-ai.js)) are intentionally unchanged — this is the router tier only. [package.json](package.json).

## 1.4.230 - 2026-07-16
- **New (GH-397): `ROUTER_SHADOW_DEFAULT_MODE` env makes the router mode sticky across restarts/redeploys.** The GH-397 router mode (`off`/`shadow`/`active`) is per-workspace and in-memory, so every restart/redeploy previously reset it to the built-in `off` — meaning a production **observe/shadow** mode would silently fall back to `off` on the next deploy until an admin re-issued `@Sleuth AI router-mode shadow`. [src/router-shadow-module.js](src/router-shadow-module.js) now seeds `#Mode` at construction (startup) from `ROUTER_SHADOW_DEFAULT_MODE` via `#ResolveStartupMode()`: unset → built-in `off`; a valid `off|shadow|active` (case/space-insensitive) becomes the startup mode; an **invalid** value is warned and falls back to `off` (fail-safe — never arm on a typo), and a non-`off` startup is logged at info so the boot logs show the sticky default took effect. The runtime admin `router-mode` command still overrides the env at runtime; on the next restart the env default is re-applied (env is only the startup seed, not a runtime lock). Deliberately a single process-wide env applied at startup — a per-workspace persisted toggle stays out of scope. Docblock on [src/chat-commands/router-mode-command.js](src/chat-commands/router-mode-command.js) updated. New tests (unset→off, valid seeds mode, invalid→warned+off, runtime `SetMode` still overrides) in [tests/router-shadow.test.js](tests/router-shadow.test.js) — 22 green. GH-397 plan doc updated (persistence moved from non-goal to delivered). [package.json](package.json).

## 1.4.229 - 2026-07-16
- **New (GH-395 + GH-396): infer & inject the client name in front of synthesized tasks, fed by an operator-managed clients overlay.** Two related tickets on one change — #395 is the consumer, #396 is the data supply.
  - **GH-395 — client-name prefix.** Reminders in a client channel now read `Client E - Work on CR CC Tenant to Landlord workflow` instead of the bare task. This **reuses** the existing deterministic channel/repo resolver (`DoesReminderMatchClient` in [src/client-mapping.js](src/client-mapping.js)) rather than adding new inference — two small helpers were added: `ResolveClientNameForReminder` (returns the matched client's display name, or `null` on no confident match) and `ApplyClientPrefix` (prepends `"<Client> - "`, **idempotently** — never `Client A - Client A …` — and **fail-open**: no match → text unchanged, never a guessed client). Wired into the two chokepoints so every surface benefits: the render-time compact line (`BuildCompactTextForReminder` in [src/reminders-display-utils.js](src/reminders-display-utils.js), which flows through the GH-391 per-reminder poster → `ask-reminders`/buckets/digests) and the creation-time scheduling confirmation (`#ComposeFeedbackMessageText` in [src/reminders-module.js](src/reminders-module.js), the exact BEFORE/AFTER surface in the ticket). Display-only, non-destructive — stored reminder text is untouched, and the GH-391 render guard is not tripped.
  - **GH-396 — operator-managed clients list (Slack List → overlay).** So a non-engineer can add clients/aliases without a deploy. Extends the existing static/runtime split instead of inventing a store: [data/static/client-channel-mapping.json](data/static/client-channel-mapping.json) stays the engineer-owned **base**, and a new per-workspace **runtime overlay** (`data/runtime/client-mapping-overlay/<workspace>.json`) is merged on top by `ClientID`. `LoadClientMappingsSync(workspace)` now folds in that workspace's overlay (**extend-only** — the overlay may add net-new clients and extend alias/pattern arrays, but can never remove or override a curated base client, so a Slack typo can't un-wire one); `ReloadClientMappings(workspace)` busts the per-workspace cache after a sync. The cache is a `Map` keyed by workspace (never a single global) to honor the AGENTS.md §0.1 multi-tenant isolation contract. New `refresh clients` chat command ([src/chat-commands/refresh-clients-command.js](src/chat-commands/refresh-clients-command.js), registered in [src/chat-module.js](src/chat-module.js) + [data/static/ai/command-catalog.json](data/static/ai/command-catalog.json)) reads a **Slack List** (decision locked on #396; columns `Name | Aliases | ChannelPatterns | RepoPatterns`) via the Bolt Web client, normalizes rows to the mapping shape (`NormalizeClientRowsToOverlay`), writes the overlay (`WriteClientOverlaySync`), reloads the cache, and confirms `N clients loaded (M aliases)`. Since Slack Lists have no fetch-by-name, the list id + column→`column_id` map come from an optional `ClientsList` config block (`ListId`/`Columns`, or `SLEUTH_CLIENTS_LIST_ID` env), and the command posts actionable setup help when unconfigured. Fail-open throughout (missing/malformed overlay → base only; malformed rows skipped).
  - Tests: `ResolveClientNameForReminder`/`ApplyClientPrefix` (match, no-match, idempotency, regex-escape), base⊕overlay merge + reload + fail-open, `NormalizeClientRowsToOverlay`, `WriteClientOverlaySync`, `LoadClientsListConfigSync`, and the `refresh clients` command (field scalarize, paginated read, write+confirm, unconfigured, empty, error paths) in [tests/client-mapping.test.js](tests/client-mapping.test.js) + [tests/refresh-clients-command.test.js](tests/refresh-clients-command.test.js). Full suite green (85 suites / 1408 jest + 30 node); new/changed files `tsc`-clean; `validate:reminder-render`, `validate:workspace-isolation`, `validate:commands` (new route catalogued) all clean. [package.json](package.json).

## 1.4.228 - 2026-07-16
- **Fix (follow-on to GH-367 / GH-383): `ask-reminders` made a client's private-channel tasks visible to channel members via membership-aware need-to-know scoping.** Symptom: `@Sleuth what's open for Client D?` returned **"No matching tasks found"** despite open reminders and a correct client mapping. **Not a client-resolution bug** — `data/static/client-channel-mapping.json` already maps Client D, its `client-d` channel pattern matches, and the live reminders are stamped `clientId: "client-d"`. The tasks live in a **private/Slack-Connect channel** (`clients-1-client-d-external`), and the GH-367 channel-privacy scope (`IsVisibleUnderScope`, [src/reminder-query-engine.js](src/reminder-query-engine.js)) excludes private-channel candidates unless the channel is in `allowedChannelIds` — which previously held **only the channel the command ran in**. So a client's private-channel tasks were dropped before the client filter, when asked from anywhere else. The privacy MUST was correct for multi-tenant isolation but too coarse: it also hid the asking user's **own** private channels. **Fix:** a private candidate channel is now added to `allowedChannelIds` only when the **asking user is a confirmed member** of it (need-to-know) — non-members still never see a private channel's tasks, and the command channel stays always-allowed. New `SlackApp.IsUserChannelMemberAsync(channel, user)` (paginated `conversations.members`, `null`/fail-closed on error/inconclusive/page-cap) in [src/slack-app.js](src/slack-app.js); new per-`(channel,user)` `ChannelMembershipCache` (10-min TTL, mirrors `ChannelPrivacyCache`, only definitive booleans cached) in [src/channel-membership-cache.js](src/channel-membership-cache.js); `BuildMemberPrivateChannelSetAsync` expands the allowed set in [src/chat-commands/ask-reminders-command.js](src/chat-commands/ask-reminders-command.js), fail-closed when there's no asking user. The GH-367 query engine is unchanged (it still just honors `allowedChannelIds`); multi-tenant workspace isolation is untouched. New regression tests — member-sees-private, non-member-excluded, unresolved-fails-closed — in [tests/ask-reminders-command.test.js](tests/ask-reminders-command.test.js), plus a `ChannelMembershipCache` unit suite ([tests/channel-membership-cache.test.js](tests/channel-membership-cache.test.js)). ask-reminders + query-engine + candidates + privacy + membership suites green (54 tests); full suite 1383/1384 (the 1 failure is a pre-existing `development` thread-memory-embeddings test); `tsc` zero net-new errors; `validate:fsm`/`validate:ai` OK. Independent QA via a `/relay-xyz` round with **agy → PASS/Approved** (no blocking findings; transcript under `.xyz/relay-system/2026-07-16/`). [package.json](package.json).

## 1.4.227 - 2026-07-16
- **Fix (GH-391, cross-model consult review): cap the `ask-reminders` open render + harden the id-stripper and CI guard.** A Codex + agy `/consult` on the GH-391 diff surfaced a real regression a green suite missed. **(1) Blocker — channel flooding:** Phase 1 posts each open match as its own Slack message, but the open path had no cap (unlike `show-me`'s `SHOW_ME_TOP_N`), so a broad query (e.g. all of a busy client's tasks) would post dozens of messages and trip Slack rate limits. [ask-reminders-command.js](src/chat-commands/ask-reminders-command.js) now caps at `MAX_OPEN_REMINDERS_RENDERED = 15`, keeping the **soonest-due** when truncated and saying so (`Showing the 15 soonest-due of N open tasks — narrow it …`). **(2) `StripInternalReminderIds` hardening:** the regex missed a space after the colon (`id: abc`), left empty brackets (`[id:x]` → `[]`), and didn't `trimEnd`; now `/[[(]?\bid:\s*[A-Za-z0-9_-]+[\])]?[ \t]*/gi` handles all three (verified against the reviewers' own executed samples). **(3) Guard breadth ([validate-reminder-render.js](scripts/validate-reminder-render.js)):** added the string-concatenation vector (`'id:' + x`) to Shape 1, and fixed a Shape 2 **false positive** the review caught — the guard was flagging a *negated* instruction (`Do not cite reminder ids`), which is the correct guidance, so a negation exclusion was added. New regression tests for the cap, the stripper cases, and both guard changes in [tests/ask-reminders-command.test.js](tests/ask-reminders-command.test.js) + [tests/validate-reminder-render.test.js](tests/validate-reminder-render.test.js). (Consult transcripts under `relay-system/2026-07-16/gh391-qa-075133/`.) A separate pre-existing NaN time-window bypass the review flagged is tracked as its own follow-up issue, out of GH-391 scope. [package.json](package.json).

## 1.4.226 - 2026-07-16
- **New (GH-391 Phase 2): `validate:reminder-render` CI guard makes the reminder-render convention structural.** Docs are advisory — the same reason #384 shipped — so the reminder-render primitive from Phase 1 (1.4.225) is now enforced. [scripts/validate-reminder-render.js](scripts/validate-reminder-render.js) mirrors [scripts/validate-workspace-isolation.js](scripts/validate-workspace-isolation.js): scans `src/**/*.js`, reports `file:line`, exits non-zero, and honors an inline `// RENDER-OK: <reason>` pragma. It flags two shapes — **(1)** a standalone `id:${…}` construction (a raw reminder-id built into a string, the reported `id:fc3d9b07` blob shape), and **(2)** a prompt instructing the model to cite reminder ids (the exact GH-391 bad instruction), so neither can be reintroduced. Model-input renders (`RenderCitedCandidates` in [ask-reminders-command.js](src/chat-commands/ask-reminders-command.js), the extraction-prompt dedup summary in [reminders-ai-pipeline.js](src/reminders-ai-pipeline.js)) carry the reviewed pragma. Enforced under `npm test` via [tests/validate-reminder-render.test.js](tests/validate-reminder-render.test.js) (unit shapes + a "current src tree is clean" integration assertion). The guard surfaced and rejected a real false-positive during build — `code-task-relay-module.js`'s `<!-- task-id: ${…} -->` marker — so the Shape 1 pattern was tightened to a standalone `id:` token (negative lookbehind excludes `task-id:`/`msg-id:`). Documented in AGENTS.md §0.1 (the render rule + the guard family listed alongside the FSM and isolation guards). Added `npm run validate:reminder-render`. [package.json](package.json).

## 1.4.225 - 2026-07-16
- **Fix (GH-391 Phase 1): `ask-reminders` now renders open results as individual, reaction-actionable messages instead of a model-authored text blob with raw ids.** A session-built query path posted `what's open for Client A?` as one consolidated message with `id:fc3d9b07`-style debug prefixes (screenshot) — bypassing the canonical per-reminder renderer that `show-me`/the daily digest use, so tasks couldn't be ✅-completed or 🗑-deleted per item. Root cause: the handler fed the model an id-citing candidate render and *instructed it* to "Always cite reminder IDs" + "use bullet lists," then posted the model's single free-text answer. [src/chat-commands/ask-reminders-command.js](src/chat-commands/ask-reminders-command.js) now resolves matched **open** candidates back to their live `Reminder` objects and renders them through `PostBucketedReminderSectionsAsync` ([src/reminders-display-utils.js](src/reminders-display-utils.js)) — each its own message carrying the `sleuth-ai-reminder-ids` metadata the reaction-handler needs — with **no model call and no raw ids user-facing**. **Design note (Phase 0 finding):** the model had been doing open-vs-completed *intent resolution*, not just phrasing (the handler pulls all completed history into candidates too). So completed-history queries (no open matches) keep a concise model-phrased answer, but internal ids are stripped from the output (`StripInternalReminderIds` + a no-cite system prompt). Mixed results surface a "plus N already completed" note rather than silently dropping them. Tests in [tests/ask-reminders-command.test.js](tests/ask-reminders-command.test.js) now assert on the poster's per-reminder `ReminderID` metadata (not the model input), that no `id:` leaks to the channel, and cover the completed-history + id-strip paths. **Phase 2 (documented primitive + a `validate-reminder-render.js` CI guard mirroring the #387 isolation guard) is not in this change** — recommended to build via /relay. [package.json](package.json).

## 1.4.224 - 2026-07-16
- **Fix (GH-388): `ask-reminders` no longer fails silently when Slack reply posting itself breaks.** [src/chat-commands/ask-reminders-command.js](src/chat-commands/ask-reminders-command.js) now routes the empty-query and missing-reminders-module guard replies through the same protected path as the main handler, so `PostMessageTextAsync` failures there are caught too. The outer failure log now carries explicit `workspace=... channel=... command=ask-reminders` context, and the catch block's own failsafe reply is wrapped in its own `try/catch` so a second `channel_not_found`/`not_in_channel` failure cannot escape the handler. When that fails too, Sleuth emits an additional `error` log including the original error message and explicitly records that no DM/ephemeral fallback transport exists on the current `SlackApp` surface, rather than silently dying. Regression coverage in [tests/ask-reminders-command.test.js](tests/ask-reminders-command.test.js) forces `channel_not_found` on both the primary reply and the catch reply and asserts the handler resolves cleanly with the contextual logs present. [package.json](package.json).

## 1.4.223 - 2026-07-15
- **New: Channel-privacy cache + UNRESOLVED surfacing (GH-383).** Added a per-workspace channel-privacy cache (`ChannelPrivacyCache` in [src/channel-privacy-cache.js](src/channel-privacy-cache.js)) to cache Slack `conversations.info` privacy lookups, preventing transient Slack API outages from silently dropping `ask-reminders` matches. Lookups route through `ResolvePrivacyAsync(channelId, liveResolver, nowMs, ttlMs)` with a 1-hour default TTL. In case of API failure or `null` resolver results, return `UNRESOLVED` to preserve the fail-closed security invariant (treating unresolved/failed channels as private). Surfaced the unresolved count in `HandleAskRemindersCommandAsync` by returning a result object `{ matchedCount, unresolvedCount }` and replying with a warning copy (`Couldn't verify N channel(s) right now — results may be incomplete, try again.`) when no matching tasks are found but at least one channel lookup failed. Added comprehensive unit tests. [src/chat-commands/ask-reminders-command.js](src/chat-commands/ask-reminders-command.js), [tests/channel-privacy-cache.test.js](tests/channel-privacy-cache.test.js), [tests/ask-reminders-command.test.js](tests/ask-reminders-command.test.js), [package.json](package.json).

## 1.4.222 - 2026-07-16
- **New: `BaseModule` — a first-class per-workspace module primitive ([src/base-module.js](src/base-module.js)).** Codifies the tenant-isolation convention that `ChatModule`/`RemindersModule`/`ListsModule`/`NotionModule`/`StatsModule` follow by hand, and makes it structural: the owning `SlackApp` is **mandatory** at `super(ArgSlackApp)` (throws if absent, or if its `WORKSPACE_NAME` is empty — a nameless workspace would collide on shared per-tenant paths), and workspace state is reached only through getters — `this.SlackApp` / `this.Logger` / `this.WorkspaceInfo` / `this.WorkspaceName` — plus the owned `this.CommandRouter` (route snapshot via `GetRegisteredCommandRoutes()`, the same method name the catalog validator already calls on ChatModule/Reminders). This removes the exact temptation behind #384 (resolving a per-workspace `SlackApp` from a process-global). Provides handler-registration helpers (`RegisterAppMention/Message/Action/ReactionAdded`, which `.bind(this)`), a `RegisterCommandRoutes()` hook, and `StartAsync()` / `StopAsync()` lifecycle hooks (constructors stay synchronous; disk I/O in `StartAsync`). Getters (not inheritable `#private` fields) are deliberate — `#private` is invisible to subclasses. New modules extend `BaseModule`; the five existing modules keep the hand-rolled convention and migrate incrementally (each a small, independently reviewable swap). Self-check ([tests/base-module.test.js](tests/base-module.test.js)) regresses the #384 isolation property directly: two modules sharing one logger keep separate per-workspace route bindings. Documented in [docs/module-primitive.md](docs/module-primitive.md) and AGENTS.md §0.1.2. No existing module changed — additive only.

## 1.4.221 - 2026-07-16
- **CRITICAL fix (#384): `ask-reminders` answered from the wrong workspace in a multi-workspace deployment.** `ask-reminders` was the **only** command route not registered inside ChatModule's `#RegisterCommandRoutes()` (where every other route closes over its workspace's `this.#SlackApp`). Instead it was registered externally in [src/catalog-regex-aliases.js](src/catalog-regex-aliases.js) and resolved its SlackApp from a **global registry** — `global.__sleuthaskreminders__.slackApps.find(app => app.Logger === ArgLogger) || slackApps[0]`. Because every workspace is constructed with the **same shared `logger`**, the `find` always matched the first entry, so **every** workspace's `ask-reminders` ran against `slackApps[0]` — the first-loaded workspace. In production this meant a `neochrome` query (`@sleuth what's open for Client A?`) read the *first* workspace's reminders (no Client A → "No matching tasks") **and** tried to post the reply with that workspace's bot, which isn't a member of neochrome's private channels → `channel_not_found` → the user saw nothing. A multi-tenant isolation break that only fail-closed by accident (the wrong bot couldn't post). Diagnosed on prod via `/debug-mantra`: same neochrome instance's startup/shutdown/🔧-triage posts to the same channel all succeeded — only the ask-reminders path failed, because only it used the global registry. **Fix:** `#RegisterCatalogRegexAliasesAsync` now passes `this.#SlackApp` into `RegisterCatalogRegexAliases`, and the dynamic `ask-reminders` route binds to that per-workspace instance directly (legacy global lookup kept only as a fallback when no app is passed) — bringing it in line with every other route. Regression test ([tests/ask-reminders-workspace-binding.test.js](tests/ask-reminders-workspace-binding.test.js)) proves the route binds to the passed workspace's app, not `slackApps[0]`, under the shared-logger condition that caused the bug. Full suite green (80 suites / 1338 jest + 30 node). [src/chat-module.js](src/chat-module.js), [src/catalog-regex-aliases.js](src/catalog-regex-aliases.js).

## 1.4.220 - 2026-07-15
- **8 new clients/projects in the client mapping + `ask-reminders` gains an assignor (creator) filter.**
  - **Clients:** added Client B, Client D, Sleuth, Client F, HiQS, PDDA, XYZ, and Meetup Groups to [data/static/client-channel-mapping.json](data/static/client-channel-mapping.json) (each with aliases + channel-name/GitHub-repo patterns). **Client B is ordered before Client A** because its repo (`ClientA/ClientB-Analytics`) also matches Client A's `client-a` pattern — first-match wins in `ResolveClientIdentity`, so ordering keeps Client B tasks tagged `client-b`, not `client-a`. Query resolution (`what are the Client B tasks?`) and reminder stamping both verified.
  - **Assignor filter (#380):** `ask-reminders` now filters the user dimension by **sender/creator** (`OriginalSenderID`), not just assignee — enabling *"what tasks did I create yesterday?"*. `reminder-query-engine` gains a `senderIds` filter (AND-combined with `userIds`); `ParseReminderQuery` detects a creation verb (create/made/set up/raised/filed/logged — deliberately excluding "open"/"add"/"assign" to avoid colliding with "what's open for X" and the assignee sense) and routes it: a mention → that creator, first-person (`I`/`we`/`my`/`me`) → the asking user (`selfUserId`), subject-less ("what was created yesterday?") → no user filter (time window only). Assignee remains the default for "tasks @X has". Completion history has no stored sender, so this is active-queue-accurate.
  - Tests: query-core sender + AND-combined filters, `ParseReminderQuery` creator routing (self/mention/passive), handler sender-filter; existing web-api export assertion updated (a `sleuth-app` PR now maps to the new `sleuth` client). Full suite green (79 suites / 1336 jest + 30 node).
  - **Caveat (not auto-applied):** the new mappings tag **newly-created** reminders and legacy `undefined`-clientId reminders (resolved at read time). Reminders already stamped `null` or `client-a` are **kept as-is** by design, so existing Client B/Client D/etc. tasks won't move buckets until re-stamped. A one-time re-stamp is a separate, opt-in step.

## 1.4.219 - 2026-07-15
- **Fix (#378): the 🐛 bug-report reaction filed GitHub issues with mangled titles.** `ChatModule#BuildBugReportIssueTitle` built the issue title from a blind `(text).slice(0, 15)` — 15 raw characters of the reacted Slack message, cut mid-token with markup unresolved. When a *show-reminders digest line* was reacted to, titles came out as `A.) <@U072BF6K4` (#374) and `B.) <https://ne` (#373) — a `<@U…>` mention and a `<https://…>` link sliced mid-token. Now reuses the shared, tested `SlackFormatUtils.ExtractCleanSummary(text, { maxLength: 72 })`, which resolves Slack markup (`<@U…>`→`@id`, `<url|label>`→`label`, `<!date…>`→fallback), strips quote blocks + `Key task(s):` boilerplate, collapses whitespace, and truncates readably. Guards both a blank message and the helper's reminder-specific `'Untitled reminder'` fallback (for input that strips to empty, e.g. a quote-only message) → `'Sleuth bug report'`. Reviewed via a Codex + agy `/consult` (both [Pass] on the approach; the `Untitled reminder` guard + quote-only test came from their [Should]). The full reacted message is still preserved verbatim in the issue body. Tests: markup-resolution regression (no raw `<@`/`<https`/`<!date`, length bounds), blank + quote-only fallbacks; existing 15-char assertion updated. [src/chat-module.js](src/chat-module.js). *(Symptom issues #373/#374 to be renamed/closed.)*

## 1.4.218 - 2026-07-15
- **Test (GH-337): end-to-end seam guard tying reminder synthesis to the digest render.** The 1.4.216/1.4.217 fixes are covered by unit guards, but nothing tied the *wiring* together. Added one integration test ([tests/reminders-integration.test.js](tests/reminders-integration.test.js)) that force-schedules a long (≥4-sentence) message through the **real** pipeline — analyzer → length-aware synthesis → `#ComposeReminderMessageAsync` (full original in a `>` blockquote) → append `Key task(s):\n• <synthesized>` → store — then renders the stored reminder through the **real** digest builder (`BuildCompactTextForReminder` → `ExtractCompactSummary`, the same path show-reminders uses) and asserts the line reads the synthesized task, never the quoted lead. Mutation-verified from **both** ends: reverting the digest fix (quote wins) reproduces the exact prod symptom and fails the test; removing the synthesized `Key task(s):` bullet from the synthesis assembly also fails it. Only the LLM output is mocked; the synthesis assembly and digest render are real. Full suite green (79 suites / 1329 jest + 30 node).

## 1.4.217 - 2026-07-15
- **Fix (GH-337): the reminder digest showed the raw quoted-message lead instead of the synthesized task.** For a long message, a reminder keeps the full original in a `>` blockquote **and** appends a synthesized `Key task(s):\n• …` bullet (v1.4.163, `6e4fafd`). `ExtractCompactSummary` (GH-337 Phase 3, `500470a`, 2026-07-03) returned the quoted-original excerpt **before** ever checking the `•` bullet — so whenever both were present, the digest rendered the raw quote lead while the scheduling confirmation had shown the clean task. Prod symptom: *"Get the Woocommerce plugins done"* surfaced in the daily digest as *"com. I'll follow the same method we used before on Client C. minor versions we have already tested…"*. Reordered so the synthesized Key-task bullet wins; the quoted-original excerpt remains the fallback for reminders without a bullet (a quoted line always starts with `>`, so a bare `•` line is only ever the appended task). Regression test added; the existing GH-337 quoted-excerpt tests (quote, no bullet) are unaffected. [src/reminders-display-utils.js](src/reminders-display-utils.js). *(Note: distinct from the 1.4.216 multi-task confirm fix — this is the display-layer bug behind the reported screenshot; the reminder in question was single-message auto-scheduled.)*

## 1.4.216 - 2026-07-15
- **Fix (GH-360): confirming a multi-task proposal stored the raw source message, not the synthesized task.** When a user confirmed a whole-thread task proposal (`:white_check_mark:`), `#HandleConfirmMultiTaskProposalAsync` set each reminder's text to `LiveSourceText || Candidate.title` — the *verbatim source Slack message* the task was extracted from, falling back to the title only if that message vanished. Since the source message essentially always exists, the synthesized title (`Candidate.title` — e.g. "Get the Woocommerce plugins done", exactly what the proposal showed and the user approved) was **discarded on every confirm**, and the full multi-paragraph chat message became `ReminderMessageText`, which the digest's `ExtractCompactSummary` then mangled into an unreadable excerpt (prod: a Client A plugin-update note surfaced as *"com. I'll follow the same method we used before on Client C. minor versions we have already tested…"*). The "edit-before-confirm" re-read that produced this was misconceived — it read the human source message (not an editable proposal field) and pasted it verbatim as the task — so it's removed; the reminder now uses the confirmed `Candidate.title` (WYSIWYG with the proposal). Proposal copy updated to stop promising an edit path that never worked. **This path had no confirm-flow test at all** (extraction fixtures used source text identical to the title, hiding the bug); added a regression test that confirms a proposal whose title differs from a long raw message and asserts the raw text never leaks into the reminder. Verified against production (reminder `fe00d1cc…`). [src/reminders-app-mention-handler.js](src/reminders-app-mention-handler.js).

## 1.4.215 - 2026-07-15
- **Fix (GH-367): `ask-reminders` could crash on a completion with a malformed timestamp.** `AssembleCandidates` emits `timestampMs: NaN` for a completion record whose `completedMs` isn't a number (and for an active reminder with an unparseable `CreatedOn`), and `NaN` slips through `FilterCandidates`' time guard (`NaN < start` / `NaN >= end` are both false). `RenderCitedCandidates` guarded the completed-timestamp render with `typeof === 'number'` — but `typeof NaN === 'number'`, so `new Date(NaN).toISOString()` threw `RangeError: Invalid time value`, taking down the whole command. Now gated on `Number.isFinite` (omits `completedAt:` rather than throwing). Regression tests added. [src/chat-commands/ask-reminders-command.js](src/chat-commands/ask-reminders-command.js).

## 1.4.214 - 2026-07-15
- **GH-367 Phase 2 (export enrichment) + Phase 3 (local "talk to reminders" skill).** Extends the deterministic query core (1.4.213) out of Slack and into a fast, zero-network local surface.
  - **Phase 2a — `clientId` on the reminders export.** `#BuildRebalanceReminderRecord` in [src/web-api.js](src/web-api.js) now surfaces `clientId` on every `format=rebalance` record: it prefers the value stamped at creation (GH-361), and **falls back to resolving it from `client-mapping` at export time** (new `#ResolveExportClientId`) so reminders created before stamping still carry a client — matching what the Slack Q&A path sees. Null (present, backwards-compatible) when no client matches; never throws the export.
  - **Phase 2b — bounded completions export.** New pure, unit-tested [deploy/reminders-export/completions-payload.js](deploy/reminders-export/completions-payload.js) (`BuildCompletionsContent`) turns the on-disk completion history into a bounded (`SLEUTH_COMPLETIONS_WINDOW_DAYS`, default 90d), deterministically-shaped `completions-<workspace>.json` with the same hourly-rounded `exportGeneratedAt` idempotency heartbeat as the active mirror. [deploy/reminders-export/publish-reminders-export.mjs](deploy/reminders-export/publish-reminders-export.mjs) refactored to a reusable `publishFile()` helper and now publishes **both** files (active first; a completions failure never sinks the active mirror). Reads the completed file directly from disk (same no-inbound-access pattern as the memories load). 8 new tests.
  - **Phase 3 — `talk-to-reminders` local skill.** New [skills/talk-to-reminders/](skills/talk-to-reminders/) (`SKILL.md` + `query-reminders.mjs`, symlinked into `~/.claude/skills`). The script reads the published mirror(s) and runs the **same `src/reminder-query-engine.js` core** the Slack command uses — deterministic membership by `--client` / `--user` / `--user-name` / `--keywords` / `--since|--days` (window resolved in the workspace tz), optional `--include-completed` for history — and prints the narrowed, cited candidate set; the model synthesizes the answer, never inventing rows. Zero network, admin-local (full-workspace visibility, no channel-privacy scoping needed off the Slack surface). Client filtering activates once the server republishes the enriched export.
  - Full suite green (**79 suites / 1324 jest + 30 node**); new files `tsc`-clean. See [PROJECT/2-WORKING/GH-367-RICHER-REMINDER-QUERIES.md](PROJECT/2-WORKING/GH-367-RICHER-REMINDER-QUERIES.md).

## 1.4.213 - 2026-07-15
- **`ask-reminders` now filters deterministically before the model, with channel-privacy scoping (GH-367 v1).** Instead of dumping the whole workspace reminder set into the LLM, the command parses the question into a `ReminderQuery` (assignee `@mentions`, client via `client-mapping`, a time window resolved in the workspace timezone), assembles candidates from the active queue + completion history, and **narrows them deterministically — channel-privacy → time → user → client — before any model call**. An empty result short-circuits with a canned "no matching tasks" reply and **no LLM call**; otherwise only the narrowed, id-citing set is handed to the Complex model to phrase. New pure modules [src/reminder-query-engine.js](src/reminder-query-engine.js) (`FilterCandidates` + `ResolveTimeWindow`, workspace-agnostic, no I/O) and [src/reminder-candidates.js](src/reminder-candidates.js) (`AssembleCandidates`, active+completed → normalized shape, completed-wins de-dupe). **Channel-privacy is fail-closed**: private/DM reminders are excluded from a public-channel query (the command's own channel is always allowed; an unknown channel is treated as private) via the new `SlackApp.IsChannelPrivateAsync`. Topic (e.g. "plugin upgrades") is left to the model over the narrowed set, not a deterministic keyword gate. Plan refined by a Codex + agy `/consult` plan-QA adjudicated to AGENTS.md; the candidate assembler (P1.3) was built via the xyz marathon harness. Tests: query-engine (14), assembler (5), ask-reminders wiring incl. private-channel exclusion + empty short-circuit; full suite green (78 suites / 1316 + 30 node). Fixes a latent shape bug in the old `ComposeContext` (it read `.Id`/`.ReminderText`, not the real `ReminderID`/`ReminderMessageText`). See [PROJECT/2-WORKING/GH-367-RICHER-REMINDER-QUERIES.md](PROJECT/2-WORKING/GH-367-RICHER-REMINDER-QUERIES.md).

## 1.4.212 - 2026-07-14
- **New `code-task` relay — ask Sleuth on Slack to change its own codebase via Claude Code Cloud (admin-only, DEFAULT OFF).** The reverse of the snapshot relay (which forwards Claude Code desktop → Slack): an admin mentions `@Sleuth code-task <freeform request>`, Sleuth runs a **Claude synthesis** pass to clean the request into a structured TaskSpec, then dispatches it to **Claude Code Cloud**, which opens a PR; the session/PR link is posted back into the originating Slack thread. Supports two trigger paths via `CODE_TASK_TRIGGER_MODE` (`desktop` | `github` | `both`): the *desktop* path drops a `code-tasks/<id>.md` file into the shared private repo for a laptop watcher to run `claude --remote`; the *github-native* path opens a labeled issue on the target repo for a Claude Code GitHub trigger to pick up. New files:
  - **[src/code-task-synthesis.js](src/code-task-synthesis.js)** — pure synthesis + rendering: loads the new AI assets, calls `WorkspaceAI.ProcessMessageWithJsonResponseAsync` pinned to a Claude model (`CODE_TASK_SYNTH_MODEL`, default `claude-sonnet-4-6`), normalizes the result into a `TaskSpec`, and renders the task markdown / `claude --remote` prompt / shared metadata header used to route feedback.
  - **[src/code-task-relay-module.js](src/code-task-relay-module.js)** — GitHub transport (Contents API PUT + issue POST), `ResolveCodeTaskConfig`, `DispatchCodeTaskAsync`, and the feedback poller (lists `code-tasks/acks/`, posts session/PR links to the origin thread). Lifecycle (first-run seed, restart resume, exactly-once, seen-set at `data/runtime/code-task-relay-seen.json`) mirrors [src/snapshot-relay-module.js](src/snapshot-relay-module.js). Gated identically: workspace `neochrome` + `CODE_TASK_RELAY_ENABLED` + `SLEUTH_RAG_GITHUB_PAT`.
  - **[src/chat-commands/code-task-command.js](src/chat-commands/code-task-command.js)** — the admin-gated handler (synthesize → dispatch → confirm), wired as the `code-task` route in [src/chat-module.js](src/chat-module.js); catalog entry added to [data/static/ai/command-catalog.json](data/static/ai/command-catalog.json) as **admin/high-risk, `CanExecuteWithIfl: false`** so `rmm ifl` can only suggest it, never auto-run it.
  - **[tools/code-task-cloud-trigger.js](tools/code-task-cloud-trigger.js)** — the dependency-free desktop watcher (opt-in via `code_task_cloud=true`, reuses the snapshot drop dir) that runs `claude --remote` and writes acks back; **[RELAY-SYSTEM/2026-06-20/code-task-relay-design.md](RELAY-SYSTEM/2026-06-20/code-task-relay-design.md)** — the design doc.
  - New AI assets [data/static/ai/code-task-synthesis-instructions.md](data/static/ai/code-task-synthesis-instructions.md) + [code-task-synthesis-schema.json](data/static/ai/code-task-synthesis-schema.json) (registered in `validate:ai`). Startup/shutdown wired in [src/app.js](src/app.js). Safety: the cloud session opens a PR from a `code-task/*` branch and never pushes to `main`/`development`. Tests: +22 across [tests/code-task-relay-module.test.js](tests/code-task-relay-module.test.js) and [tests/code-task-synthesis.test.js](tests/code-task-synthesis.test.js); full suite **1146/1146** green, `validate:ai` + `validate:commands` pass, new files `tsc`-clean.

## 2026-07-13
- **"Make Sleuth smart" marathon (GH-360/361/362) shipped — all 6 lanes approved, `marathon.complete`.** The full chain landed: **p1** (#361A) client/project identity stamped at creation + operator-defaults config block; **p2** (#361B) `ask-reminders` — conversational Q&A over live authoritative data; **p3** (#360) whole-thread → N proposed tasks, propose-and-confirm, Complex-tier model; **p4** (#361C) durable deterministic-first client/project map with zero-LLM-call reuse; **p5** (#362P1) deterministic proactive digest signals (gone-quiet, deadline-window collision, aging-without-owner); **p6** the end-to-end net-improvement acceptance test ([tests/marathon-360-361-362-e2e.test.js](tests/marathon-360-361-362-e2e.test.js)), which passed all 5 scripted steps confirming the phases actually hand data to each other (not just that each ships in isolation). p3 needed a widened artifact scope (the identity-wiring fix required touching `src/reminders-module.js`, outside its original allowlist) and extra review rounds; p5 needed extra rounds to close out a timezone-parsing bug and a diverged duplicate implementation. Full suite green (73 suites / 1263 tests + 30 node:test cases). Merged into `main` from `marathon/smart-sleuth-360-361-362-2026-07-10`.
- **Synced `main` and `development`.** `development` had accumulated 38 commits since the last sync (PR #359) — GH-358 (admin bug-report reaction, both phases), GH-338/348/349/351/352 ledger/doc confirmation, a `.gitignore` update, and a PDDA hygiene fix — merged into `main` via PR #363. Resolved 7 doc-only conflicts (`ROADMAP.md`, `MYRIAD-WEEK-2026-07-06.md`, and the five `GH-338/348/349/351/352` completed-docs) where both branches had independently recorded the same shipped status; combined `development`'s more detailed text with `main`'s already-correct `PROJECT/3-COMPLETED/` paths.

## 2026-07-10
- **Planning: "make Sleuth smart" program (GH-360 / GH-361 / GH-362) captured + a built, preflighted marathon.** Adjudicated a cross-model consult (Codex gpt-5.4 + agy, [relay-system/2026-07-10/smart-plan-360-361-131306](relay-system/2026-07-10/smart-plan-360-361-131306)) on the plan to end Sleuth's "compute → render → discard" pattern, and folded the findings into three GitHub issues + three PDDA working docs: **#361** identity stamping + operator-defaults config + `ask-reminders` over live authoritative data + durable deterministic-first project map ([PROJECT/2-WORKING/GH-361-CONNECT-THE-DOTS.md](PROJECT/2-WORKING/GH-361-CONNECT-THE-DOTS.md)); **#360** whole-thread multi-task inference ([PROJECT/2-WORKING/GH-360-MULTI-MESSAGE-INFERENCE.md](PROJECT/2-WORKING/GH-360-MULTI-MESSAGE-INFERENCE.md)); **#362** deterministic proactive digest signals ([PROJECT/2-WORKING/GH-362-PROACTIVE-LAYER.md](PROJECT/2-WORKING/GH-362-PROACTIVE-LAYER.md)). Each doc carries a `Swarm Preflight Contract` + acceptance criteria. Authored the executable 5-lane marathon (`#361 A → #361 B → #360 → #361 C → #362 P1`, ordered dependency chain) at [marathon-plans/smart-sleuth-360-361-362/](marathon-plans/smart-sleuth-360-361-362/) — briefs per lane, reviewers alternating codex/agy. **Built + preflighted, not fired** — `marathon.sh` commits to a branch; the operator launches (GUIDING-PRINCIPLES.md §8). No shipped code this iteration; planning + docs only.
- **Added marathon lane p6 — end-to-end net-improvement acceptance test — then fired the chain.** The five phase gates each mock their neighbors, so none of them prove p1-p5 actually *connect* (data one phase persists is data a later phase reads), only that each ships in isolation. Appended an "End-to-end net-improvement test" spec to [PROJECT/2-WORKING/GH-362-PROACTIVE-LAYER.md](PROJECT/2-WORKING/GH-362-PROACTIVE-LAYER.md) — a 5-row pre/post delta table (stamp → thread-inference → zero-LLM-call map reuse → ask-reminders citing real ids → digest signal citing the same ids) plus the scripted Jest scenario (`tests/marathon-360-361-362-e2e.test.js`, reusing the `tests/reminders-integration.test.js` mock pattern) and an optional manual live-Slack-connector companion leg (reusing the `scripts/slack-harness-post.js` `--execute` convention). Wired as lane **p6** (`depends_on: p4` → depends_on p5, reviewer agy) in [marathon-plans/smart-sleuth-360-361-362/MARATHON.yaml](marathon-plans/smart-sleuth-360-361-362/MARATHON.yaml) + a new brief. Verified `.xyz/bin/marathon-yaml` parses the 6-lane plan and `.xyz/utils/swarm-preflight.sh` still reports the GH-362 doc ready. **Fired** on branch `marathon/smart-sleuth-360-361-362-2026-07-10` via `.xyz/relay-automation/marathon.sh --plan marathon-plans/smart-sleuth-360-361-362/MARATHON.yaml --builder claude --pre-advance-cmd "npm test"`, running in background.

## 1.4.211 - 2026-07-06
- **Fix: flaky `web-api-workspace.test.js` fixed-port collision (GH-351, backfilled 2026-07-09; shipped via marathon automation on 2026-07-06, commit `578b3e7`).** The suite bound a real Express server on a hardcoded port (`19877`); parallel jest workers or a leftover process holding that port threw `EADDRINUSE` and failed 3 cases intermittently, unrelated to the code under test. Now binds an ephemeral OS-assigned port (`TestPort = 0`) and reads the actual bound port via `API.PortNumber` for its requests. Test-only; no product behavior change. See [PROJECT/2-WORKING/GH-351-FLAKY-PORT-TEST.md](PROJECT/2-WORKING/GH-351-FLAKY-PORT-TEST.md).
- **New: automatic hyphen/space command normalization for argument-invariant commands (GH-349, backfilled 2026-07-09; shipped via marathon automation on 2026-07-07, commit `d91f7ed`).** Previously only 4 command families hand-tolerated both hyphenated and spaced forms; every other zero-argument command had to match its `CommandRouter` pattern exactly or fall through to the LLM-based `rmm` resolver for a plain formatting mismatch. [src/command-intent-resolver.js](src/command-intent-resolver.js) now auto-derives hyphen↔space tolerance from `BuildCanonicalCommand`'s existing canonical-string switch, using a `Proxy`-sentinel argument-invariance check so optionally argument-bearing commands (`search-projects`, `test-github-sync`) are correctly excluded from normalization. Redundant hand-written `show-channel-model`/`clear-channel-model` regexes removed from [data/static/ai/command-normalization.json](data/static/ai/command-normalization.json) now that the generic mechanism subsumes them. See [PROJECT/2-WORKING/GH-349-HYPHEN-COMMAND-NORMALIZATION.md](PROJECT/2-WORKING/GH-349-HYPHEN-COMMAND-NORMALIZATION.md).
- **New: `scripts/baseline-import.js` — P3 baseline-import for pre-ledger reminders (GH-355).** Unblocks the P3 Phase 2 `summarize-week` read-path cutover. Reminders created before the event ledger was born (2026-06-17) have no `ReminderCreated` event, so the projection fold yielded `null` assignee/sourceChannel for them — a shadow-diff mismatch that blocked flipping `SUMMARIZE_WEEK_COMPLETED_SOURCE=projection`. The new one-shot, **idempotent** import scans BOTH `data/runtime/reminders/<ws>_reminders.json` (active) AND `<ws>_completed.json` (completed), skips reminders already seeded by a `ReminderCreated` or `BaselineReminderImported` event, and appends a `BaselineReminderImported` event for the rest — carrying every projection-critical field (`assigneeId`/`sourceChannelId`/`targetChannelId`/text/`dueAt`/state) plus the Phase-4 rebuild fields (`originalSenderId`/`originalMessageId`/`originalThreadTs`/`originalChannelName`/`ignoreSnooze`), and preserving the reminder's original `CreatedOn` as the event `ts` (per-workspace monotonicity). Handles both PascalCase (active store) and camelCase (completed store) field names. CLI: `--repo-root`, `--workspace`, `--write` (default dry-run), `--json`. Also fixes the `BaselineReminderImported` case in [deploy/reminders-export/events-projection.js](deploy/reminders-export/events-projection.js) to map `githubUrls` (previously dropped, unlike the `ReminderCreated` case). Validated against real prod `neochrome` data: the summarize-week shadow-diff for two post-floor weeks went from 11 null-field mismatches to **0** (only the documented ±1ms `completedMs` divergence remains). Fixture-backed tests in [tests/baseline-import.test.js](tests/baseline-import.test.js) + [tests/events-projection.test.js](tests/events-projection.test.js); full suite green (1198). Built via marathon swarm (codex builder + agy reviewer). **Not yet a cutover** — the read path stays on `CompletionStore`; running the import on prod + flipping the flag is a separate, human-gated step. See [PROJECT/1-INBOX/GH-355-P3-BASELINE-IMPORT.md](PROJECT/1-INBOX/GH-355-P3-BASELINE-IMPORT.md).

## 1.4.210 - 2026-07-06
- **Fix: snapshot relay enable flag is now redeploy-durable (`SNAPSHOT_RELAY_WORKSPACES`).** The P2 snapshot→Slack relay was gated only on the per-workspace `SNAPSHOT_RELAY_ENABLED` field in `data/runtime/workspaces/<ws>.json` — a file a redeploy/restore can overwrite, silently reverting the relay to OFF (observed 2026-07-06: the flag set live on 2026-06-18 had reverted to `false`). [src/snapshot-relay-module.js](src/snapshot-relay-module.js) now honors a durable env allowlist **`SNAPSHOT_RELAY_WORKSPACES`** (comma-separated workspace names) as the canonical enable path — env lives in the server's `.env.runtime`, which survives redeploys — while keeping the legacy `neochrome` + `SNAPSHOT_RELAY_ENABLED===true` config path for backward compatibility (`enabled = envAllowlist.includes(workspace) || (workspace==='neochrome' && WorkspaceInfo.SNAPSHOT_RELAY_ENABLED===true)`). No behavior change when the env is unset. [tests/snapshot-relay-module.test.js](tests/snapshot-relay-module.test.js) adds 3 cases (env enables despite flag=false; env excluding the workspace stays disabled; legacy flag path still works when the env is unset). Full suite green (1195).

## 1.4.209 - 2026-07-03
- **New: show-me renders ranked reminders as individual reactable, permalinked messages (GH-338, backfilled 2026-07-09; shipped same-day in commit `2c8ee7d`, missed at the time).** `show-me` previously posted one consolidated AI-text blob — items couldn't be checkmark-closed and had no link to the source task. Now reuses the same shared renderer as `show reminders for @user`: the AI returns an ordered `[{ ReminderID, rationale }]` list instead of prose, validated 1:1 against the input set with a deterministic deadline-specificity fallback on any hallucinated/dropped/duplicate ID; top 5 (named constant), bucketed by due date (today → upcoming → older), each posted via `PostBucketedReminderSectionsAsync` as its own reactable/permalinked message with the AI rationale appended as a sub-line. Backward compatible — the five other `PostBucketedReminderSectionsAsync` callers pass no annotation map and render byte-for-byte unchanged. Discovered already-implemented-but-undocumented during a 2026-07-09 marathon run; added 2 regression tests (hallucinated-ID fallback, per-reminder reactable metadata in ranked order) rather than duplicating working code. See [PROJECT/2-WORKING/GH-338-SHOWME-COMMAND.md](PROJECT/2-WORKING/GH-338-SHOWME-COMMAND.md).
- **New: GH-337 Phase 3 — compact digest excerpting (backfilled 2026-07-09; shipped same-day in commit `500470a`, missed at the time).** Daily digest / show-reminders / rebalance export now render a trimmed excerpt of the quoted original message instead of the raw blob: first ~3 sentences, greeting/signoff edge lines trimmed (#29), a minimum-useful-length floor so terse messages don't collapse to junk like "Hi. Thanks." (#193), and a trailing ellipsis only when actually truncated (#3). Excerpting lives in the shared display helper ([src/reminders-display-utils.js](src/reminders-display-utils.js): `ExtractQuotedOriginalExcerpt` + helpers) so digest, show-reminders, and rebalance export stay consistent; legacy reminders with no quoted block keep the old bullet/first-line rule. 3 Phase-3 tests added to `tests/reminders-display-utils.test.js`; 23/23 green, tsc-clean. Completes the GH-337 epic (all 4 phases now shipped); discovered undocumented via a marathon-plan preflight sweep. See [PROJECT/1-INBOX/GH-337-REMINDER-TASK-TEXT.md](PROJECT/1-INBOX/GH-337-REMINDER-TASK-TEXT.md).
- **Fix: `ask-self` ingest's architecture-summary generator had two silent bugs (GH-347).** Investigating whether the newly-installed `codebase-memory-mcp` graph index could improve `ask-self` (`src/rag/`) surfaced two gaps in `buildArchitectureSummary()` ([src/rag/ingest.mjs](src/rag/ingest.mjs)): (1) the module inventory only scanned top-level `src/*.js` plus a hardcoded `src/rag/` special case, silently missing `src/chat-commands/` (28 files — the single largest source package), `src/ai-providers/`, and `src/plugins/`; (2) the command feature-map regex-matched `if (/pattern/.test(...))` branches in `chat-module.js`, an extraction pattern that predates the CommandRouter/catalog refactor and matched **zero** real command branches today. Fixed with a recursive `collectSourceFiles()` walk (now finds all 84 `.js`/`.mjs` files across every subdirectory) and by reading `data/static/ai/command-catalog.json` directly (55 commands with real `Id`/`Permission`/`Description`) plus a new real HTTP route extraction from `src/web-api.js` (16 routes, with a `req.get('host')` false-positive caught and filtered). No change to the live query path (`src/rag/index.js`) or runtime behavior — offline ingest tooling only. Live graph-tool calls at ingest time turned out to be infeasible (`codebase-memory-mcp` is only reachable as an MCP tool inside an agent session, not importable by an offline script), so this uses graph-informed fixes rather than a live dependency; see [PROJECT/3-COMPLETED/GH-347-ASK-SELF-GRAPH-INTEGRATION.md](PROJECT/3-COMPLETED/GH-347-ASK-SELF-GRAPH-INTEGRATION.md) for the full research and two deferred follow-ups.

## 1.4.208 - 2026-07-02
- **Fix: `search-web` and `search-gemini` reverse-order aliases missing from the command catalog.** [data/static/ai/command-catalog.json](data/static/ai/command-catalog.json) `Aliases` for `web-search` and `gemini-search` didn't include the reverse-order phrasings the provider registry already recognized, so RMM/`rmm ifl` fell through to LLM chat instead of resolving them deterministically. Added `search-web` and `search-gemini` to align the catalog with the registry. (PR #345)

## 1.4.207 - 2026-07-02
- **New: read-only reminders dashboard.** Admin-authenticated, read-only Gantt-style view of a workspace's reminders, served from the existing Sleuth web server and reusing the admin login/session (no new credentials). Backend: `GET /admin/dashboard/workspaces` (workspace selector) and `GET /admin/dashboard/reminders?workspace=NAME` in [src/web-api.js](src/web-api.js) — flat, display-ready rows (task, assignee, assignor, due date, completed date), merging completed dates from workspace completion history and folding in completion-only records so finished tasks still appear; both routes sit behind the existing admin-session middleware. Frontend: [public/admin/reminders.html](public/admin/reminders.html) — workspace selector, sortable table with per-row Gantt-style timeline bars, case-insensitive search, refresh button, and URL-persisted search/sort/workspace state (bookmarkable views); linked from the admin home page. Documented in [docs/web-api.md](docs/web-api.md); [tests/web-api-dashboard.test.js](tests/web-api-dashboard.test.js) covers listing, field mapping, completed-merge, completion-only fold-in, validation, and auth enforcement (7 cases). (PR #340)

## 1.4.206 - 2026-07-02
- **New: admin `send to github` command (GH-341).** Workspace admins can run `@Sleuth AI send to github` (optional `: title`) at the end of a Slack thread to file a GitHub issue on `NeochromeTeam/sleuth-app` with the thread transcript, permalink, workspace/channel metadata, and any in-thread GitHub refs as evidence. Reuses `CaptureThreadAsync` ([src/thread-memory.js](src/thread-memory.js), now with optional `excludeMessageTs` so the command line itself is omitted), workspace `GITHUB_PAT`, and the same `fetch` auth pattern as [src/github-comment-relay.js](src/github-comment-relay.js). Handler: [src/chat-commands/send-to-github-command.js](src/chat-commands/send-to-github-command.js); routed in [src/reminders-app-mention-handler.js](src/reminders-app-mention-handler.js) alongside the other GitHub admin commands. Catalog entry + tests in [tests/send-to-github-command.test.js](tests/send-to-github-command.test.js).

## 1.4.205 - 2026-06-24
- **Reminder task-text quality — FYI synthesis + unified display source (GH-337, Phases 1/2/4).** A long FYI/status note used to schedule a reminder whose "Key task(s)" bullet was the *entire message verbatim*, while the `:wrench:` triage view of the same message showed the analyzer's clean extracted task — the two disagreed because the auto-scheduled path ran a mutating override that overwrote every candidate's `reminder_message` with the whole normalized message, and the triage path didn't.
  - **Phase 1 — unified task-text source.** Deleted the mutating `reminder_message` override in [src/reminders-module.js](src/reminders-module.js). The verbatim-vs-synthesized choice now lives entirely in `#SelectReminderTaskText`, the single chokepoint that the digest "Key task(s)" bullet, the "Tasks for …" feedback list, and the `:wrench:` triage candidate list all funnel through (passing the same normalized original text). Same message → same bullet on every surface, by construction. With synthesis off this reproduces the prior output byte-for-byte.
  - **Phase 2 — two-segment, length-aware synthesis settings.** Replaced the single `REMINDER_TEXT_SYNTHESIS` master flag with two independent segment flags in [src/reminders-ai-pipeline.js](src/reminders-ai-pipeline.js), routed by sentence count (`LONG_MESSAGE_SENTENCE_THRESHOLD = 4`): **`REMINDER_TEXT_SYNTHESIS_NORMAL`** (< 4 sentences, default **OFF** — keep everyday tasks verbatim) and **`REMINDER_TEXT_SYNTHESIS_LONG`** (≥ 4 sentences, default **ON** — collapse long FYI noise to the buried task). The synthesized text reuses the analyzer's existing brief (`reminder_message`, with the existing over-compression fallback to the quoted actionable span) — **no new LLM call**. The verbatim original is still preserved in the reminder blockquote regardless of setting. `REMINDER_TEXT_SYNTHESIS`, if explicitly set, is honored as a deprecated master override of both segments for back-compat. The force-schedule manual-task LLM call is now gated per-segment, so it's skipped (not wasted) on short messages.
  - **Phase 4 — telemetry to tune the threshold.** The existing `reminder display source:` log line now also emits `msg_len`, `sentences`, `segment`, `synthesis`, and a derived `actionable_span_ratio` — one structured line per scheduled message, no raw message text — so the 4-sentence split can be confirmed against real data before defaults are locked.
  - **Deferred:** Phase 3 (daily-digest excerpting / prefix-suffix trim / min-length floor, folding #193/#3/#29) is a separable display-layer change to the shared renderer in [src/reminders-display-utils.js](src/reminders-display-utils.js) (also used by show-me + the rebalance export) and lands on its own. Tests: rewrote the `IsTextSynthesisEnabled` suite into a `text-synthesis settings (GH-337 Phase 2)` block in [tests/reminders-ai-pipeline.test.js](tests/reminders-ai-pipeline.test.js) covering the master override, per-segment defaults, `CountSentences`, `IsTaskSynthesisEnabledForText` routing/boundary, and `DescribeSynthesisRouting`; existing verbatim integration tests (all short/normal-segment messages) stay green.
  - **QA:** ran an automated `/relay-xyz` Codex review of the change ([relay-system/2026-06-24/gh-337-task-text.md](relay-system/2026-06-24/gh-337-task-text.md)). Codex passed the routing/`actionable_span_ratio`/legacy-override/fallback logic and found two divergences in the `:wrench:` triage **diagnostic** surface (not the shipping digest/feedback path): a triage-vs-scheduled candidate-dedup gap (declined — triage deliberately shows raw candidates) and an enriched-reply triage source mismatch (deferred → #339). Added two force-schedule integration tests exercising `REMINDER_TEXT_SYNTHESIS_LONG` in both directions (a ≥4-sentence message synthesizes by default; `_LONG=off` keeps it verbatim with no LLM call). The long-unpunctuated-run-on heuristic and the enriched-reply triage parity are tracked in #339.

## 1.4.204 - 2026-06-23
- **Fix: asking *about* the `remember above` command no longer silently runs it.** The route matcher in [src/reminders-app-mention-handler.js](src/reminders-app-mention-handler.js) was unanchored (`/\bremember\s+above\b/i`), so any message merely *containing* the phrase fired a real thread-memory write — e.g. `@Sleuth ask-self what is and how does the remember above command work?` returned "Remembered. N messages…" and (because the reminders handler runs before ChatModule, [src/app.js](src/app.js#L306)) shadowed the anchored `ask-self` route entirely. Replaced it with `REMEMBER_ABOVE_PATTERN` — `/^\s*(?:<@[^>]+>\s*)?(?:please\s+)?remember\s+above\b[\s.!?]*$/i` — which requires the message to *be* the standalone command (after the bot mention + optional "please"), not contain it. Anchored both ends on purpose (not just the tail, like `TASK_ABOVE_SHORTHAND_PATTERN`) because a false positive here is a write, not a suggestion: `what is remember above?` and `ask-self explain remember above` no longer match. New regression suite [tests/remember-above-routing.test.js](tests/remember-above-routing.test.js) (14 cases) locks both directions; the 24 `tests/thread-memory.test.js` handler tests are unchanged and green.

## 1.4.203 - 2026-06-22
- **`remember above` confirmation now names the command that ran.** The success reply in [src/chat-commands/remember-above-command.js](src/chat-commands/remember-above-command.js) changed from `Remembered. N messages, M participants.` to `Remembered. N messages, M participants. (via \`remember above\`)`. Echoing the matched command makes it unambiguous that a real deterministic write happened (not a hallucinated chat reply) and which command triggered it — directly addressing a case where an `ask-self …` question that merely *contained* the phrase "remember above" was silently captured by the command. (Routing root-cause — the unanchored `/\bremember\s+above\b/i` matcher in [src/reminders-app-mention-handler.js](src/reminders-app-mention-handler.js#L340) — is noted separately and not changed here.) Updated the two affected assertions in [tests/thread-memory.test.js](tests/thread-memory.test.js).

## 1.4.202 - 2026-06-21
- **New: Sleuth MCP connector for Claude Desktop** ([mcp/](mcp/)). A standalone [Model Context Protocol](https://modelcontextprotocol.io) server, spoken over stdio, that lets Claude Desktop (or any MCP client) **query Sleuth reminders** and run **live read-only queries against the connected Slack workspace**. Separate process from the app — it never opens a Slack socket and never mutates state.
  - **Reminder tools** read straight from the JSON Sleuth owns (`data/runtime/reminders/<workspace>_{reminders,completed}.json`) rather than constructing a `RemindersModule` (which would need a live socket): `list_workspaces`, `query_reminders` (filter by state/assignee/channel/text/due-window), `get_reminder`, `list_completed_reminders` (completion history window), `reminder_stats`.
  - **Live Slack tools** use the workspace `LIVE_TOKEN` via a standalone `@slack/web-api` `WebClient` with a bounded timeout + capped retries (fail fast, never hang the client): `slack_list_channels`, `slack_channel_history`, `slack_thread_replies`, `slack_list_users`, `slack_user_info`. All read-only; full-text message search is intentionally omitted (needs a user token Sleuth doesn't hold).
  - **Consistency with the app:** reuses `src/workspaces.js` for path conventions, name parsing, and the validating loader. Workspace/reminder roots both honor a `SLEUTH_DATA_DIR` override so the connector can run off-checkout (e.g. a server deploy), defaulting to `<repo>/data/runtime`. Implemented in ESM under `mcp/` (outside `src/`, so the `tsc` include is unaffected).
  - **Tooling:** new deps `@modelcontextprotocol/sdk` + explicit `@slack/web-api`; new scripts `npm run mcp` (launch) and `npm run mcp:smoke` (self-contained stdio handshake + reminder-tool assertions against throwaway fixtures — 10/10 passing). Setup + Claude Desktop `claude_desktop_config.json` snippet in [mcp/README.md](mcp/README.md). `npm run build`, `validate:fsm`, `validate:commands`, `validate:ai` all clean; no existing app behavior changed.

## 1.4.201 - 2026-06-21
- **Demo-UX: softened the `rmm ifl` execution confirmation.** The auto-run message in [src/chat-commands/rmm-command.js](src/chat-commands/rmm-command.js) changed from the jargony `*RMM IFL:* executing \`<command>\`` to **`On it — running \`<command>\``** — clearer for live sales demos (the `rmm ifl` / "I Feel Lucky" path, now reachable via the broadened Phase 1 aliases, is the one prospects see). Behavior is otherwise unchanged. Updated the two assertions in [tests/chat-module.integration.test.js](tests/chat-module.integration.test.js) (execute path posts it) and [tests/rmm-help-regression.test.js](tests/rmm-help-regression.test.js) (suggest path does not). Affected suites 68/68; `tsc` clean for the touched file.

## 1.4.200 - 2026-06-20
- **Phase 1 of the command near-miss plan — the "I Feel Lucky" alias, broadened for demo UX.** A single declarative `RegexAliases` entry on the `rmm-ifl` command in [data/static/ai/command-catalog.json](data/static/ai/command-catalog.json) now routes `ifl …`, `ifl rmm …`, `i feel lucky …`, `i'm feeling lucky …`, and `feeling lucky …` to the existing `rmm ifl` execute path (resolve plain English → auto-run the matched command when it's IFL-eligible). Fixes the original dead-end (`@Sleuth ifl rmm switch model to opus 4.8` returned a generic chat reply because the only recognized forms were `rmm` / `rmm ifl`). **No new code** — rides the existing catalog-regex-alias mechanism; rollback is deleting the entry.
- **Why broad (not just `ifl rmm`):** deliberately covers the natural spelled-out phrasings so a live sales-demo presenter can't "miss" — a UX/demo requirement, not over-engineering (`/ponytail`-reviewed: breadth kept, implementation held to one regex + test with the prefix alternation collapsed). A `\b` guard prevents words like "iflation" from matching, and a bare prefix with no request falls through to chat.
- Tests: new `rmm-ifl RegexAliases (live catalog)` block in [tests/catalog-regex-aliases.test.js](tests/catalog-regex-aliases.test.js) — 6 phrasings route to `rmm ifl` capturing the request only (redundant `rmm` stripped), plus negative guards (`iflation`, bare `ifl`, `i feel great`). `validate:commands` green; alias + chat-module + integration + rmm-regression suites 140/140; `tsc` clean for touched files.

## 1.4.199 - 2026-06-20
- **Phase 0 of the command near-miss plan — a no-LLM "near-miss probe" to measure the dead-end rate before building the AI recovery tier.** When an `@`-mention matches no command and every deterministic route + web-search auto-route declines, [src/chat-module.js](src/chat-module.js) now emits one best-effort log line at the generic-chat fallthrough seam (`#EmitNearMissProbeAsync`): workspace, channel, user, the top deterministic candidate id, and its `ScoreCommandEntry` score — the cheap signal that separates "wrong syntax for a real command" (high score) from genuine off-topic chat (~0). **Metadata only (no raw message text)**, no model call, no reply, no behavior change; fire-and-forget and `.catch`-guarded so a probe failure can never affect the chat fallthrough. Temporary measurement scaffolding — disable by reverting, not via a permanent flag.
- **New `RetrieveScoredCandidates(text)` in [src/command-intent-resolver.js](src/command-intent-resolver.js)** — surfaces the deterministic `{ Entry, Score }` pairs that `RetrieveCandidateCommands` computes but discards, loading catalog assets on demand. Used by the probe now and the planned Phase 2-lite deterministic "did you mean?" tier. Test in [tests/command-intent-resolver.test.js](tests/command-intent-resolver.test.js): the score is exposed, sorted high→low, and a wrong-syntax near-miss ("switch model to gpt-5") ranks well above genuine chat.
- **Rationale (worth-it review, [PROJECT/1-INBOX/COMMAND-NEAR-MISS-AI-FALLBACK.md](PROJECT/1-INBOX/COMMAND-NEAR-MISS-AI-FALLBACK.md)):** real usage is "occasional, a few users" with no miss-logging today, so the LLM tier's benefit was asserted, not measured. Phase 0 measures it for ~the cost of a log line; the count gates whether Phase 2-full / 3 / 4 earn their carrying cost. `/ponytail`-reviewed before commit (cut a kill-switch flag, a preview mode, and 4 speculative log fields — 60 lines → 18). Suites green (93/93 across resolver + chat-module + integration + rmm-regression); `tsc` clean for the touched files (6 pre-existing errors in the unrelated `snapshot-relay-module.js` remain).

## 1.4.198 - 2026-06-17
- **Quieted the recurring `not_in_channel` startup-notification error.** When the bot isn't a member of a workspace's reminder channel, `PostStartupNotificationAsync` ([src/app.js](src/app.js)) caught `not_in_channel` / `channel_not_found` and logged it at **ERROR** on every startup (19+ occurrences in prod for the `planning` workspace), raising false alerts. These are configuration conditions, not faults — they now log an actionable **WARN** ("the bot is not in #<channel>; invite it to enable startup notifications") while genuinely unexpected failures stay ERROR. Behavior is otherwise unchanged. NOTE: the actual resolution is operational — invite the bot to the channel (`C000EXAMPLE7` in `planning`); this change only stops the noise.
- **P3 Phase 2 — staged summarize-week cutover (read-path), behind a flag, DEFAULT OFF.** `#HandleSummarizeWeekAsync` ([src/reminders-app-mention-handler.js](src/reminders-app-mention-handler.js)) can now source the "Completed this week" list from the non-authoritative event ledger via `summarizeWeekFromEvents(...)` instead of the `CompletionStore`, gated on `SUMMARIZE_WEEK_COMPLETED_SOURCE=projection`. **Unset/anything-else = current behavior, byte-for-byte** — deploying this changes nothing until the flag is flipped, which stays gated on a clean shadow-diff (window starting after the ledger's birth). The projection path is wrapped so any error falls back to the authoritative store, and the "Still open" section continues to read the live pending queue (only completions are switched, since that's what the shadow-diff validates). Adds a public `RemindersModule.ReadAllEventsAsync()` and injects it into the handler. Projection completed-rows are field-compatible (`summary`/`assigneeID`/`completedMs`) so rendering is unchanged. New handler test proves the source switches under the flag (store row deliberately differs and must not appear); `tsc` clean; suite 1118/1118 + node:test 30/30.
- **Test: close the Phase 1 deferred gap — `ReminderSnoozed` ledger emission.** Added a fake-timer behavioral test to [tests/reminders-event-emission.test.js](tests/reminders-event-emission.test.js) that drives the natural (non-forced) 30s check cycle on a configured snooze day, so the snooze-day gate (`overdue → snoozed → advanced → scheduled`) fires, and asserts a `ReminderSnoozed` event (`payload.by`, `payload.until`) lands in the non-authoritative ledger. Force mode bypasses snooze, so this path was previously untested (deferred at Phase 1 per Reviewer). The emission suite now covers all five lifecycle types — Created/Scheduled/Completed/Snoozed/Cancelled — 4/4 green. Restores real timers before polling the ledger (the poll helper relies on `Date.now()`/`setTimeout`, frozen under fake timers).

## 1.4.197 - 2026-06-16
- **P3 Phase 2 — summarize-week projection + shadow-diff harness.** Additive only; no existing tracked behavior changed. Three new files:
  - **New [src/summarize-week-projection.js](src/summarize-week-projection.js)** — pure `summarizeWeekFromEvents(events, { weekStartMs, weekEndMs })` returning `{ completed: WeekCompletedRow[], open: ReminderRecord[] }`. Window is `[weekStartMs, weekEndMs)` (inclusive start / exclusive end), matching `CompletionStore.GetCompletedBetween` semantics. `completed` rows are field-compatible with `CompletionRecord` (`assigneeID`, `sourceChannelID`, `dueDate`, `completedMs`), sorted oldest-first. `open` is everything not cancelled or completed. No I/O, no Slack/GitHub calls — a pure fold over the event log via the existing `FoldReminders` from `events-projection.js`.
  - **New [scripts/summarize-week-shadow-diff.js](scripts/summarize-week-shadow-diff.js)** — dev CLI + exportable `computeShadowDiff(projected, stored)`. Loads events JSONL + CompletionStore JSON from disk, applies the same `[start, end)` window, runs both the projection path and the stored path, reports mismatches (missing / extra / differing rows by `reminderId`) as structured JSON. Exit 0 = clean diff; exit 2 = mismatch found (enables CI-style usage). Known expected divergence: `completedMs` may differ by milliseconds between `Date.now()` (CompletionStore call site) and `Date.parse(payload.completedAt)` (set instants earlier); a small `completedMs` diff is informational, not a data-loss indicator.
  - **New [tests/summarize-week-projection.test.js](tests/summarize-week-projection.test.js)** (`node:test`, 13/13) — covers: completed-in-window selection (inclusive start / exclusive end), completed row field mapping to `CompletionRecord` shape, inclusive start boundary, exclusive end boundary, open-set derivation (created/scheduled minus completed/cancelled), oldest-first sort, determinism, `computeShadowDiff` clean diff, missing row, extra row, field mismatch with both values, CLI structured-JSON output, CLI exit-2 on planted mismatch.
- **JSDoc typedef fix in [deploy/reminders-export/events-projection.js](deploy/reminders-export/events-projection.js)** — added `@typedef {Object} ReminderRecord` with all 18 fields; annotated `MakeReminderRecord`, `ApplyEvent`, `FoldReminders`, `foldActive`, `foldCompleted` with typed signatures; changed `Event.payload` from `{Object}` to `{any}`. Resolves all pre-existing `tsc` errors in this file that were introduced with Phase 1. `tsc` now clean.
- **CI fix: the three `node:test` suites no longer break `npm test`.** Jest's `testMatch` (`**/tests/**/*.test.js`) globbed in the Phase 1/2 `node --test` suites ([tests/event-store.test.js](tests/event-store.test.js), [tests/events-projection.test.js](tests/events-projection.test.js), [tests/summarize-week-projection.test.js](tests/summarize-week-projection.test.js)) and reported each as "suite failed to run" — red CI on `npm test`. Added `testPathIgnorePatterns` for those three files and a `test:node` script; `npm test` now runs Jest **then** `node --test` (30/30) so both runners gate CI. No source change.
- Next step (supervised, human-gated): run `summarize-week-shadow-diff` against a real calendar week of workspace data; if the diff is clean, proceed to the cutover of `#HandleSummarizeWeekAsync` to read from the projection. Phase 3/5 (authority flips) are behind the stop-and-re-decide gate.

## 1.4.196 - 2026-06-15
- **P3 Phase 1 — wire the non-authoritative event ledger into the FSM (emission live).** Builds on 1.4.192 (which landed the unwired EventStore + projections). The reminder FSM now emits lifecycle events into the append-only ledger as a **best-effort side log**: emitted AFTER the in-memory mutation (mutate-first leads), fire-and-forget, never awaited, wrapped so an `append()` failure can **never block or fail a reminder transition** (no fsync; the log may lag/be lossy). Five additive edits in [src/reminders-module.js](src/reminders-module.js): `#TransitionReminderState` emits `ReminderScheduled`/`ReminderCompleted`/`ReminderSnoozed`/`ReminderCancelled` via a new `#EmitTransitionEvent` + `#EmitLifecycleEvent` helper (mirrors the `#RecordCompletion` fire-and-forget idiom — no-op before store init, try/catch + rejection handler), and `#MakeScheduledReminder` emits `ReminderCreated` **plus a paired `ReminderScheduled`** (guarded on `ShouldPostOn`, `via:'created'`) so a projection recovers a new reminder's initial scheduled state + due date from the log alone. Store created in `StartAsync` under `data/runtime/events/<workspace>_events.jsonl`; nothing reads it back yet (no boot dependency).
- **Built + reviewed via an automated cross-model relay** (`relay-system/2026-06-15/`): Claude Producer ⇄ **Codex** Reviewer, driven headlessly. The independent Codex review caught a real Blocker the same-model author had rationalized away — a born-`Scheduled` reminder emitting only `ReminderCreated` (no due date on replay) — which is the paired-`ReminderScheduled` fix above. Closed **Approved** at Round 2.
- Tests: new [tests/reminders-event-emission.test.js](tests/reminders-event-emission.test.js) (3/3) — a real completion is mirrored to the ledger while the transition still succeeds; a new reminder yields `ReminderCreated` + ordered `ReminderScheduled` with the due date; a cancellation yields `ReminderCancelled` and still cancels. `validate:fsm` green; `tsc` clean. **Deferred (non-blocking, per Reviewer):** a fake-timer behavioral test for `ReminderSnoozed` (the snooze-day gate path); it is textually covered by the shared transition mapper. Additive only; no existing tracked behavior changed.

## 1.4.195 - 2026-06-15
- **P3 Phase 1 (NON-authoritative counter-view) — first production code: the EventStore + projection halves, unwired.** Per the [P3 plan](PROJECT/2-WORKING/P3-EVENT-SOURCED-CORE.md) Phase 1 counter-view (resume scope: non-authoritative side ledger, mutate-first stays, no fsync, no FSM wiring yet), this lands the two independently-testable, additive halves with **zero change to existing runtime behavior**:
  - **New [src/event-store.js](src/event-store.js)** — non-authoritative append-only event store writing `<workspace>_events.jsonl`. `createEventStore({ rootDir })`; `append(workspace, event)` is best-effort and **never rejects** (resolves `{ok:false, error}` on failure so a lagging/failed append can never block or fail a reminder transition), serializes per-workspace via the [src/completion-store.js](src/completion-store.js) write-chain idiom generalized to a `Map<workspace, Promise>`, auto-assigns `id`/`v`/`ts` when absent, validates against the closed event enum + required payload keys before writing (writes nothing on invalid shape), and `readAll(workspace)` is corrupt-tail-tolerant. No `fsync` (Phase 1 scope).
  - **New [deploy/reminders-export/events-projection.js](deploy/reminders-export/events-projection.js)** — pure deterministic `foldToRebalanceShape(events, opts)` (plus `foldActive`/`foldCompleted`), folding the event log into the rebalance export envelope (shape matched to the live `?format=rebalance` view); unknown event types are skipped with a warning, never thrown.
  - **New [scripts/replay.js](scripts/replay.js)** — read-only dev CLI: `node scripts/replay.js <events.jsonl> [--view rebalance|active|completed]` folds a log to a view as JSON (the `replay` inspector the plan calls for).
- **Built via the `xyz`/`tick` multi-agent coordinator** as a two-lane parallel build (event-store lane ∥ projection+replay lane), each lane coded to a pinned event-schema contract, 90% work-bounded concurrency, zero file collisions. The coupled piece — emitting events at `#TransitionReminderState` in [src/reminders-module.js](src/reminders-module.js) — was deliberately deferred (can't be lane-split; next step via a producer/reviewer relay).
- Tests: +2 new suites — `node --test tests/event-store.test.js` (9/9: append success, per-workspace ordering/isolation, invalid-event rejection, append-failure-non-fatal, corrupt-tail tolerance) and `node --test tests/events-projection.test.js` (8/8: fold determinism, completed-in-window, rebalance shape, unknown-type tolerance, replay CLI smoke). Additive new files only; no existing tracked file modified; no runtime behavior change.
## 1.4.194 - 2026-06-16
- **Fix: a single scheduled reminder rendered its task as N identical bullets.** When the GPT analyzer extracted multiple reminder candidates that all shared one `scheduling_trigger` (the normal shape for a single multi-item message — e.g. "WEEK & PROJECT items: 1.) … 2.) … all due Friday at 3 PM"), the confirmation message showed the **same task repeated once per candidate** — "1 Slack reminder has been scheduled" followed by 3 byte-identical bullets. Only one reminder was ever queued (the header count was correct); the duplication was purely in the rendered bullet list. Root cause: with AI title synthesis OFF (the default — `REMINDER_TEXT_SYNTHESIS` unset), the display-text override in [src/reminders-module.js](src/reminders-module.js) rewrites **every** candidate's `reminder_message` to the identical original message, so the per-candidate bullet loops in both the "Key task(s)" reminder body and the "Tasks for …" feedback message emitted the same line N times.
- **Dedupe candidates on their rendered identity.** Immediately after the display-text override, `AnalysisResult.reminders` is now filtered to unique `scheduling_trigger` + displayed-task-text pairs, so each distinct bullet appears exactly once across the queued reminder text and the confirmation message. No-op when synthesis is ON and candidates carry distinct titles; correctly collapses genuine duplicate extractions either way. The trigger-grouping, date extraction, dedup, and queueing downstream are unchanged — still one reminder per trigger group.
- Tests: +1 regression in [tests/reminders-integration.test.js](tests/reminders-integration.test.js) — three candidates sharing one trigger with synthesis OFF now produce a single confirmation bullet and one persisted reminder (verified failing pre-fix with `Received: 3`). Reminder suites green (86/86 across integration, module, and AI-pipeline).

## 1.4.193 - 2026-06-13
- **Version + changelog catch-up for the recall keyword-leg behavior change.** Commit `2de35ee` switched the hybrid recall keyword leg to match against the **channel name** instead of the message text ([src/thread-memory.js](src/thread-memory.js)) — a user-visible recall behavior change that shipped without a `package.json` bump. Formalizing it here per [AGENTS.md](AGENTS.md) versioning rules. Rationale: the channel a thread was captured in is the strongest topical signal for short entity queries (e.g. "Client B" surfaces every thread in `#client-a-client-b`, even ones whose text never spells the entity out, while NOT dragging in a `#…-devops` thread that merely name-drops an `ClientB-Analytics` repo).
- **Strip a leading `#` from the keyword query.** A Slack-style `#client-a-client-b` query previously missed the stored channel name `client-a-client-b` because `instr()` is a literal substring match and the extra leading `#` is not present in the stored name. The keyword leg now strips a single leading `#` before matching ([src/thread-memory.js](src/thread-memory.js)).
- **Test fix: the workspace-scoping channel-keyword test now actually exercises the channel-keyword leg.** Its embedder returned the same one-hot vector for both document and query (`VecForTopic(9)`), so identical vectors scored cosine similarity 1.0 and the semantic leg — not the channel-keyword leg — was what surfaced the hit; the test passed without testing what it claimed. The embedder now maps the query to slot 9 and documents to slot 0 (orthogonal), so the semantic leg can never clear the threshold and only the channel-name keyword leg can include a hit ([tests/thread-memory.test.js](tests/thread-memory.test.js)). Mirrors the correct pattern already used by the sibling "surfaces in-channel threads below the threshold" test.

## 1.4.192 - 2026-06-13
- Added shared outbound Slack write observability at the `SlackApp` write boundary in [src/slack-app.js](src/slack-app.js). `PostMessageTextAsync`, `PostMessageTextWithBlocksAsync`, and `UploadFileAsync` now emit stable audit attempt/success/failure logs and attach `SleuthAuditWriteID` / `SleuthAuditWriteKind` / `SleuthAuditWriteTag` metadata where Slack supports it, so suspicious posts can be correlated back to a single shared write path instead of individual callers.
- Refactored the audit hook into a durable, easy-to-disable shape: `SlackWriteAudit.Enabled` keeps the instrumentation in code but lets operators silence it later without deleting the plumbing, while `SlackWriteAudit.IncludePreview` leaves plaintext message previews off by default. Audit IDs are now opaque (`slk-...`) rather than embedding `WORKSPACE_NAME`.
- Tagged the highest-signal callers first: `startup`, `shutdown`, `startup-actions`, `daily-digest`, `reminders-feedback`, `reminder-triage`, `weekly-false-positive-report`, `reminder-delivery-target`, `reminder-delivery-origin`, `github-sync-heartbeat`, `github-sync-autocomplete`, `github-sync-thread-mirror`, `rebalance-export`, plus `show-reminders-*` via the shared reminder display helpers in [src/reminders-display-utils.js](src/reminders-display-utils.js), so the canonical `A.) ...` reminder lines no longer collapse into a generic unlabeled bucket.
- Hardened the exception path too: text posts and file uploads now log audit failures even when the Slack SDK throws before returning an `{ ok: false }` payload. Added focused Jest coverage in [tests/slack-app-observability.test.js](tests/slack-app-observability.test.js) for opaque IDs, preview suppression, and exception-path failure logging.

## 1.4.191 - 2026-06-13
- **Close the test-harness gap for the natural (non-forced) reminder check cycle.** The existing "startup with stale reminders" tests trigger the check via the `process reminders now` command, which calls `#CheckRemindersAsync(true)` — **force mode**, which deliberately bypasses BOTH the due-time gate (`now >= ShouldPostOn`) and the snooze-day gate, so neither was ever exercised by the harness. Added a `time-driven check cycle (fake timers, natural non-forced cycle)` describe block to [tests/reminders-integration.test.js](tests/reminders-integration.test.js) that drives the real recursive 30s `setTimeout` loop under `jest.useFakeTimers()` + `jest.setSystemTime()` and asserts (a) the **due-time gate** — a scheduled reminder does not post before `ShouldPostOn`, then posts on the first cycle after it passes — and (b) the **snooze-day gate** — on a configured snooze day a due reminder is suppressed and advanced to the next non-snooze day, while an `IgnoreSnooze` reminder still posts. Groundwork for the P3 event-sourced-core spike, whose lifecycle-event emission rides exactly this cycle ([PROJECT/1-INBOX/P3-EVENT-SOURCED-CORE.md](PROJECT/1-INBOX/P3-EVENT-SOURCED-CORE.md)).
- **README: documented the mock Slack harness for maintainers.** New "Testing & the Mock Slack Harness" section in [README.md](README.md) covering `MockSlackApp` (a Layer-2 wrapper mock — `Simulate*` event injectors, `SentMessages` capture), per-workspace isolation helpers, how to drive each FSM transition, and — the discovery-costly part — the **force-vs-natural** check-cycle distinction plus fake-timer gotchas (no immediate check on `StartAsync`; never `jest.runAllTimers()` on the self-rescheduling loop; snooze is day-based in the workspace `MAIN_TIMEZONE`; read reminder state back from disk). Added a concise "Validation strategy" note under Phase 1 of the P3 doc.
- Tests: +2 (due-time gate, snooze-day gate); no production code changed. Full suite 1105/1105; `validate:fsm` OK; `tsc` build clean. Docs/tests only — no runtime behavior change.

## 1.4.190 - 2026-06-12
- **Harden completion-history durability (code-review follow-up to 1.4.189).** Two gaps surfaced reviewing the Sleuth-owned completion store:
  - **Flush completions on shutdown.** Completions are recorded fire-and-forget from the FSM hook, but `RemindersModule.StopAsync()` did not wait for the queued write — a restart/deploy landing mid-write could drop a just-completed task from `<workspace>_completed.json`, a narrower recurrence of the original "nothing completed" bug. Added `CompletionStore.FlushAsync()` (awaits the serialized write chain) and call it from `StopAsync()` after saving reminder state ([src/completion-store.js](src/completion-store.js), [src/reminders-module.js](src/reminders-module.js)). Regression test: complete → `StopAsync()` → fresh `RemindersModule` for the same workspace → `GetCompletedRemindersBetween` still returns it.
  - **Durable load-time pruning.** `LoadAsync()` pruned >1-year-old rows from memory but not from disk, so a quiet workspace could keep stale rows in the JSON indefinitely. `#PruneExpired()` now reports whether it removed anything and `LoadAsync()` persists the trimmed set when it did.
- Tests: +3 (durable load pruning, `FlushAsync`, restart survives `StopAsync` flush). Full suite 1103/1103; tsc build clean.

## 1.4.189 - 2026-06-12
- **Fix: `summarize-week` always reported "nothing completed."** The completed-this-week section read history exclusively from per-user Slack Lists (`ListsModule.GetCompletedRowsBetweenAsync`), but per-user lists are never auto-provisioned — only created by a manual `ensure-user-list`. In any workspace without them (including production `neochrome`, confirmed via a live prod harness run: `userListCount: 0`), completing a task only touches the **shared** list, where the row is **deleted** on completion (`DeleteRowOnComplete = true` for non-user contexts). So no completion history was retained anywhere and the weekly recap could only ever say "nothing completed," regardless of how many tasks were crossed off. Not a timezone/timestamp bug — the week window was correct.
- **Sleuth now owns its completion history, independent of Slack Lists.** New [src/completion-store.js](src/completion-store.js) (`CompletionStore`, single responsibility: persist + query completed-reminder records) writes to `data/runtime/reminders/<workspace>_completed.json`, mirroring the existing reminders-persistence idiom. API: `LoadAsync`, `Record` (de-dupes by reminder ID, prunes records older than 1 year, serializes durable writes), `GetCompletedBetween(startMs, endMs)` (in-window, oldest-first). It knows nothing about Slack or the FSM — callers hand it plain records.
- **Capture at the single FSM chokepoint.** `RemindersModule.#TransitionReminderState(..., Completed, ...)` is the one path every completion funnels through — ✅ reaction, Slack List checkbox, chat command, and github-sync all route here — so recording the completion there ([src/reminders-module.js](src/reminders-module.js)) captures 100% of completions with no parallel paths. Fire-and-forget: in-memory state updates synchronously, the disk write runs async, and the FSM method stays synchronous. New public `RemindersModule.GetCompletedRemindersBetween(startMs, endMs)` reads the store; the app-mention handler consumes it via dependency injection.
- **`summarize-week` reads the Sleuth store.** [src/reminders-app-mention-handler.js](src/reminders-app-mention-handler.js) `#HandleSummarizeWeekAsync` now pulls "completed this week" from `GetCompletedRemindersBetween` instead of the Lists; the empty case reads "nothing completed yet." Display formatting and message chunking are unchanged. **The Slack Lists integration is left entirely intact** as requested — `GetCompletedRowsBetweenAsync` simply becomes unused by this command (candidate for a later cleanup). Behavior is going-forward only: completions recorded before this version were never persisted and cannot be recovered.
- Tests: +11 — `CompletionStore` unit suite (window boundaries incl. inclusive-start/exclusive-end, dedupe last-write-wins, 1-year prune on record+load, missing/corrupt-file tolerance, invalid-record rejection, durability across reload); FSM regression guard that completing a reminder records it with **no Slack Lists configured** (catches a future refactor dropping the capture hook); handler tests rewritten to read from the Sleuth store (in-window render, out-of-window exclusion, empty "nothing completed" case). Full suite 1100/1100.

## 1.4.188 - 2026-06-12
- **New `summarize-week` command** — a quick "what got done vs. what didn't" recap of the current calendar week (Sunday–Saturday, in the workspace `MAIN_TIMEZONE`). Posts the tasks **completed this week** followed by the tasks **still open**. Public, low-risk, read-only. Phrasings: `summarize week`, `summarize-week`, `weekly summary`, `week summary`, `this week summary`.
- **Reuses the existing command pipeline, no parallel paths.** The command is a normal reminders-domain route registered on the `RemindersAppMentionHandler` `CommandRouter` (alongside `show reminders` et al.) in [src/reminders-app-mention-handler.js](src/reminders-app-mention-handler.js), with a matching `summarize-week` entry in [data/static/ai/command-catalog.json](data/static/ai/command-catalog.json) (Reminders help section) so it shows up in help, the commands list, and `rmm` discovery. HELP.md regenerated; `validate:commands` route/catalog invariant holds.
- **Open tasks** come from the live pending-reminders queue (same source as `show reminders`), rendered via the shared `PostRemindersListAsync` formatter. **Completed tasks** come from the per-user Slack Lists history — the only retained record of finished reminders, since completing a reminder deletes it from the queue and from the shared list but keeps it as a history row on per-user lists (see `HandleReminderCompletedAsync`). New `ListsModule.GetCompletedRowsBetweenAsync(startMs, endMs)` ([src/lists-module.js](src/lists-module.js)) scans every registered per-user list, keeps completed rows whose `updated_timestamp` falls in the week, and de-dupes by reminder ID across lists. When Slack Lists isn't configured for the workspace, the completed section degrades gracefully with a note instead of failing.
- **Week-window math** is a new pure helper `DateUtils.GetCalendarWeekRange(timeZone, ref?)` ([src/date-utils.js](src/date-utils.js)) returning real-UTC `StartMs`/`EndMs` (localized Sun–Sat boundaries shifted back by the tz offset) plus the localized boundary dates for labels.
- Tests: +6 (calendar-week range incl. Sunday-edge and reference-containment; handler completed+open rendering and the lists-unavailable note with a fake `ListsModule`; `GetCompletedRowsBetweenAsync` in-window inclusion / out-of-window exclusion / reminder-id + assignee mapping). Full suite 1089/1089; `npm run build`, `validate:commands`, `validate:ai` clean.

## 1.4.187 - 2026-06-11
- **Command-catalog web editor** — new on-demand developer tool for editing `data/static/ai/command-catalog.json` without touching JSON by hand. `npm run catalog-editor` starts a local Node.js HTTP server (no npm deps, stdlib only) on `127.0.0.1:3737` and opens the editor in the browser automatically. Features: searchable entry list with alias-count badges; inline editing of Description, Aliases (tag input), IntentPhrases (tag input), RegexAlias rows (Pattern / Flags / Route / Args), Settings (Permission / Risk / CanExecuteWithIfl), and Advanced fields (RegisteredRoutes, SyntaxExamples, visibility); dirty-state tracking with ⌘S save; rebalance dashboard look-and-feel. Files: [tools/catalog-server.js](tools/catalog-server.js) (HTTP server, GET+POST `/api/catalog`), [tools/catalog-editor.html](tools/catalog-editor.html) (single-file UI). Port registered in `~/bin/servers.md`.

## 1.4.186 - 2026-06-11
- **UNIFY-COMMANDS complete** — all 5 phases of the command-catalog unification project landed. `data/static/ai/command-catalog.json` is now the single place to audit NL-to-command mappings; no alias lives only in code without a documented exception. Highlights: `show-channel-model` NL identity aliases migrated to catalog; `version` command migrated out of `deterministic-responses.json` into a proper route + handler ([src/chat-commands/version-command.js](src/chat-commands/version-command.js)); three-file discovery boundary (catalog / normalization / deterministic-responses) documented in ARCHITECTURE.md and enforced by `validate-command-catalog.js`. Validator now checks bidirectional route/catalog invariant, HELP.md freshness, `CanExecuteWithIfl` BuildCanonicalCommand coverage, DirectCommandPatterns IntentId coverage, and deterministic/catalog alias overlap. Fixed 6 pre-existing gaps in `BuildCanonicalCommand` (`view-stratalist`, `changelog`, `rmm`, `ask-self`, `ask-code`, `recall`). Test suite expanded to 42 tests in [tests/catalog-regex-aliases.test.js](tests/catalog-regex-aliases.test.js).

## 1.4.185 - 2026-06-11
- **Catalog-driven natural-language regex aliases** — NL→deterministic-command mappings now live in [data/static/ai/command-catalog.json](data/static/ai/command-catalog.json) instead of hardcoded `Router.Register` blocks. Entries may carry a `RegexAliases` array (`Pattern`/`Flags`/`DescribePattern`/`Route`/`Args`); new module [src/catalog-regex-aliases.js](src/catalog-regex-aliases.js) registers each alias onto the command router during `ChatModule.StartAsync`, delegating to the already-registered route's handler. Adding a phrasing is now a JSON edit, no code change.
- **Args specs** map alias captures to handler arguments: `$N` (capture group), `{user}` (asking user as mention), `{channel}`, `a??b` (first non-empty alternative), or a literal. Aliases register AFTER all code routes (first-match-wins), so they can never shadow a primary command pattern — pinned by a test. Invalid aliases are skipped with a warning at startup and rejected at build time: `ValidateCommandCatalogShape` ([src/command-catalog.js](src/command-catalog.js)) now checks each alias compiles, its `Route` is in the entry's `RegisteredRoutes`, and `Args` are non-empty strings (`validate:commands` covers it).
- **Migrated 5 hardcoded alias blocks** from [src/chat-module.js](src/chat-module.js) to the catalog, patterns byte-identical: show-me's "what are my tasks?" self-referential, third-person "what are @user's tasks", and "for-today [@user]"; show-me-projects' self-referential and third-person phrasings. The model-identity aliases stay in code deliberately — their regex is shared with the thread-reply hallucination guard in `#OnMessageAsync`, which a catalog entry can't reach.
- **New phrasing per request: "show me PROJECTS"** (and "show me projects") now deterministically runs `show-me-projects` — the client/project bucketing command — via the migrated self-referential alias whose `show me my projects` segment was extended to make "my" optional. (Decision: bound to the grouping command, not `search-projects` keyword search.) Also added "show me projects" to the entry's `Aliases` for `rmm` reachability.
- Added [tests/catalog-regex-aliases.test.js](tests/catalog-regex-aliases.test.js) (23 tests): arg-spec resolution, registration/delegation, no-shadowing, invalid-alias skipping, and a live-catalog integration matrix asserting all 12 migrated+new phrasings dispatch to the right handler with the right mention argument (plus non-match guards). Full suite 1064/1064; `npm run build`, `validate:commands`, `validate:ai` clean; HELP.md unchanged.

## 1.4.184 - 2026-06-10
- **Unified the rebalance reminders presentation with the Slack `show reminders` digest** — same wording, same sorting, same filtering, single-sourced. Audit found three divergent pipelines: `show reminders` (summary extraction + due-date sections + canonical compact lines), the published rebalance export (raw text, file order, `activeOnly=true` filter), and `show-rebalance-reminders-formatted` (its own third format). All now share one formatter.
- **Shared builders extracted** into [src/reminders-display-utils.js](src/reminders-display-utils.js) (behavior-preserving — `show reminders` output is byte-identical, pinned by a parity test): `ExtractCompactSummary` (bullet-preferred line, skips mention/follow-up framing, token-safe 140-char truncation), `BuildCompactReminderLine` (the canonical `A.) <permalink|summary> (N days old) - <@user> - <!date…>` line), `REMINDER_DUE_SECTIONS` (the four due-date sections, single-sourced), and `ToWebSafeSummary` (mentions → `@DisplayName`, labelled links → label, channel/special tokens → text) for non-Slack consumers.
- **Rebalance export now carries pre-rendered `display` fields** ([src/web-api.js](src/web-api.js)): reminders are returned in the exact digest order (bucketed Due Today / Due after today / Due within last 7 days / Due older than 7 days in the workspace `MAIN_TIMEZONE`, chronological within each, global A/B/C labels) and each record gains `display: { label, sectionKey, sectionLabel, summary (web-safe), slackSummary, permalink, taggedUserId, assigneeName, ageDays }`, plus top-level `display: { timeZone, sectionOrder }`. The rebalance-OS dashboard can render these verbatim instead of duplicating the wording/sorting rules. NOTE: `display.ageDays` is baked at publish time — consumers should recompute age from `createdOn` (the Slack formatted command does).
- **Name/permalink resolution:** [src/app.js](src/app.js) now hands the web API a workspace→SlackApp map; the export resolves assignee/mention display names via the cached `GetUserDisplayNameAsync` and real permalinks via `GetPermaLinkAsync`, falling back gracefully to raw IDs and deterministically constructed `https://<workspace>.slack.com/archives/<channel>/p<ts>` archive URLs (same construction as the memories export's `threadUrl`) when no live SlackApp exists for the workspace.
- **Filtering parity:** the publisher default flipped to `activeOnly=false` ([deploy/reminders-export/publish-reminders-export.mjs](deploy/reminders-export/publish-reminders-export.mjs)) so the export carries the ENTIRE pending queue — exactly what `show reminders` displays (completed/cancelled reminders are already deleted from the queue, so "no filter" is what "pending" means). `SLEUTH_EXPORT_ACTIVE_ONLY` env override unchanged.
- **`show-rebalance-reminders-formatted` now renders the `show reminders` digest style** from the file's display fields: `Pending reminders (N total):`, the four section headers, and canonical compact lines (consolidated into one message rather than show-reminders' one-message-per-reminder, per design decision). Ages recomputed from `createdOn` at render time. Files published before this version (no `display` fields) fall back to the previous v1.4.183 bullet rendering. Slack-limit caps and "… and N more" overflow notes retained.
- Tests: +20 (display-utils builders incl. byte-parity for `BuildCompactTextForReminder`; export ordering/labels/sections, SlackApp name+permalink resolution, constructed-URL fallback, web-safe summaries; formatted-command digest rendering, stale-age recomputation, global cap, legacy fallback). Full suite 1041/1041; `npm run build`, `validate:commands`, `validate:ai` clean.
- **Dashboard follow-up (separate repo):** rebalance-OS should switch to rendering `reminders[].display` + `display.sectionOrder` verbatim to complete the parity story.

## 1.4.183 - 2026-06-10
- Added **`show-rebalance-reminders-formatted`** — same admin command and same published-file fetch as `show-rebalance-reminders`, but renders **Slack-formatted reminder/memory lines instead of the raw JSON blob**. The freshness summary (repo/path, pull time, `exportGeneratedAt` heartbeat, last commit — dual UTC/local stamps) is retained on top; below it, reminders are sorted by due time (undated last) and rendered one per line with state, due stamp in the workspace time zone (minute precision), assignee mention, trimmed text, and source channel; memories follow with captured date, channel, preview, and message count.
- **Slack-limit safe.** Line lists are capped (20 reminders / 10 memories) with an explicit `… and N more — use show-rebalance-reminders for the full JSON` note; if the first render still exceeds ~3900 chars the body re-renders at tighter caps (10/5), so the post never trips Slack's 4000-char message limit. Counts in the headers always reflect the full file. An unparseable published file degrades to the summary plus a warning pointing at the raw dump.
- **Routing order matters and is now documented + tested:** the existing `/^show-rebalance-reminders\b/i` pattern also matches the `-formatted` suffix (hyphen = word boundary), so the formatted route is registered first in [src/chat-module.js](src/chat-module.js) (first match wins, per `chat-command-router.js`'s own guidance), with a regression test pinning that ordering hazard.
- Implemented as a `{ Formatted: true }` option on the existing handler in [src/chat-commands/show-rebalance-reminders-command.js](src/chat-commands/show-rebalance-reminders-command.js) (new exported helpers `BuildFormattedBody`/`TrimToOneLine`), so the fetch/auth/error paths stay single-sourced. Wired through the documented 4 touchpoints: route registration, [data/static/ai/command-catalog.json](data/static/ai/command-catalog.json) entry (admin, `CanExecuteWithIfl:false`, with disambiguation vs the raw dump), `BuildCanonicalCommand` case in [src/command-intent-resolver.js](src/command-intent-resolver.js), and HELP.md regenerated (no diff — `IncludeInHelp:false`).
- Extended [tests/show-rebalance-reminders-command.test.js](tests/show-rebalance-reminders-command.test.js) with 16 tests: formatted routing pattern + the registration-order hazard, `TrimToOneLine`, `BuildFormattedBody` (sorting, missing-field labels, overflow caps, memories, empty sections), and formatted-mode handler behavior (no file upload, Slack-limit fallback re-render, invalid-JSON warning, non-admin denial). Full suite 1021/1021; `validate:commands`, `validate:ai`, and `npm run build` clean.

## 1.4.182 - 2026-06-10
- Added natural-language **model-identity aliases** for `show-channel-model`: "what model are you running on this channel?", "which model are you running right now", "what model are you using?", "what model are you", "which model is this channel using", and close variants now resolve deterministically to the channel-model status block. The shared anchored regex (`ModelIdentityPattern`, exported from [src/chat-commands/show-channel-model-command.js](src/chat-commands/show-channel-model-command.js)) is registered as a router fast-path in [src/chat-module.js](src/chat-module.js) — the LLM is never in the loop for these phrasings. Deliberately matches only the singular "model": plural availability questions ("what models are available right now") still route to `live-model-catalog-question`.
- **Verified-answer framing.** The `show-channel-model` response now ends with `:white_check_mark: _Verified answer — read directly from runtime configuration (channel-override store + workspace settings), not generated by the AI model._` so users can distinguish a config-grounded answer from chat-model self-description. The values themselves were always deterministic (`#BuildChannelModelStatus` reads `ChannelModelSettings` + `WorkspaceAI.DefaultModelName`); the framing makes that provenance explicit.
- **Thread-reply hallucination guard.** The one place a wrong model name could previously occur: asking "what model are you?" mid-thread, where the chat model would answer from its own (notoriously unreliable) self-knowledge. `#OnMessageAsync` now intercepts model-identity questions right after the deterministic-response check and answers from runtime config instead of forwarding to the AI — skipped when the message just loaded a context file, mirroring the existing deterministic-response guard.
- **RMM reachability.** Added the new phrasings as `Aliases`/`IntentPhrases` on the `show-channel-model` entry in [data/static/ai/command-catalog.json](data/static/ai/command-catalog.json), plus a `DisambiguationNotes` rule that model-identity questions must map here (never answered from self-knowledge), so fuzzy variants the regex misses still resolve via `rmm`. No new route or `BuildCanonicalCommand` intent was needed — the aliases reuse the existing `show-channel-model` route, keeping the `validate:commands` route↔catalog invariant balanced. `HELP.md` regenerated with no diff (aliases are not part of help text).
- Added [tests/show-channel-model-command.test.js](tests/show-channel-model-command.test.js): 13 matching phrasings, 9 deliberate non-matches (plural availability questions, model-switch commands, advice questions, mid-sentence mentions, "that channel"), and handler output checks (status block, override reporting, verified-answer framing). Full suite 1005/1005, `npm run build`, `validate:commands`, and `validate:ai` all clean.

## 1.4.181 - 2026-06-10
- Added a new admin Slack command **`show-rebalance-reminders`** — a debugging dump of the **published** rebalance reminders export, i.e. the actual `sync/sleuth/reminders-<ws>.json` file in the private `example-org/export-repo` repo that the rebalance-OS dashboard consumes. Unlike the live in-process `?format=rebalance` payload (which always looks fresh), this fetches the **consumer-side ground truth** via the GitHub contents API, so a dead or lagging publisher is immediately visible. Handler: [src/chat-commands/show-rebalance-reminders-command.js](src/chat-commands/show-rebalance-reminders-command.js).
- **Always targets production, never dev.** `ResolveExportLocation()` mirrors the publisher's own resolution in [deploy/reminders-export/publish-reminders-export.mjs](deploy/reminders-export/publish-reminders-export.mjs) **exactly** — `SLEUTH_EXPORT_WORKSPACE || 'neochrome'`, repo default `example-org/export-repo`, path `sync/sleuth/reminders-<workspace>.json`, branch `main`. It deliberately does **not** derive the path from the live `WORKSPACE_NAME` (which is `neochrome` on the prod Vultr server but `neochrome-dev` locally), so an admin running the command from any environment reads the same production file the prod publisher writes. The Repo/Path/Branch are echoed in the output so the source is unambiguous.
- **Dual timestamps as requested.** The summary stamps the pull time, the file's own hourly `exportGeneratedAt` heartbeat, and the last git commit time — each in **UTC (offset 0)** and the **workspace-local zone** (`WorkspaceInfo.MAIN_TIMEZONE`, falling back to UTC), each with a relative age — so freshness/staleness is obvious at a glance. Timestamp formatting is built deterministically from `Intl.DateTimeFormat` parts (`FormatYmdHms`/`FormatDualStamp`/`FormatAge`).
- **Output.** The full file is attached **verbatim** via `UploadFileAsync` (avoiding Slack's message-size truncation) with the summary as the share comment; if the upload fails (e.g. missing `files:write` scope) it falls back to an inline, size-capped code block. Token resolution prefers `SLEUTH_RAG_GITHUB_PAT` (the same PAT the publisher pushes with, which is the only one with read access to that private repo) and falls back to the workspace `GITHUB_PAT`. A missing file (404), missing token, or GitHub error each produce a clear, self-explanatory message rather than a stack trace.
- **Wired through the full command registry (the documented 4 touchpoints):** (1) route registered in `#RegisterCommandRoutes` in [src/chat-module.js](src/chat-module.js); (2) catalog entry in [data/static/ai/command-catalog.json](data/static/ai/command-catalog.json) (`admin`, `IncludeInHelp:false`, `IncludeInCommandsList:true`, `CanExecuteWithIfl:false` so `rmm` suggests but does not auto-dump); (3) `show-rebalance-reminders` intent added to `BuildCanonicalCommand` in [src/command-intent-resolver.js](src/command-intent-resolver.js) for `rmm` reachability; (4) `HELP.md` regenerated. Balanced on both sides of the `validate:commands` route↔catalog invariant.
- Added [tests/show-rebalance-reminders-command.test.js](tests/show-rebalance-reminders-command.test.js): routing-pattern matches/non-matches, deterministic timezone formatting (UTC + EDT offset, midnight-hour normalization), age formatting, `ResolveExportLocation` defaults + env overrides, summary contents (dual stamps, heartbeat age, counts), and handler behavior (non-admin denial with no GitHub call, missing-token, 404 not-published, verbatim file upload with dual-stamp summary + temp-file cleanup, and the inline upload-failure fallback).
- Fixed a pre-existing `checkJs` build error in [src/thread-memory.js](src/thread-memory.js): the `run-diagnostics` thread-memory Gemini probe (`TestThreadMemoryPipelineAsync`) constructed its synthetic `ThreadMemoryRecord` without the `WorkspaceName`/`ChannelName` fields that v1.4.179 added to the typedef, leaving `npm run build` red since that release. Added synthetic `WorkspaceName: 'diagnostics-workspace'` / `ChannelName: 'diagnostics-channel'` values (behavior-safe — `SaveThreadMemoryAsync` already coalesced the missing fields to `''`, so the probe was unaffected; this only restores type-correctness). `npm run build` is now clean (exit 0) and the thread-memory suite stays green (21/21).

## 1.4.180 - 2026-06-09
- Added Anthropic Fable 5 model aliases to the `rmm`/`rmm ifl` normalization table in [data/static/ai/command-normalization.json](data/static/ai/command-normalization.json): `anthropic claude fable 5`, `anthropic fable 5`, `claude fable 5`, `fable 5`, and `fable5` all normalize to the official model ID `claude-fable-5`. A natural-language request like `@Sleuth AI rmm ifl switch this channel's model to Anthropic Fable 5` now normalizes to `claude-fable-5` before intent resolution, so the resolver can build and auto-execute `set-channel-model:'claude-fable-5'` (already pre-authorized via `CanExecuteWithIfl`). Validation against the live Anthropic catalog at execution time is unchanged.
- Deliberately did **not** add a bare single-word `fable` alias: aliases are applied in order as whole-phrase word-boundary regexes, and because hyphens count as word boundaries, a later bare-`fable` pass would re-match inside an earlier `claude-fable-5` replacement and corrupt it (`claude-claude-fable-5-5`). Multi-word matches are safe because `\s+` between tokens cannot match the hyphen. This same constraint is why the existing GPT aliases never use a bare token that appears inside any `Replace` value.
- Verified with [tests/command-intent-resolver.test.js](tests/command-intent-resolver.test.js), [tests/rmm-help-regression.test.js](tests/rmm-help-regression.test.js) (13 tests passing), and `npm run validate:ai`.

## 1.4.179 - 2026-06-08
- Added `memories` array to the reminders export file (`sync/sleuth/reminders-neochrome.json`). The `sleuth-reminders-export` publisher now joins thread memories captured via `remember above` alongside reminders at publish time. The key is always present (`"memories": []` when none exist).
- Each memory export record contains: `memoryId`, `channelId`, `channelName`, `capturedAt`, `capturedBy`, `participantIds`, `messageCount`, `preview` (first 200 chars of thread content), `githubRefs` (URL strings only), and `threadUrl` (workspace-specific Slack permalink).
- Extended the `thread_memories` schema with two new columns — `workspace_name` (the workspace slug, e.g. `neochrome`) and `channel_name` (resolved at capture time) — with a backward-compatible `ALTER TABLE` migration so existing databases upgrade automatically on next start.
- `CaptureThreadAsync` in [src/thread-memory.js](src/thread-memory.js) now calls `GetChannelNameAsync` and reads `WorkspaceInfo.WORKSPACE_NAME` from the Slack app at capture time, so new memories have both fields populated immediately.
- Added `ListThreadMemoriesForExport(workspaceName, dbPath?)` to [src/thread-memory.js](src/thread-memory.js): opens a read-only connection to the on-disk DB (safe for the publisher's separate process), returns the export-shaped records, and returns `[]` gracefully when the DB file doesn't exist yet.
- [deploy/reminders-export/publish-reminders-export.mjs](deploy/reminders-export/publish-reminders-export.mjs) now loads memories via `ListThreadMemoriesForExport` before building the export payload; a non-fatal warning is logged and memories default to `[]` if loading fails.
- [deploy/reminders-export/export-payload.js](deploy/reminders-export/export-payload.js) accepts an optional `ArgMemories` parameter and merges it into the payload.
- Added tests in [tests/reminders-export.test.js](tests/reminders-export.test.js) for the memories key always being present, memories round-tripping, and content changing when memories change. Added tests in [tests/thread-memory.test.js](tests/thread-memory.test.js) for `ListThreadMemoriesForExport` workspace isolation, export shape, preview truncation, and the no-DB fallback.

## 1.4.178 - 2026-06-08
- Added a durable production-safe diagnostic for the `remember above` / `recall` Gemini path. `@Sleuth run-diagnostics` now includes `Thread-memory Gemini pipeline: ...`, which performs a synthetic end-to-end probe in [src/thread-memory.js](src/thread-memory.js): it opens an in-memory sqlite-vec database, saves one fake thread memory through the real Gemini document-embedding call, runs a real Gemini query embedding, and confirms the synthetic memory is returned by recall search. This validates the live `GOOGLE_API_KEY`, the Gemini embedding endpoint, and the thread-memory sqlite/vector plumbing without writing any real memory rows to the shared store.
- Added regression coverage in [tests/thread-memory.test.js](tests/thread-memory.test.js) for the new end-to-end probe and in [tests/chat-module.integration.test.js](tests/chat-module.integration.test.js) to prove admin `run-diagnostics` output includes the thread-memory pipeline line when `GOOGLE_API_KEY` is configured. Updated [docs/thread-memory-user-guide.md](docs/thread-memory-user-guide.md) so operators have a durable production verification path.

## 1.4.177 - 2026-06-08
- Phase 6 of the reminder false-positive hardening plan: tightened the shared temporal gate so bare `asap` no longer counts on its own. [src/reminders-app-mention-handler.js](src/reminders-app-mention-handler.js) now keeps `asap` outside the base `SCHEDULING_TRIGGER_PATTERN` and only returns it from `GetSchedulingTriggerMatch(...)` when it appears with stronger reminder-intent context: a direct ask (`can you`, `could you`, `would you`), an explicit `please <action> ... asap` form, a first-person commitment (`I'll ... asap`, `I'm going to ... asap`), or a leading imperative / task-assignment shape (`review this asap`, `<@UTARGET> fix this asap`).
- This preserves the narrower Phase 1-5 protections while reducing the blast radius of `asap` across all shared consumers of the gate: message-event auto scheduling, app-mention task-assignment detection, and the vague-thread enrichment precondition. Non-committal aspirational language like `the goal is to be able to reactivate that plugin asap` and bare `asap please` no longer trip the gate.
- Added regression coverage in [tests/reminders-app-mention-handler.test.js](tests/reminders-app-mention-handler.test.js) for both the new positive `asap` shapes and the new negative ones, while the existing integration suite in [tests/reminders-integration.test.js](tests/reminders-integration.test.js) still proves the production-class weak reply remains suppressed.

## 1.4.176 - 2026-06-08
- Phase 5 of the reminder false-positive hardening plan: added a **narrow syntactic guard** on the enriched thread-reply path for clearly hypothetical subordinate forms such as `when I get to that ... asap`. This lives only in [src/reminders-app-mention-handler.js](src/reminders-app-mention-handler.js), before any context prepending or AI scheduling call, so it reduces cost and false-positive exposure without changing the shared temporal regex.
- The new guard is structural rather than a broad phrase blacklist: `TryEnrichVagueCompletionFromAboveAsync(...)` now detects subordinate `when/if I get to|work on|come back to|circle back to ...` shapes, logs `reminder enrichment guard`, and consumes the event locally so the weak reply does not fall through to either enriched or raw reminder scheduling. Legitimate enriched commitments like `I'll handle it tomorrow morning` are unaffected.
- Added regression coverage in [tests/reminders-app-mention-handler.test.js](tests/reminders-app-mention-handler.test.js) and updated [tests/reminders-integration.test.js](tests/reminders-integration.test.js) so the production-class weak reply now proves `TryScheduleRemindersAsync` / the AI pipeline are not called at all, while the stronger enriched commitment path still schedules and still emits the Phase 4 observability breadcrumbs.

## 1.4.175 - 2026-06-08
- Phase 4 of the reminder false-positive hardening plan: added **path-level observability** for the enriched reminder pipeline so future false positives are explainable from logs without reconstructing runtime artifacts. [src/reminders-app-mention-handler.js](src/reminders-app-mention-handler.js) now logs which structural enrichment matcher fired and the first matched temporal trigger, while [src/reminders-module.js](src/reminders-module.js) logs the scheduling path, the enriched-reply safety-check verdict, and the display-source decision for the quote body vs. task text.
- Added a shared trigger-match helper on `RemindersAppMentionHandler` so the same temporal cue can be reported consistently across the entry gate, enrichment path, and scheduling gateway instead of relying on ad hoc regex re-runs. The scheduling gateway now emits `reminder enriched-reply safety check` and `reminder display source` log lines that capture whether the live reply was treated as weak/hypothetical and whether the visible reminder text came from the live reply, message text, or synthesized task title.
- Extended regression coverage in [tests/reminders-app-mention-handler.test.js](tests/reminders-app-mention-handler.test.js) and [tests/reminders-integration.test.js](tests/reminders-integration.test.js) to assert those breadcrumbs are present for both the suppressed false-positive case and the allowed legitimate-commitment case, including synthesis OFF and ON paths.

## 1.4.174 - 2026-06-08
- Phase 3 of the reminder false-positive hardening plan: separated **analysis context** from the **visible reminder body** for enriched thread replies. When the vague-thread enrichment path prepends earlier messages to help the AI decide whether to schedule, Sleuth now uses the live reply text as the display source for the quoted reminder body and, when `REMINDER_TEXT_SYNTHESIS` is off, for the displayed task bullet as well.
- Implemented this in [src/reminders-module.js](src/reminders-module.js) by deriving a `DisplaySourceMessageText` from the raw live reply when enriched thread context was used, then feeding that text into both the synthesis-off `reminder_message` override and `#ComposeReminderMessageAsync(...)`. The enriched combined text still remains available for scheduling analysis, date extraction, dedup, and GitHub URL detection.
- Added regression coverage in [tests/reminders-integration.test.js](tests/reminders-integration.test.js) for both synthesis modes: with synthesis OFF, an enriched reminder now persists only the live reply in both the quote block and task bullet; with synthesis ON, the AI task title is preserved while the quoted reminder body still shows only the live reply instead of the prepended parent thread text.

## 1.4.173 - 2026-06-08
- Phase 2 of the reminder false-positive hardening plan: added a deterministic **post-enrichment safety check** in [src/reminders-module.js](src/reminders-module.js) so weak live thread replies no longer schedule reminders just because prepended context and the LLM lean `schedule`. The new backstop runs only on the enriched-thread path and only after AI analysis returns `schedule`; it suppresses scheduling when the **live reply text** is weak acknowledgment / hypothetical language (e.g. `keep that in mind`, `I'm assuming the goal is`, `when I get to that`) and lacks a stronger commitment or direct ask.
- Implemented this without touching the shared recall-biased temporal gate or the enrichment matcher. `TryEnrichVagueCompletionFromAboveAsync` now passes the raw live reply text and an `ArgUsedEnrichedThreadContext` flag through to the scheduling gateway, and `#TryScheduleRemindersAsync` applies `#ShouldSuppressWeakEnrichedReply(...)` only for that narrow path. This preserves legitimate enriched commitments like `I'll handle it tomorrow morning` while blocking the production-class false positive where enriched context overrode a weak acknowledgment reply.
- Also fixed the handler-to-module callback shape so the enrichment path now forwards its optional thread arguments all the way into the scheduling gateway instead of silently dropping them in the injected callback adapter. That was necessary for the safety check because the gateway needs both the prepended analysis text and the original live reply text.
- Added regression coverage in [tests/reminders-app-mention-handler.test.js](tests/reminders-app-mention-handler.test.js) proving enriched scheduling now forwards `thread_ts`, raw live reply text, and the enriched-context flag, plus two integration tests in [tests/reminders-integration.test.js](tests/reminders-integration.test.js): (1) a weak acknowledgment reply with earlier task-heavy context is suppressed even when the mocked AI says `schedule`, and (2) a real enriched commitment still schedules. Validation: targeted Jest suites and `npm run build`.

## 1.4.172 - 2026-06-08
- Phase 1 of the reminder false-positive hardening plan: strengthened [data/static/ai/reminders-instructions.md](data/static/ai/reminders-instructions.md) against weak acknowledgment / hypothetical **thread replies** that inherit earlier task-heavy context. The prompt now explicitly says earlier thread messages may help resolve `it` / `that` but do **not** automatically make the live reply schedulable; the reply itself must still contain a real commitment or direct ask.
- Added concrete negative guidance for the exact class of false positive seen in production: `I'll keep that in mind`, `when I get to that`, `I'm assuming the goal is...`, `the goal is to be able to...`, and the specific example `I'll keep that in mind when I get to that plugin. I'm assuming the goal is to be able to reactivate that plugin asap.` now map to `ignore` even if earlier thread context contains real tasks. Added explicit positive contrast examples (`I'll handle it tomorrow morning`, `I'll do it by 4 PM`, `Can you review it by EOD?`) so the model keeps scheduling real commitments.
- This phase intentionally does **not** change any structural gates (`SCHEDULING_TRIGGER_PATTERN`, vague-thread enrichment matcher) or the display/source-text path. The architectural intent is to fix the decision layer first, consistent with the pipeline's recall-biased design; deterministic post-enrichment safety checks and reminder-body source-text cleanup remain later phases in [PROJECT/2-WORKING/P1-REMINDER-FALSE-POSITIVE-HARDENING.md](PROJECT/2-WORKING/P1-REMINDER-FALSE-POSITIVE-HARDENING.md).
- Added a regression test in [tests/reminders-ai-pipeline.test.js](tests/reminders-ai-pipeline.test.js) asserting the reminder instructions retain the new thread-context / acknowledgment-language guidance. Validation: `npm run validate:ai`, targeted reminder-AI Jest suite, and `npm run build`.

## 1.4.171 - 2026-06-08
- Fenced the hand-authored "Command Catalog, Help, and RMM Intent Resolution" subsection in [ARCHITECTURE.md](ARCHITECTURE.md) with `BEGIN/END MANUAL SECTION: command-catalog-help-rmm` HTML-comment markers so the content is preserved if a doc generator (e.g. ask-self's architecture generator) is ever pointed at this file. Note: nothing in this repo currently regenerates ARCHITECTURE.md — `rag:ingest` only reads it and writes its architecture summary to the SQLite index, never back to the `.md` — so this is defensive/forward-looking, not a fix for active clobbering. Establishes the repo's first manual-section marker convention.

## 1.4.170 - 2026-06-08
- Added a new `search-projects` command — a shortcut for `search reminders PROJECT` that surfaces high-level PROJECT-tagged reminders. The plural command word maps to the singular `PROJECT` keyword; trailing keywords are appended so `search-projects client-a` runs `search reminders PROJECT client-a` (Option B / expandable). New route in [src/reminders-app-mention-handler.js](src/reminders-app-mention-handler.js) (registered before the base search route; `projects` is not a reminder/task noun so they never collide), routing to the existing `#HandleSearchRemindersAsync`. Two routing regression tests added (bare + narrowed); full suite 910 passing.
- Wired the command into all three discovery surfaces: added a catalog entry to [data/static/ai/command-catalog.json](data/static/ai/command-catalog.json) (`IncludeInHelp`/`IncludeInCommandsList` true, `HelpSection: Reminders`), regenerated [data/static/HELP.md](data/static/HELP.md), and added a `search-projects` intent to `BuildCanonicalCommand` in [src/command-intent-resolver.js](src/command-intent-resolver.js) so `rmm` can suggest/execute it (runnable with no trailing query since PROJECT is the implicit keyword). **rmm does not auto-discover routes** — it resolves against the curated catalog, so the catalog + resolver edits are what make it rmm-aware.
- Documented the command-catalog → help/commands/rmm architecture in [ARCHITECTURE.md](ARCHITECTURE.md) (new "Command Catalog, Help, and RMM Intent Resolution" subsection), including the bidirectional `validate:commands` invariant and the four places a new help/rmm-visible command must be touched. Also noted the distinction between deterministic `search-projects` and LLM-bucketing `show-me-projects`.
- **Known pre-existing drift (not introduced here):** `npm run validate:commands` is advisory (not in CI) and currently red because the `show-me`, `show-me-projects`, and `create-reminder-from-task-above-shorthand` routes (shipped in v1.4.161) lack catalog entries. The `search-projects` addition is balanced on both sides; restoring a clean validation pass is tracked separately.

## 1.4.169 - 2026-06-08
- Added `search-reminders` (hyphenated) as an alias for the `search reminders` command, matching the hyphen convention already used by other commands (`sync-github`, `generate-list`). The base search route in [src/reminders-app-mention-handler.js](src/reminders-app-mention-handler.js) now accepts a hyphen or whitespace between `search` and the noun (`\bsearch(?:-|\s+)…`), so `@Sleuth search-reminders PROJECT` behaves identically to `@Sleuth search reminders PROJECT`. Regression test added in [tests/reminders-app-mention-handler.test.js](tests/reminders-app-mention-handler.test.js); suite 73/73.

## 1.4.168 - 2026-06-08
- Raised the code-RAG ingest guards so the two largest source modules are no longer skipped from the index. `MAX_CODE_FILE_BYTES` 100 KB → 150 KB and `MAX_CODE_CHUNKS_PER_FILE` 24 → 36 in [src/rag/helpers.js](src/rag/helpers.js). Previously [src/lists-module.js](src/lists-module.js) (105 KB) and [src/reminders-module.js](src/reminders-module.js) (114 KB) tripped the byte guard; bumping bytes alone was insufficient because both also produce 25/27 chunks (> the old 24-chunk cap), so the chunk cap was raised in lockstep (a 150 KB file is ~36 chunks) to keep the two guards internally consistent. After re-ingest: code chunks 199 → 251, total corpus 531 → 583. The chunk cap exists to stop a single large module from dominating retrieval, so this is a deliberate (reversible) tradeoff. Helper tests reference the constants symbolically — 42/42 still pass.

## 1.4.167 - 2026-06-05
- Fixed thread context-memory file analysis silently ignoring everything except `.md` uploads. The detection in `ChatModule.#TryStoreThreadMemoryFileAsync` was a bare `name.toLowerCase().endsWith('.md')`, so a Slack **code snippet** (the common way users paste slow-query logs etc. — e.g. `shop2client-a-slowqueries`, which arrives with an extensionless name, `mimetype: text/plain`, and a language `filetype`) matched nothing, fell through to the plain AI path, and produced the contradictory "I don't see any files attached" reply even though a file was clearly present. Extracted the eligibility rules into a new pure module [src/context-file-classifier.js](src/context-file-classifier.js) (`SelectContextMemoryFile`, `IsTextLikeContextFile`, `IsBinaryMediaFile`, `LooksLikeHtmlErrorPage`). A file now counts as text when **any** of its MIME type (`text/*` or a known textual `application/*`), Slack `filetype`, or name extension (Markdown, plain text, code, logs, CSV/JSON/YAML, SQL, etc.) indicates text — signal-redundant so extensionless snippets are caught. Added `filetype` to the `SlackFileInfo` typedef and `NormalizeSlackFileInfo`.
- Added size/type guards (per request): the 200 KB cap is preserved, and when a file is attached but none are text-readable (image/PDF/archive) the handler now posts a clear "I can only read text-based files…" message instead of silently producing an ungrounded answer. The HTML-error guard that rejects Slack login/preview pages was tightened from "content starts with `<`" to "content starts with `<!doctype html`/`<html`", so genuine text uploads that legitimately start with `<` (XML, SVG, HTML fragments, JSX) are no longer misclassified as a failed download.
- Added regression coverage: [tests/context-file-classifier.test.js](tests/context-file-classifier.test.js) (unit tests for extension/MIME/filetype/snippet/binary/HTML-page classification) and 6 new integration cases in [tests/chat-module.integration.test.js](tests/chat-module.integration.test.js) proving a no-`.md` snippet is loaded and analyzed, a `.log` upload is loaded, a binary attachment gets the clear rejection without an AI call or download, an `<?xml`-leading file is not rejected as an HTML page, and an actual Slack HTML page still is. Internal return field `FoundMarkdownFile` → `FoundContextFile` at both call sites. Full suite: 907 passing; `npm run build` clean. The diagnosis used the `ask-self` RAG index plus `CHANGELOG.md`/`ARCHITECTURE.md`.

## 1.4.166 - 2026-06-05
- Hardened the reminders-export publisher for testability and reproducible deploys (from the rebalance-OS-side review). Extracted the pure payload logic into [deploy/reminders-export/export-payload.js](deploy/reminders-export/export-payload.js) (`BuildExportContent(apiData, nowMs)` — strips `fetchedAt`, stamps the hourly-rounded `exportGeneratedAt`, returns deterministic content) and added [tests/reminders-export.test.js](tests/reminders-export.test.js): 7 jest cases covering fetchedAt-stripping, hourly heartbeat rounding, same-hour idempotency (no commit), cross-hour advance, data-change detection, input-immutability, and valid trailing-newline JSON. The ESM publisher now imports this module. `deploy/` stays out of `tsconfig` include, so the build is unaffected; redeployed + verified on prod.
- Added [deploy/reminders-export/install.sh](deploy/reminders-export/install.sh) — a one-command, idempotent installer (script + `export-payload.js` + systemd units → `daemon-reload` + `enable --now`) so a box rebuild reproduces the publisher without hand-running the README steps. README updated to lead with it.

## 1.4.165 - 2026-06-05
- Reminders export now stamps an **hourly-rounded `exportGeneratedAt` heartbeat** in place of the volatile `fetchedAt` ([deploy/reminders-export/publish-reminders-export.mjs](deploy/reminders-export/publish-reminders-export.mjs)). It advances even when the reminder data is unchanged, so a **dead publisher becomes visible** to consumers (rebalance-OS persists it and `rebalance doctor` warns when the source timestamp goes stale — previously a broken publisher plus a working local sync loop looked "fresh" forever). Rounding to the hour keeps no-op commits at ~24/day instead of one per 5-minute run; within an hour, unchanged data still produces no commit. Addresses the blocking "no source freshness signal" finding from the rebalance-OS-side review. Redeployed + verified on prod (`exportGeneratedAt` present in the published file). No app/runtime change — publisher script only.

## 1.4.164 - 2026-06-04
- Added a **push-based reminders export** so downstream consumers (rebalance-OS) no longer need inbound access to this server. A systemd timer (`deploy/reminders-export/`) runs `publish-reminders-export.mjs` every 5 minutes: it GETs the local API on loopback (`http://127.0.0.1:2020/workspace/<ws>/reminders?format=rebalance&activeOnly=true`) and PUTs the JSON to a **private** git repo (`example-org/export-repo` at `sync/sleuth/reminders-<ws>.json`) via the GitHub contents API. This **replaces the SSH-tunnel pull** (firewalled `:2020` → `127.0.0.1:12020`): there is now **no inbound port, no SSH key, and no tunnel** required on the consumer side — both sides use credentials they already have.
- Reuses existing creds from `/root/sleuth-app/.env.runtime` (`WEB_API_BEARER_TOKEN` to read, `SLEUTH_RAG_GITHUB_PAT` — classic `repo` scope, already has write — to push); no new secrets. The publisher is **idempotent**: it strips the volatile `fetchedAt` and only commits when the reminder data actually changed (git commit time then doubles as "reminders last changed at"). The script + units live **outside** the app's git tree (`/root/sleuth-reminders-export/`, `/etc/systemd/system/`) so app `git pull`s can't conflict; copies are versioned under `deploy/reminders-export/` with install/operate docs. Deployed and verified on prod (27 reminders published, idempotent re-run, timer scheduled `OnCalendar=*:0/5`).

## 1.4.163 - 2026-06-04
- Reminders now **preserve the original Slack message text verbatim** instead of an AI-rewritten "task title", behind a reversible flag `REMINDER_TEXT_SYNTHESIS` (default **OFF** = raw text; set to `on`/`true`/`1`/`yes`/`enabled` to restore the old synthesis behavior). Previously, when a message became a reminder, an LLM rewrote the user's wording into a concise title (e.g. "Ok, I'll restore Production to Dev now" → "Restore Production to Dev") that was shown in the "Key task(s)" bullet of `ReminderMessageText` and surfaced as the one-line summary in the daily-tasks digest. The verbatim original was already kept in the reminder's `>` blockquote; this change makes the **displayed** task text match it too.
- **Single authoritative chokepoint.** Added `RemindersAIPipeline.IsTextSynthesisEnabled()` and `RemindersAIPipeline.NormalizeOriginalReminderText()` (trim + collapse interior whitespace/newlines to single spaces). In `reminders-module.js` `#TryScheduleRemindersAsync`, when synthesis is OFF, a single post-analysis loop overwrites every reminder's `reminder_message` with the normalized original — covering **both** the auto-detected path (`AnalyzeMessageForRemindersAsync`) and the force-scheduled path (`ExtractManualReminderTaskAsync`), so any future reminder source inherits the behavior. The force-path LLM title call is now **skipped entirely** when synthesis is OFF (no wasted OpenAI request), falling back to the original message on synthesis errors as before.
- **Detection logic untouched.** Is-this-a-reminder analysis, date/time extraction (`ExtractDateWithGptAsync`), duplicate collapsing (`CheckForDuplicateReminderAsync`), and triage (`GetReminderTriageAsync`) still run against the original message text and are unchanged — only the *rewriting of the displayed text* is suppressed. Verified the full suite (879 tests) green with the new default.
- **Digest truncation.** Synthesized titles were short by construction; raw originals can be long, so `BuildCompactTextForReminder` now truncates the compact summary to 140 chars with an ellipsis via the new `TruncateCompactSummary` helper, which is **Slack-token-aware** (never severs a `<@mention>` or `<url|label>` mid-bracket — it drops back to before an unclosed `<`).
- **`?format=rebalance` confirmed safe.** The rebalance dashboard's `compact_sleuth_reminder` (rebalance-OS `src/rebalance/ingest/slack_users.py`) **prefers the `>` blockquote** (the verbatim original) and only falls back to the "Key task(s)" bullet when no blockquote exists, which `#ComposeReminderMessageAsync` always emits. Changing the bullet to the original therefore does not regress the rebalance display; `web-api.js` still returns the full `ReminderMessageText` unchanged in shape.
- **Tests.** Added unit coverage for `IsTextSynthesisEnabled` (default-OFF, blank/`off`/`false`/`0`/`disabled` → OFF, explicit `on`/`true`/`1`/`yes`/`enabled` → ON, case/space-insensitive), `NormalizeOriginalReminderText` (whitespace collapse, null/empty, verbatim wording), and `TruncateCompactSummary` (short pass-through, exact-limit, ellipsis + trailing-space trim, no mid-token sever). Added an integration test proving the alarm-clock force-schedule path preserves the original verbatim **and skips the synthesis LLM call** when OFF; the two existing synthesis-asserting integration tests now explicitly opt in via `REMINDER_TEXT_SYNTHESIS=on` (restoring the flag in `finally`).

## 1.4.162 - 2026-06-03
- Made the `ask-code` command resilient to **truncated** upstream answers so a cut-off remote response no longer surfaces as a raw `{ "answer": "...` JSON blob in Slack. Root cause observed on the Client B rag-agent: it **double-encodes** its answer (serializes `{answer:"..."}` into the `answer` string — the same contract drift handled in 1.4.136) **and** truncates it mid-stream (no closing quote/brace). The 1.4.136 unwrap requires the inner JSON to be well-formed, so on a truncated payload `JSON.parse` threw and `ExtractAnswerText` fell back to posting the raw, partial blob. This is an upstream truncation (not a Sleuth bug, and unrelated to the `REQUEST_TIMEOUT_MS` 30s→90s bump in `c3fbb98`), but Sleuth should degrade gracefully.
- Added `RecoverPartialNestedAnswer` + `UnescapeJsonStringFragment` in `src/chat-commands/ask-code-command.js`. When the nested-JSON parse fails, Sleuth now best-effort extracts the inner `"answer": "<value>` via regex (the value pattern `(?:[^"\\]|\\.)*` runs to end-of-input when the closing quote was truncated away), unescapes the common JSON escapes in a single pass (dropping a dangling trailing backslash from a mid-escape cut), and posts the recovered prose with an explicit `:warning:` truncation notice instead of the raw JSON. Falls back to the original raw text only when no `answer` field can be located at all. Logs a warning so operators can see the upstream is truncating.
- Added a regression test in `tests/chat-module.integration.test.js` reproducing the exact observed payload (`{answer:'{\n  "answer": "…Phase 14 (the /analysis Reflex page'}`): asserts the inner prose is surfaced up to the truncation point, the raw `"answer":` wrapper is not shown, the message doesn't start with `{`, and a truncation notice is present. `npm run build` clean.

## 1.4.161 - 2026-06-03
- Added `@Sleuth show-me-projects @user` — groups a user's open reminders into **client** and informal **project** buckets, then orders projects and tasks by the same urgency ladder `show-me` uses. Backed by the 2026-06-03 production spike (`PROJECT/2-WORKING/P2-TASK-BUCKETING.md`) which confirmed the main LLM reliably infers both dimensions from signals already stored on each reminder (channel name, GitHub repo owner, product/domain, and the `Key task(s):` text) — no thread re-fetch needed.
- **No parallel read path / DRY:** extracted the shared reminder-acquisition logic out of `show-me-command.js` into new `src/chat-commands/show-me-context.js` (`ResolveMentionToUserId`, `GetActiveRemindersForUser`, `BuildGitHubContextAsync`, `ReminderHasActivePR`, plus the moved GitHub-activity helpers). Both `show-me` and `show-me-projects` now consume one read path and one GitHub-enrichment implementation. `show-me-command.js` re-exports `FetchUserGitHubActivityAsync` to preserve its historical public surface; behavior is byte-identical (all prior show-me tests pass unchanged).
- **Grouping = model, prioritization = deterministic.** `show-me-projects` sends compact `{id, channel, repos, task}` cards to `WorkspaceAI.ProcessMessageWithJsonResponseAsync` on the **complex** model (`WorkspaceAI.ComplexModelName`, matching the date-extraction convention) with a strict `{projects:[{projectName,client,taskIds}]}` schema. The model only groups/names; the handler ranks via the shared urgency ladder (`overdue > due > scheduled > snoozed`, with an open authored PR boosting deadline-state items) and renders titles from stored reminder data — never the model — so titles stay verbatim (same protection as 1.4.159). A completeness guard appends any reminder the model failed to place under an "Ungrouped" section and logs a warning, so nothing is silently dropped.
- Registered three routes in `src/chat-module.js` mirroring the show-me alias families: primary `show-me-projects @user` / bare self-referential, `what are my projects` / `show me my projects` / `group my tasks` (self), and `what are @user's projects` / `show me @user's projects` / `group @user's tasks` (third-person). `show-me-projects @user` does not collide with the `show-me` route (the show-me pattern requires whitespace after `show-me`).
- Added `tests/show-me-projects-command.test.js` (44 tests, 867 total): routing patterns + show-me non-collision, handler guards (no module / bad mention / empty / wrong-user / terminal-state), the grouping path (single JSON call pinned to the complex model, loading message ordering, rendered output, Ungrouped fallback + warn, graceful AI-failure), and unit coverage for `ExtractReminderTitle`, `GetReminderUrgencyRank`, and `RenderProjects` (project + within-project ordering, dedup of duplicate/out-of-range ids, `[Active PR]` badge, header counts). `npm run build` (checkJs) clean.

## 1.4.160 - 2026-06-02
- Extended thread-context pronoun resolution from "it" as a **direct object** to "it" as the object of a **preposition or communication verb**, so reminders no longer get titled with a literal, unresolved "it". The reported case — `I'll talk to @Alex Rivera more about it tomorrow` — produced a reminder named *"Talk to @Alex Rivera more about it"* because the only existing vague-reference gate (`VAGUE_COMPLETION_IN_THREAD_PATTERN`) matched `do|handle|finish|… + it/this/that` as a direct object. Here the verb is "talk" and the pronoun is the object of "about" (`about it`), so nothing fired and the message fell through to the general LLM with the pronoun intact. This mirrors the earlier "above" hardening (1.4.137/1.4.140/1.4.141) but for the broader "it" reference class.
- Added `VAGUE_REFERENCE_IN_THREAD_PATTERN` in `src/reminders-app-mention-handler.js` covering two shapes the completion pattern omitted: (1) pronoun as the object of a preposition — `about|on|onto|into|with|around|regarding|re|over` + `it|this|that` (e.g. "follow up on it", "look into it", "deal with it", "go over it", "circle back on this"); and (2) pronoun as the direct object of a review/comms verb — `discuss|revisit|review|send|check|address|present|share|update` + `it|this|that` (e.g. "discuss it next week", "send it monday"). `this`/`that` carry a negative-lookahead temporal guard so `on this week` / `into that morning` are treated as **time**, not references; `it` carries no such guard (otherwise `send it monday` would be wrongly dropped, "monday" being the schedule).
- `TryEnrichVagueCompletionFromAboveAsync` now fires when **either** the original completion pattern or the new reference pattern matches, and prepends the **last 1–3 preceding human thread messages** (was: only the single nearest) because the referent of "it" is often a few turns back, not just the immediately prior message. Introduced `#CollectPrecedingHumanThreadMessagesAsync(slackApp, eventInfo, maxCount)` which walks backward skipping bot/empty messages, stops at `maxCount`, and returns them in chronological order (oldest first) so the AI reads the conversation naturally. The single-message helper `#FindPrecedingHumanThreadMessageAsync` (still used by the app-mention demonstrative-"this" path and the "task above" path) now delegates to the collector with `maxCount = 1`, so both lookups share one traversal/filter implementation — behavior-preserving for those callers.
- The enrichment remains gated by the same preconditions as before (thread reply + `SCHEDULING_TRIGGER_PATTERN`) and the LLM still makes the final scheduling/titling decision, so the broader pattern errs toward recall consistent with the module's stated philosophy ("false positives are harmless — the model still decides"). Added 6 tests in `tests/reminders-app-mention-handler.test.js` (72 total): the exact reported Slack scenario (NMI/Stripe thread → "talk … about it tomorrow" resolves from both preceding messages in chronological order), the 3-message cap with bot-message exclusion, a comms-verb direct object ("discuss it next week"), the `it`-has-no-temporal-guard case ("send it monday"), and the `this/that` temporal guard ("about this week" is not a reference).
- **Tooling — ask-self discovery:** added `scripts/ask-self-query.sh` and `scripts/ask-self-ingest.sh` so the global `/ask_self` and `/reingest` Claude commands discover this repo's RAG. Those commands probe a 4-rung detection ladder whose first rung is `scripts/ask-self-query.sh` / `scripts/ask-self-ingest.sh`; sleuth previously had none of the rungs (it uses its own bespoke Gemini/sqlite-vec RAG, not the standard ask-self Python tool), so `/ask_self` fell through to "ask-self does not appear to be set up" and silently degraded to a manual `npm run rag:query`. The query shim bridges to `scripts/rag-query.js --query "<q>" --answer`; the ingest shim bridges to `src/rag/ingest.mjs` and emits the `{ok,total_chunks,db_path,elapsed_seconds,by_source}` JSON `/reingest` parses (it consumes the skill's `--mode`/`--json` flags, which sleuth's full-rebuild ingester does not take, and honors `--no-prs` by unsetting `SLEUTH_RAG_GITHUB_PAT`). Both resolve `GOOGLE_API_KEY` automatically (env var → `~/secrets/client-a-rag.env` → Google Secret Manager via `gcloud secrets versions access latest --secret=client-b-gemini-api-key`, override with `ASK_SELF_GEMINI_SECRET`) and guard empty-array expansion for bash 3.2 (macOS default) under `set -u`.
- **Safety:** the ingest shim only ever rebuilds the internal `data/rag/sleuth-rag.sqlite` (same destroy+rewrite as `npm run rag:ingest`); it never reads `config/remote-rag-projects.json` or contacts a remote RAG agent, so the `ask-code` external/remote RAG and the runtime `ask-self` Slack command (read-only DB consumer) are unaffected. Verified end-to-end: success path emits valid JSON with `ok:true, total_chunks:508` (exit 0); the no-key failure path emits valid JSON with `ok:false` and a clear error (exit 1). Documented both shims in `AGENTS.md`.
- **Shim tests + hardening:** added `tests/ask-self-shims.test.js` (9 tests, 823 total) — the first coverage for the developer-facing RAG CLI layer, which previously had none (only `src/rag` helpers/tenancy and the `ask-code` path were tested). It runs the shims as real child processes with a fake `node`/`gcloud` on `PATH` (so no Gemini calls): query shim — no-question (exit 2), no-key (exit 1), question-forwarded-as-single-`--query`, and flag+value stay paired; ingest shim — valid success JSON parsed from the ingester log, valid failure JSON on a failed ingest, valid failure JSON on no-key, and `--no-prs` unsetting `SLEUTH_RAG_GITHUB_PAT` (with a control proving it is otherwise preserved). Writing the tests surfaced two query-shim fixes: (1) the first arg is now treated as the whole question with the rest forwarded verbatim (previously positional words were joined and flags split out, which would split a flag from its value, e.g. `--as-of 2026-01-01`); (2) input validation (no-question → exit 2) now runs before key resolution so a missing question isn't masked by a missing key.

## 1.4.159 - 2026-06-02
- Fixed `show-me` task titles appearing to be hallucinated. The SYSTEM_INSTRUCTIONS said "Task title **or brief summary**", which gave the LLM license to rephrase reminder names instead of quoting them verbatim — making real reminders look invented. Changed the format directive to `[exact task title from the reminder — do not paraphrase or invent]` with an explicit `CRITICAL` prohibition against inventing, shortening, or rephrasing task names. The underlying reminders were always real (the command passes actual `ReminderMessageText` to the LLM); only the displayed title could drift.

## 1.4.158 - 2026-06-01
- Fixed `show-me` output showing raw Slack user IDs (e.g. `@U000EXAMPLE1`) instead of resolved display names. The LLM response was already passing through `NormalizeModelMarkdownForSlack` but not `NormalizeUserMentionsToMrkdwn`. Added the missing call so bare `@U…` tokens are converted to `<@U…>` mrkdwn before posting, which Slack then renders as clickable mentions.
- Added `for-today` as an alias for `show-me`. Accepts both `for-today @user` (third-person, same behaviour as `show-me @user`) and bare `for today` / `for-today` with no mention (self-referential, same as `what are my tasks?`). The pattern `/^for[-\s]today(?:\s+(<@[UW][^>]+>))?/i` handles both forms in a single route; when no mention is captured it falls back to `<@{caller}>`. Registered in `src/chat-module.js` between the third-person `show-me` alias and the `run daily digest` route.

## 1.4.157 - 2026-06-01
- Added a weekly false-positive report that automatically surfaces patterns from trashed reminders and posts LLM-generated prompt-improvement suggestions to `REMINDER_CHANNEL_NAME`.
- `RemindersModule` now starts a `#StartWeeklyReportScheduler()` alongside the daily digest on startup. The scheduler fires every Monday at 08:00 workspace timezone (computed with the same `DateUtils.GetCurrentDateInTimeZone` / `GetTimeZoneOffsetInMinutes` pattern as the daily digest). A `setTimeout` self-reschedules in the `finally` block so the timer survives errors.
- `#RunWeeklyTrashedExamplesReportAsync()` reads only **new** entries from `{workspace}_trashed_examples.jsonl` using a line-count cursor stored in `{workspace}_trashed_examples_cursor.json`. If there are no new entries since the last run the method returns silently without posting. The cursor is advanced only after a successful Slack post, so a failed run retries next week with the same examples rather than silently losing them.
- New AI pipeline method `RemindersAIPipeline.AnalyzeTrashedExamplesAsync(entries)` formats the trashed examples as a numbered list and calls `ProcessMessageWithTextResponseAsync` with the complex workspace model and the new `data/static/ai/trashed-examples-instructions.md` system prompt. The prompt asks the LLM to identify 1–3 patterns that caused false positives and suggest concrete new exclusion rules or "pay attention to" clarifications phrased to match the style of `reminders-instructions.md`.
- The Slack report header reads: `*Weekly false-positive reminder report* — N trashed reminders since last week` followed by the LLM analysis. Non-deterministic only in the LLM synthesis step; the underlying JSONL data is the stable ground truth.

## 1.4.156 - 2026-06-01
- Added false-positive training example capture on wastebasket (🗑️) reaction. When a user trashes a reminder feedback message, Sleuth now records the triggering message alongside the scheduled task text as a labelled "should be ignore" example for future prompt improvement.
- `RemindersReactionHandler.#HandleWastebasketReactionAsync` calls the new `#TrySaveTrashedExamplesAsync` helper before the delete sequence. The helper resolves the original message text via `SlackApp.GetConversationMessagesAsync` (using `OriginalThreadTs` for thread replies, `OriginalMessageID` for top-level messages), then calls the injected `SaveTrashedExampleAsync` callback. All errors are caught and logged as warnings so a save failure never blocks the delete.
- `RemindersModule` wires `SaveTrashedExampleAsync` into the reaction handler dependency bag. The implementation appends one JSON object per line to `data/runtime/reminders/{workspace}_trashed_examples.jsonl` using `fs.appendFile` — the append is atomic so a partial write cannot corrupt earlier entries and no read-parse-rewrite cycle is needed.
- Each entry contains: `TrashedAt` (ISO timestamp), `OriginalMessageText` (raw Slack message or `null` if fetch failed), `OriginalChannelID`, `OriginalMessageID`, `OriginalSenderID`, `TrashedByUserID`, and `ScheduledReminderText` (the reminder post text, showing what Sleuth incorrectly scheduled).
- The JSONL file is per-workspace under the existing `data/runtime/reminders/` directory (no new directories). The format is intentionally line-oriented so it can be reviewed with standard tools (`jq`, `grep`) and fed directly into future prompt-improvement workflows.

## 1.4.155 - 2026-06-01
- Strengthened the `AnalyzeMessageForRemindersAsync` system prompt (`data/static/ai/reminders-instructions.md`) to prevent false-positive scheduling when temporal language appears only in past-tense or completed-action context.
- Added three new rules to the "pay attention to" section: (1) temporal words like `today`, `tonight`, `this morning` are `scheduling triggers` only when the surrounding language is **forward-looking** — when they appear in past-tense descriptions of completed or failed actions they are descriptive, not deadlines; (2) the phrase `for now` ("at the moment / temporarily") is never a `scheduling trigger`; (3) informal handoff/FYI messages with conditional language (`if you have time`, `passing this along`) carry no firm commitment and should be `ignore`.
- Added two new `exclusion language` bullets: past-tense completed/failed-action reports where a time word describes when something happened rather than when future work is due (e.g., `I ran out of time today`); and informal delegation messages with no firm deadline (e.g., `I wanted to make sure you had this so you can work on it if you have time`).
- Root cause: a message from a team member saying "I ran out of time today … I just stuck all of it in 1 issue for now" triggered auto-scheduling because the deterministic `HasSchedulingTrigger` gate matched `today` (by design — that gate errs toward false positives so the LLM can decide), but the LLM then scheduled instead of ignoring. The triage diagnostic (run retroactively via `:wrench:`) correctly said `ignore`; the scheduling LLM did not. These new rules close the gap between the two prompts for this class of message.

## 1.4.154 - 2026-06-01
- Phase 3 of the show-me feature: full synthesis hardening — stronger prompt, `[Active PR]` cross-reference annotation, and explicit fallback wording.
- Updated `SYSTEM_INSTRUCTIONS` in `src/chat-commands/show-me-command.js`: reframed opening to "Given this user's GitHub activity last week (when provided) and their current open reminders, recommend which 3 items they should tackle first today". Added rule 1 as the highest-priority case: reminder overdue or due today AND marked `[Active PR]` — in-flight work with a deadline. Added explicit wording guidance: cite GitHub context in the explanation when it supports the ranking; when GitHub activity is not provided, reason from reminder signals only and do not reference GitHub.
- Added `[Active PR]` annotation to reminder prompt lines: after the GitHub activity fetch, extract PR URLs from `OpenPRs` entries (format: `"Title (url)"`), build a URL set, and mark each reminder whose `GitHubUrls` contains a matching URL with `[Active PR]`. Only authored open PRs trigger the annotation; review-requested PRs do not.
- Added 4 Phase 3 regression tests in `tests/show-me-command.test.js` (65 total): `[Active PR]` annotation present when GitHub URL matches; no annotation when URL doesn't overlap; no annotation in reminder-only fallback path; annotation only on authored-PR reminders, not review-requested ones.

- Phase 2 of the show-me feature: GitHub activity enrichment via `GITHUB_USER_MAP` workspace field.
- Added `GITHUB_USER_MAP` optional workspace field — a JSON string object mapping Slack user IDs to GitHub usernames (e.g. `{"U000EXAMPLE1": "octo-dev"}`). Validated in `src/workspaces.js` alongside existing `GITHUB_PAT` validation: must be valid JSON, must be a non-null object, and every value must be a non-empty string. Added to `config/workspace-template.json` with a comment and to both request examples in `docs/web-api.md`.
- Added `FetchUserGitHubActivityAsync(pat, username, days = 7)` in `src/chat-commands/show-me-command.js`: fires three parallel requests using the existing `GITHUB_PAT` — open PRs authored (`/search/issues?q=is:pr+author:…`), PRs awaiting review (`/search/issues?q=is:pr+review-requested:…`), and recent push events (`/users/…/events`) filtered to `PushEvent` entries within the lookback window and deduplicated by repo. Uses `AbortController` timeout (5 s) consistent with the pattern in `github-actions-startup-summary.js`.
- Added `LookUpGitHubUsername(workspaceInfo, slackUserId)` helper: safely parses `GITHUB_USER_MAP` and returns the mapped GitHub username or `null`.
- Extended `HandleShowMeCommandAsync` to attempt enrichment when both `GITHUB_PAT` and a mapped GitHub username are available. If enrichment succeeds, a `GitHub activity (last 7 days)` section is appended to the AI prompt listing open PRs, review-requested PRs, and repos pushed to. Falls back silently to Phase 1 behavior (reminder-only prompt) when either credential is absent, the user is unmapped, or the fetch fails. All fetch errors are logged as warnings, not errors, and never surface to the user.
- Expanded `tests/show-me-command.test.js` from 51 to 61 tests: `HandleShowMeCommandAsync — GitHub activity enrichment` (6 tests covering no-map, no-PAT, unmapped user, successful enrichment, all-null response, and fetch-throw fallback) and `FetchUserGitHubActivityAsync` unit tests (4 tests covering all-fail null return, partial success, cutoff date filtering, and repo deduplication).

## 1.4.152 - 2026-06-01
- Added two natural-language alias routes for `show-me`, both delegating to the same `HandleShowMeCommandAsync` handler with no changes to the handler itself.
- Self-referential alias: `what are my tasks?` / `what's my tasks` / `what is my task` / `show me my tasks` / `what should I work on today` / `what should I do today` / `what should I focus on today`. The route synthesises `<@{caller.user}>` as the target mention so users can ask about their own queue without knowing the `show-me @user` syntax.
- Third-person alias: `what are @user tasks` / `what are @user's tasks` / `what is @user's task` / `show me @user's tasks` / `what should @user work on today` / `what should @user do today` / `what should @user focus on today`. Captures the `<@UID>` mention across three pattern alternations; the handler receives whichever group matched via `ArgM1 || ArgM2 || ArgM3`.
- Expanded `tests/show-me-command.test.js` from 23 to 51 tests: added `"my tasks" self-referential routing pattern` (9 positive, 4 negative, 1 handler integration) and `"what are @user tasks" third-person routing pattern` (9 positive, 4 negative, 1 handler integration) suites.

## 1.4.151 - 2026-06-01
- Added `@Sleuth show-me @user` — a new chat command that pulls all open reminders assigned to a tagged Slack user and asks `WorkspaceAI` to rank the top three priorities for today. Ranking prompt prefers `overdue > GitHub-linked + due > due today > scheduled soon > snoozed`, with a one-sentence rationale per item. Accepts both the shorthand `show-me <@user>` and the longhand `show-me what tasks <@user> should work on today`. No admin gate — any workspace member can query any user; no credentials are exposed.
- Handler lives in `src/chat-commands/show-me-command.js`. Reads reminders via the existing `RemindersModule.GetAllReminders()` filtered to `AssigneeID === targetUserId` and the active-state set (`scheduled`, `due`, `overdue`, `snoozed`) — no new persistence or indexes. `AssigneeID` already defaults to the sender at creation time, so self-assigned and explicitly delegated reminders are both covered without the broader noise of `GetRemindersInvolvingUserID`. Posts a loading message before the AI call; falls back gracefully with a user-facing error reply if the AI call throws.
- Route registered in `src/chat-module.js` `#RegisterCommandRoutes()` using pattern `/^show-me\s+(?:what\s+tasks?\s+)?(<@[UW][^>]+>)(?:\s+.*)?$/i`. Sits above the `run daily digest` route; resolves cleanly against the existing `show-channel-model` route with no overlap.
- Added `tests/show-me-command.test.js` (23 tests): routing pattern positive and negative cases; guard cases for null `RemindersModule` and unparseable mentions; empty-result path (no reminders, terminal-state reminders, reminders for a different user — all skip the AI); AI ranking path (correct user filter, GitHub URLs in prompt, today's date in prompt, loading message precedes AI call, AI response is the final post); AI failure path (graceful error reply, no re-throw).

## 1.4.150 - 2026-05-29
- Fixed a false-positive past-time warning in the manual `:alarm_clock:` reminder flow. When the reaction had to synthesize a fallback schedule because the source message contained no explicit date/time, Sleuth could still inherit a `wasAdjustedForward` flag from the fallback extraction and tell the user their requested time was in the past even though they never requested one. Synthetic `:alarm_clock:` fallbacks now suppress that warning while keeping the existing warning for real user-authored past-time phrases.
- Added regression coverage in `tests/reminders-integration.test.js` for the exact manual-reaction case where the fallback extraction lands on the current wall-clock minute and would previously post the misleading "requested time was in the past" note.

## 1.4.149 - 2026-05-28
- Extended `STARTUP_MESSAGE_INCLUDE_CHANGELOG` (added in 1.4.148) so it now also gates the delayed GitHub Actions CI run summary follow-up. Previously `GITHUB_ACTIONS_REPO` alone was sufficient to trigger the ~4-second-delayed second Slack post showing the latest workflow run status; that post now additionally requires the same verbose-extras opt-in as the changelog excerpt. Workspaces that want the compact startup post now get a compact startup post — no changelog body, no CI follow-up. Workspaces that have already configured `GITHUB_ACTIONS_REPO` will lose the CI follow-up until they also opt into `STARTUP_MESSAGE_INCLUDE_CHANGELOG`. The flag name is intentionally preserved despite the broader scope — the workspace field hadn't shipped anywhere yet, but the convention of treating the field as the umbrella verbose-startup switch is more durable than another rename round-trip.
- Gating implemented at `src/app.js` by reusing the `IncludeChangelog` boolean already computed at the top of each per-workspace loop iteration. `ScheduleStartupGitHubActionsSummaryFollowUp(...)` is now wrapped in `if(IncludeChangelog) { ... }`. No new helper introduced — both call sites consume the existing `ShouldIncludeStartupChangelog(WorkspaceInfo)` predicate from `src/startup-message.js`, whose JSDoc has been updated to explain that despite the function name (kept for compatibility with the `STARTUP_MESSAGE_INCLUDE_CHANGELOG` field), it gates BOTH verbose extras.
- Updated `src/workspaces.js` typedef, `config/workspace-template.json` (`_comments` entry), and `README.md` workspace-configuration section so all three explicitly call out the dual-gating behavior and the "name preserved despite broader scope" rationale. The existing 23 tests in `tests/startup-message.test.js` already cover the four-row truth table for `ShouldIncludeStartupChangelog`; no new tests were added because the helper itself is unchanged — only its consumer count went from 1 to 2.
## 1.4.148 - 2026-05-28
- Split the startup Slack post into compact-by-default + opt-in changelog excerpt. `STARTUP_MESSAGE: 'true' | 'yes'` now posts only the deploy header — `Sleuth has been updated to <version> from the <branch> branch` — followed by `Sleuth is shutting down.` on shutdown. To also receive the changelog excerpt body (the behavior workspaces saw before this change), workspace owners must explicitly set the new optional `STARTUP_MESSAGE_INCLUDE_CHANGELOG: 'true' | 'yes'` field. **Behavior change for existing workspaces:** any workspace that had `STARTUP_MESSAGE` set will see the compact startup post and stop receiving the changelog excerpt until the new field is opted in. Shutdown post unchanged.
- The new field is subordinate to `STARTUP_MESSAGE` — if the outer flag is not truthy, the changelog flag has no effect. Sleuth never posts the changelog excerpt without the deploy header above it, so a typo on `STARTUP_MESSAGE` cannot silently leak the excerpt on its own. The subordination invariant is asserted explicitly in `tests/startup-message.test.js` as the four-row truth table (off/off, on/off, on/on, off/on).
- Factored the decision logic into `src/startup-message.js` — three small pure helpers (`IsTruthyFlag`, `ShouldPostStartupMessage`, `ShouldIncludeStartupChangelog`) — so the per-workspace gating is unit-testable without booting the `src/app.js` IIFE. `PostStartupNotificationAsync` in `src/app.js` now imports those helpers and also short-circuits the `CHANGELOG.md` file read entirely when no workspace in the current process has opted in (small I/O win on every startup for the common case).
- Updated `config/workspace-template.json` (new field plus updated `_comments` block), `README.md` (workspace configuration section now documents both flags and the subordination rule), and the `WorkspaceInfo` JSDoc typedef in `src/workspaces.js`. The new field is intentionally not added to the validation block — like `STARTUP_MESSAGE`, it is a freeform string read with case-insensitive `'true' | 'yes'` matching, so unrecognized values silently mean "off" rather than fail-fast (matches the existing convention for boolean-string workspace flags).
- Added `tests/startup-message.test.js` (23 tests): `IsTruthyFlag` parameterized cases (`true`/`yes`/whitespace/case-insensitive accepted; `no`/`false`/`1`/`on`/`truthy`/empty/non-strings rejected); `ShouldPostStartupMessage` (truthy/missing/non-truthy/null-workspace); and the full subordination truth table.

## 1.4.147 - 2026-05-28
- Fixed the startup-message changelog excerpt cutting mid-word. The previous `ChangelogContent.substring(0, 300)` sliced the 1.4.144 entry at "...spread **last** so a calle" — visually indistinguishable from a bug. Switched to a word-budget cut (`SlackFormatUtils.TruncateToWords(content, 50)`) that ends on a clean whitespace boundary, and appended a horizontal-ellipsis character ("…") so the truncation reads as intentional. The 50-word budget is tuned to roughly match the prior visual length; the helper preserves original newline structure so markdown headings (`## 1.4.x`) still render on their own line in Slack. Word boundaries treat tokens like `` `#MakeScheduledReminder` `` or `**State**` as one indivisible unit, so the cut can no longer land mid-pair or inside an inline-code span.
- Added `SlackFormatUtils.TruncateToWords(ArgText, ArgMaxWords)` as a general-purpose helper alongside the existing markdown utilities — kept narrow (no smart-cut on sentence end, no max-character secondary cap) on the principle that the simplest correct version of this can be extended later if a second consumer needs different behavior. Added 7 tests in `tests/slack-format-utils.test.js` covering: under-budget passthrough, clean cut at the word boundary, no mid-word slice of bold/backtick tokens, newline preservation inside the kept prefix, no ellipsis when only trailing whitespace remains, empty/null/zero-budget safety, and whitespace-only input.

## 1.4.146 - 2026-05-28
- Promoted the reminder FSM contract from prose to structural enforcement. The three rules in `ARCHITECTURE.md` § *Reminder FSM and Write-Path Contract* (creation through `#MakeScheduledReminder`, scheduling via `#TryScheduleRemindersAsync`, state changes via `#TransitionReminderState`) were previously enforced only by JSDoc, comments, and reviewer discipline — nothing prevented a single edit from reintroducing a direct `reminder.State = X` assignment or a hand-rolled `ReminderInfo` literal somewhere else in `src/reminders-module.js`. Added `scripts/validate-fsm-invariants.js` (and `npm run validate:fsm`) which scans `src/reminders-module.js` for two forbidden patterns and exits non-zero on any unannotated violation: (1) direct `.State = ` assignments outside `#TransitionReminderState` or `#MakeScheduledReminder`, and (2) inline `/** @type {ReminderInfo} */ ({ ... })` casts outside `#MakeScheduledReminder`. Legitimate legacy backfill paths in `#LoadRemindersAsync` (un-stated reminders → `Scheduled`, deprecated `Due` → `Overdue`) are annotated with a `// FSM-BACKFILL-OK` inline pragma so each exception is explicit and reviewable.
- Added `tests/validate-fsm-invariants.test.js` (6 tests) proving the validator actually catches the patterns it claims to catch — without this a regression that broke the validator would silently always pass: factory + transition cases exit 0; a synthetic `#SomeNewBypass(...)` assigning `.State` exits 1; a synthetic `#ShortcutScheduler` inline-casting `ReminderInfo` exits 1; the `FSM-BACKFILL-OK` pragma silences a violation; `===` and `==` comparisons against `State` are not flagged as assignments; the real `src/reminders-module.js` passes. Each test runs the validator as a child process against a tempdir mock repo so the script's CLI behavior (exit codes, stderr output, method-context tracking) is exercised end to end.
- Documented the shared-regex coupling that the 1.4.145 module-level lift exposed. The public `RemindersAppMentionHandler.HasSchedulingTrigger` wrapper now carries an explicit "shared-regex coupling" JSDoc warning: tightening it to fix a recall gap in the auto-scheduling gate will also tighten the @-mention task-assignment path (`OnAppMentionAsync`) and the vague-completion enrichment precondition (`TryEnrichVagueCompletionFromAboveAsync`), because all three consume the same `SCHEDULING_TRIGGER_PATTERN` constant. Added a sibling inline comment at the `OnAppMentionAsync` call site so the coupling is visible at both ends. If a future change needs gate-specific behavior, the convention is to factor a new pattern rather than mutate the shared one.
- Updated `AGENTS.md` § *Reminder FSM invariants* to point future contributors at `npm run validate:fsm` and the `// FSM-BACKFILL-OK` pragma convention. The rules themselves are unchanged.

## 1.4.145 - 2026-05-28
- Repaired the `npm run build` regression introduced in 1.4.144 (`8eb26e3`). The hardening pass added new prose JSDoc blocks **above** the existing `@param`/`@returns` blocks on `#TryScheduleRemindersAsync` and `#QueueReminderAsync`, leaving two stacked `/** */` comments per method. TypeScript's `checkJs` reads only the closest JSDoc block, so the parameter types collapsed to implicit `any` and the build broke with 8 errors (`TS7006` × 7 plus `TS2339` on `SkipListSync`). Folded the two blocks per method into a single JSDoc with the FSM-gateway prose at the top and `@param` annotations at the bottom. Also added the previously undocumented `ArgThreadTs` parameter to `#TryScheduleRemindersAsync`'s JSDoc — it was already typed inline but invisible to TS without a corresponding `@param`.
- Closed two recall and false-positive holes in the temporal-cue prefilter added in 1.4.142 (`RemindersAppMentionHandler#HasSchedulingTrigger`). The previous regex was a closed vocabulary (`by|before|until|due|deadline|eod|cob|end of|tomorrow|today|<weekdays>|next week|this week|tonight|morning|afternoon|evening|noon|midnight|\d{1,2}(?::\d{2})?\s*(?:am|pm)?`) which silently dropped legitimate reminder requests like `Send the contract on May 30`, `meeting June 1st`, `the 15th`, `in 2 hours`, `next month`, and `after the call` — and simultaneously *let through* false positives like `issue #15`, `version 12`, `chapter 3`, and `page 4` because the bare-digit arm made the am/pm suffix optional. (1) Recall: added calendar dates (`Jan|January..Dec|December` followed by `\d{1,2}(?:st|nd|rd|th)?`), ordinal day-of-month (`the 15th`), relative offsets (`in (a|an|N) min/hr/hour/day/week/month[s]`), `next/this/last` extended from `week` only to also cover `month|year|<weekday>|morning|afternoon|evening`, and the keywords `after`, `asap`, `yesterday`. (2) False positives: dropped the bare-digit alternative entirely — time arms now require either `hh:mm` (with optional am/pm) or `h[am|pm]`, so `issue #15` no longer trips the gate. (3) Lifted the pattern to a `SCHEDULING_TRIGGER_PATTERN` module constant programmatically composed from a named-piece array, replacing the long inline regex. The two stricter sibling matchers in the same file (`#HasStrongSchedulingTrigger`, `#HasExplicitScheduleForDefaulting`) remain unchanged — they intentionally enforce stricter rules for the @-mention task-assignment path and the "task above" defaulting path.
- `#lessonslearned`: when a refactor's stated purpose is to centralize a safety invariant, ship the bypass-detection test *in the same commit* as the new factory — not in the follow-up hardening commit. The original `#MakeScheduledReminder` extraction (1.4.143, `e3f90b4`) spread caller fields LAST and invariants FIRST, meaning a caller passing `State` or `IgnoreSnooze` in `ArgFields` would silently override the FSM invariants the factory was meant to enforce. The bug existed for ~9 minutes before 1.4.144 (`8eb26e3`) fixed the order and added the regression tests that would have caught it. A "centralization refactor" without bypass-detection tests is just an opportunity to move a bug from many sites to one.

## 1.4.144 - 2026-05-28
- Hardened the reminder FSM against future write-path bypasses with guard comments, documentation, and regression tests. (1) Fixed `#MakeScheduledReminder` field-order: invariants (`State`, `IgnoreSnooze`, `ReminderID`, `CreatedOn`) now spread **last** so a caller that accidentally passes them in `ArgFields` cannot silently override the FSM entry state. (2) Added a guard-comment block to `#QueueReminderAsync` listing the two approved callers and prohibiting direct construction of `ReminderInfo` objects without the factory. (3) Added a gateway-comment block to `#TryScheduleRemindersAsync` listing the pipeline steps that would be skipped by a bypass (AI analysis, dedup, date extraction, channel resolution, `#MakeScheduledReminder`). (4) Added a comment to the injected `TryScheduleRemindersAsync` callback explaining why it is injected rather than called directly. (5) Added a symmetric note to `RemindersAppMentionHandler.#TryScheduleRemindersAsync` field. (6) Replaced the single-sentence FSM note in `ARCHITECTURE.md` with a three-row enforcement-point table, approved-caller list, and decision rules for adding new reminder behavior. (7) Added three numbered FSM rules to `AGENTS.md` alongside the existing snooze guard. (8) Added `tests/reminders-fsm-invariants.test.js` (13 tests) covering: `ReminderState` is frozen; `CreateReminderFromListRowAsync` produces correct `State`/`IgnoreSnooze`/UUID/`CreatedOn` in-memory and in persisted JSON; two calls produce distinct `ReminderID`s; `CreatedOn` is set at call time; the temporal prefilter (1.4.142) blocks the LLM for messages with no temporal language and passes it through for messages that have one.

## 1.4.143 - 2026-05-28
- Refactored `ReminderInfo` construction to eliminate DRY/SOLID violations caused by multiple write paths. Two inline object literals in `CreateReminderFromListRowAsync` and `#TryScheduleRemindersAsync` each manually set the same four FSM entry-point invariants (`ReminderID`, `CreatedOn`, `State: Scheduled`, `IgnoreSnooze: false`). Extracted a `#MakeScheduledReminder(fields)` private factory that owns those invariants; both creation sites now spread their caller-specific fields into it. This ensures the FSM initial-state contract is enforced in exactly one place — any future scheduling path or new `ReminderInfo` field can be updated there without hunting across the file. Consistent with the existing `#TransitionReminderState` pattern, which already centralises all mid-lifecycle state changes.

## 1.4.142 - 2026-05-28
- Fixed a hallucination path where `RemindersModule#OnMessageAsync` called the LLM analyzer for messages that contained no temporal language at all. Without any time reference (tomorrow, tonight, EOD, a specific day/time, etc.) the model must invent both the scheduling trigger and the task title, which caused a fabricated reminder like "I need to work on 'On-going Project: X' by tomorrow" to be created from an informational file-share message ("Here's the plugin zip. Please note I'm not done testing and polishing it."). Added a `HasSchedulingTrigger()` public method to `RemindersAppMentionHandler` (wrapping the existing private `#HasSchedulingTrigger`) and a corresponding prefilter gate in `#OnMessageAsync` that returns early when no temporal keyword is present — before the LLM is ever called. This is consistent with the same guard already applied in `TryEnrichVagueCompletionFromAboveAsync`. The triage diagnostic correctly reported "ignore / lacks actionable language or a specific scheduling trigger" for the same message, confirming the LLM judgment was correct and the issue was the absence of a deterministic gate protecting the general auto-scheduling path.

## 1.4.141 - 2026-05-27
- When a thread reply contains a vague self-assignment phrase ("will do it at 10pm pt", "I'll handle it tomorrow", "gonna take care of it tonight") combined with a scheduling trigger, Sleuth now prepends the nearest preceding human message to the AI analysis context so the reminder title reflects the actual task rather than the placeholder pronoun. Previously, "@noel.saw will do it at 10pm pt" produced a reminder titled "Do it"; now the AI sees the full thread context and names the reminder after the real task. Implemented via a new `VAGUE_COMPLETION_IN_THREAD_PATTERN` constant and `TryEnrichVagueCompletionFromAboveAsync` method in `RemindersAppMentionHandler`, called from `RemindersModule#OnMessageAsync` between the existing "do above" shorthand intercept and the general AI analysis pass. Falls through gracefully when no schedule is detected, no preceding message exists, or the AI decides not to schedule.

## 1.4.140 - 2026-05-27
- Fixed "do above" and sibling shorthand phrases not working when `@Sleuth` is not mentioned in the message. The shorthand route added in 1.4.137 was registered in `RemindersAppMentionHandler` which only fires for `app_mention` events. Messages like "@Alex Rivera can you do above" have no `@Sleuth` mention, so they routed through `RemindersModule#OnMessageAsync` → AI analysis → "ignore" (no scheduling trigger found). Fixed by extracting the shorthand regex to a shared module constant (`TASK_ABOVE_SHORTHAND_PATTERN`), adding a public `TryHandleTaskAboveShorthandAsync` method to `RemindersAppMentionHandler`, and calling it from `#OnMessageAsync` before general AI analysis whenever the event is a thread reply. The deterministic path now intercepts these messages first, resolves the source task, and schedules the reminder — no AI involvement needed.

## 1.4.139 - 2026-05-27
- The `ask-self` RAG synthesis pipeline now injects the live `CHANGELOG.md` (most recent 50 version entries, read directly from disk) into the complex model's context immediately after the SQLite KNN chunks. Previously the model could only see indexed changelog chunks, which lag behind every un-ingested change. The live injection closes that gap without requiring a `rag:ingest` run and adds negligible latency (single synchronous file read). The returned `hits` and `context` fields in `queryRagAsync` remain pure SQLite results; only the synthesized `answer` incorporates the live changelog.

## 1.4.138 - 2026-05-27
- Fixed reminder hallucination triggered by attachment-only Slack messages (image/file shares with no caption text). `RemindersModule#OnMessageAsync` now returns early when `ArgEventInfo.text` is empty or whitespace-only, preventing empty-string context from reaching the AI analyzer. Previously, `file_share` events passed the subtype filter and the `text`-field type check with `text: ""`, causing the LLM to invent unrelated task descriptions (e.g. "Prepare the Q3 financial report") from zero context.

## 1.4.137 - 2026-05-27
- Broadened the "task above" reminder trigger to accept natural delegation shorthand in addition to the formal "make a Sleuth reminder for @user based on task above" syntax. Sleuth now deterministically catches phrases like "do above", "do the above", "handle above", "complete the above", "take care of above", "tackle above", "finish above", "follow up on above", and "knock out above" — with or without an optional leading or trailing @mention and schedule phrase.
- When no explicit @user is provided in a shorthand "do above" command, Sleuth now extracts the target @mention from the message text (looking for the first non-bot, non-sender mention that appears before the word "above"), falling back to the command sender if none is found.
- Fixed the "task above" reminder body: the AI-constructed task description now receives the source task's verbatim text quoted explicitly ("Create a reminder for @user to handle this task: '...'") rather than a generic "please remind to follow up on the task above" prompt. This prevents the LLM from naming the reminder after the delegation shorthand (e.g. "Do above") instead of the actual task content.

## 1.4.136 - 2026-05-26
- Hardened the `ask-code <project> <question>` Slack command against one specific upstream contract drift from remote RAG agents. Sleuth still expects the documented `{ answer: "..." }` response shape, but if a remote agent mistakenly serializes a second JSON payload into the `answer` string (for example `{"answer":"{...}"}`), `src/chat-commands/ask-code-command.js` now unwraps that nested layer once and posts the inner answer text instead of dumping raw JSON into Slack.
- The hardening is intentionally narrow: Sleuth only unwraps nested payloads when the parsed inner object has its own string `answer` field, and it logs a warning so operators can still see that the remote harness drifted from contract.
- Added regression coverage in `tests/chat-module.integration.test.js` for both the normal `ask-code` response shape and the malformed nested-JSON `answer` case that previously rendered as raw braces and `"answer": ...` in Slack.

## 1.4.135 - 2026-05-26
- Stopped a reminder-action hallucination path in Slack app mentions. When a user asks freeform chat to create or schedule a reminder and no deterministic reminder handler actually executed it, `ChatModule` now posts an explicit "I didn't create a reminder" guidance message instead of falling through to the LLM, which could previously invent success text like "I've set a reminder..." with no reminder queued.
- Added a real thread command for turning the message above into a reminder: `@Sleuth AI make a Sleuth reminder for @user based on task above`. `RemindersAppMentionHandler` now claims that route deterministically, resolves the nearest preceding human message in the thread, and schedules the reminder against the source message instead of letting the request drift into generic chat.
- The new thread command defaults to `tomorrow at 8:00 AM` only when neither the source task nor the command text contains a scheduling phrase. If the task above already includes a due-time phrase, Sleuth keeps that timing instead of overwriting it with the default.
- Hardened the general chat prompt against side-effect bluffing: `data/static/ai/chat-instructions.md` now explicitly forbids claiming that Sleuth created, updated, deleted, searched, sent, or changed anything unless the action was already executed by a deterministic tool path and the reply is reporting the confirmed result.
- Added regression coverage for the new route and the no-fake-success fallback in `tests/reminders-app-mention-handler.test.js`, `tests/reminders-integration.test.js`, `tests/chat-module.integration.test.js`, and `tests/chat-module.test.js`.

## 1.4.134 - 2026-05-26
- Added `ask-code <project> <query>` Slack command. Tenancy-gated (Neochrome only). Proxies questions to registered remote ask-self RAG agents via HTTP, returning synthesized answers in-thread. Project registry lives in `config/remote-rag-projects.json`; secrets resolved from env vars (never stored in config). See `ASKCODE-INTEGRATION_COPY.md` for the checked-in setup guide copy.
- Added `rag_agent.py` to the ask-self repo — a Flask HTTP server wrapping `ask_self()` for remote querying. Binds to `127.0.0.1` by default; intended for nginx proxy. Shared-secret auth via `Authorization: Bearer` header (not body), 30s timeout, `/health` endpoint for monitoring.
- Fixed (pre-deploy): moved auth secret from POST body to `Authorization: Bearer` header so it doesn't appear in nginx/Flask logs. Bumped integration spec to v1.1. Also: dropped hardcoded dev-machine `ASK_SELF_PATH` default in wrapper script template (fail-fast instead), made nginx IP restriction the default, raised `proxy_read_timeout` to 90s, added ask-self server clone step and Gemini 429 troubleshooting to `ASKCODE-INTEGRATION_COPY.md`.

## 1.4.133 - 2026-05-22
- Fixed reminder task titles showing raw Slack user IDs like `@U000EXAMPLE1` instead of resolved display names. The AI sometimes returns plain `@U…` mentions; scheduling feedback and stored `Key task(s)` bullets now normalize those to Slack mrkdwn `<@U…>` tokens via `SlackFormatUtils.NormalizeUserMentionsToMrkdwn()` before posting.

## 1.4.132 - 2026-05-21
- Fixed a crash-loop where a single workspace with a missing or invalid AI API key would take down the entire app. The workspace loader in `app.js` now catches errors from `LoadWorkspaceInfoByNameAsync` per-workspace and skips the offending workspace with an error log, leaving all other workspaces unaffected.
- Clarified the agent runbook for the local `ask-self` / `rag:query` RAG flow: `AGENTS.md` now points future sessions to `~/secrets/client-a-rag.env` for `GOOGLE_API_KEY` and explicitly requires `set -a; source ~/secrets/client-a-rag.env; set +a` instead of a bare `source`, since the env file is plain `KEY=value` and otherwise leaves the Gemini key unexported.

## 1.4.131 - 2026-05-20
- Relaxed the workspace Web API / persistence contract so `POST /workspace` no longer hard-requires `OPENAI_API_KEY`. A workspace now needs at least one supported AI provider key: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `GEMINI_API_KEY`. This unblocks Anthropic-only and Gemini-only sign-up flows from external provisioners like the Gravity Forms WordPress plugin.
- Added normalization for optional AI-key fields in `src/workspaces.js`. Blank `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, and `GEMINI_API_KEY` values are trimmed and removed before validation/persistence, so HTML forms and low-code integrations can submit one chosen provider key without brittle conditional payload shaping.
- Made `WorkspaceAI` provider-aware when picking built-in fallback models. If no persisted `DEFAULT_MODEL_NAME` / `COMPLEX_MODEL_NAME` is set, workspaces with an OpenAI key keep the existing `gpt-4o-mini` / `gpt-4o` defaults, Anthropic-only workspaces now fall back to `claude-sonnet-4-6`, and Gemini-only workspaces fall back to `gemini-3.5-flash` / `gemini-3.1-pro-preview`. This means newly created non-OpenAI workspaces can actually answer requests immediately instead of saving successfully and then failing on their first AI call.
- Added regression coverage in `tests/workspaces.test.js`, `tests/workspace-ai-routing.test.js`, and new `tests/web-api-workspace.test.js` for Anthropic-only and Gemini-only workspace creation plus blank-key normalization.

## 1.4.130 - 2026-05-20
- Scoped the Gemini model catalog to routable models. `GeminiProvider.GetAvailableModelsAsync()` previously returned every `generateContent`-capable model the Google API lists, including `gemma-*`, `lyria-*`, and `deep-research-*` names that the provider registry routes only by the `^gemini-` prefix — selecting one failed validation with a misleading "not found", or, if set without validation, dispatched to the OpenAI fallback and failed at runtime. The catalog is now filtered to the `^gemini-` routing prefix (reusing the registry's own `GeminiModelPattern`) so the provider only advertises models that resolve back to it.
- Refreshed the Gemini model names in the `models` command help text to current releases — `gemini-3.1-pro-preview`, `gemini-3.1-flash-lite`, `gemini-3.5-flash` — all verified present in the live API catalog. The previously listed `gemini-1.5-*` names were retired by Google.
- Documented the Gemini chat provider in `ARCHITECTURE.md`: the AI Pipeline / Provider behavior section now covers `gemini-*` routing, the REST transport, the `responseSchema` sanitization, and the catalog filter.
- Added a `tests/gemini-provider.test.js` case proving non-`gemini-*` `generateContent` models (`gemma-*`, `lyria-*`, `deep-research-*`) are excluded from the advertised catalog.

## 1.4.129 - 2026-05-20
- Added Google Gemini as a third AI chat provider alongside OpenAI and Anthropic, completing the provider registry that `1.4.120` deliberately left open for a future Gemini entry. A workspace can now switch its default or complex chat model to a `gemini-*` model with no code changes; names matching `/^gemini-/` route to the new `src/ai-providers/gemini-provider.js`, and `WorkspaceAI` consumes the provider registry generically so no dispatcher changes were needed.
- `GeminiProvider` implements the full `AIProvider` interface against the Google Generative Language REST API (`generateContent`) rather than a vendor SDK: text and JSON responses, model-catalog lookup, validation, and a connectivity probe. The API key is passed via the `x-goog-api-key` request header (never a URL query parameter), and `TestConnectivityAsync` returns the same typed `code` field (`auth_failed` / `rate_limited` / `overloaded` / `api_error`) as the Anthropic provider.
- Added the optional workspace field `GEMINI_API_KEY`, validated in `src/workspaces.js`. The Gemini chat provider reuses the key already used for grounded web search; switching to a `gemini-*` model rejects cleanly when the key is missing instead of failing later inside the request. The `models` command and `run-diagnostics` now include Gemini.
- The Gemini provider strips JSON Schema keywords that Gemini's `responseSchema` rejects (`additionalProperties`, `$schema`) before sending a structured-output request, so the shared OpenAI-shaped schema assets under `data/static/ai/` work unchanged across all three providers — without this every `gemini-*` JSON-response call would fail with a 400.
- Added `tests/gemini-provider.test.js`, a standalone suite that stubs `global.fetch` in isolation (so it cannot leak into the SDK-mocking provider tests) covering the REST transport: endpoint construction, the auth header, payload shape, schema sanitization, error paths, model-catalog parsing, and connectivity code mapping. Registry routing and `Build()` for the Gemini descriptor are covered in `tests/ai-providers.test.js`.

## 1.4.128 - 2026-05-20
- Fixed thread-context upload fallthrough after file errors. `ChatModule.#TryStoreThreadMemoryFileAsync(...)` no longer conflates "Markdown file was detected" with "Markdown file was successfully stored as context memory." Oversized uploads, Slack download failures, and HTML/error responses now return a handled-but-not-stored result so both `#OnAppMentionAsync` and `#OnMessageAsync` stop after posting the user-facing failure instead of continuing into an ungrounded AI answer.
- Redacted Slack private file metadata from chat logs. Thread-memory ingestion now logs only whether `url_private_download` was present plus the file host, and the app-mention event log now records a sanitized file summary (`name`, `size`, `host`, `hasDownloadUrl`) instead of serializing the raw Slack file object with its private URLs.
- Hardened `SlackApp.GetFileContentAsync(...)` against bearer-token leakage on redirects. The first fetch still uses `redirect: 'manual'`, but Sleuth now forwards the workspace `LIVE_TOKEN` only on same-origin redirects, follows cross-origin signed URLs without auth headers, rejects non-HTTPS redirect targets, and logs only the redirect host instead of the full redirected URL.
- Added regression coverage for both bug families: `tests/chat-module.integration.test.js` now proves failed Markdown uploads do not fall through to an AI answer in either the app-mention path or the thread auto-response path, and `tests/slack-app-file-download.test.js` covers cross-origin auth stripping, same-origin auth preservation, and non-HTTPS redirect rejection. Validation: targeted Jest suites plus `npm run build`.

## 1.4.127 - 2026-05-18
- Renamed the canonical workspace model-switch command to `switch-models`, while keeping `switch-model` and the older `model-switch` spelling as backward-compatible aliases. Help text, the `models` command output, route diagnostics, and RMM/help-mode command suggestions now all point operators at `@Sleuth AI switch-models:...` as the preferred syntax.
- Renamed the canonical GitHub sync command to `sync-github`, while keeping the older `github sync now` phrasing as an accepted alias. Command catalog metadata, registered reminder routes, and regression coverage now align on `sync-github` as the stable action-first name.

## 1.4.126 - 2026-05-17
- Added a dedicated live file-context harness at `scripts/slack-harness-file-upload.js`, wired as `npm run slack:harness:file-upload -- ...`. The harness boots Sleuth's real `SlackApp`, `StatsModule`, `RemindersModule`, `NotionModule`, and `ChatModule` in one-shot mode (no long-lived Socket Mode listener), uploads a local Markdown file to Slack, then invokes the normal app-mention handler chain locally against the live Slack file object so operators can debug thread context memory end to end from the CLI.
- Hardened the file-upload harness around the first live-review nits: it now rejects oversized local files up front using the same `200 KB` context-memory cap enforced by `ChatModule`, ignores `ENOENT` if two processes race while clearing a stale lock file, and preserves the primary harness failure if runtime cleanup also throws on the way out.
- Hardened the new file-upload harness with actionable Slack scope diagnostics. If the workspace bot token cannot upload files, the harness now reports the exact missing scope (`files:write`) and the currently granted scopes instead of failing with a bare `missing_scope` error string.
- Fixed the upload parser behind `SlackApp.UploadFileAsync(...)`. Slack's live `filesUploadV2` response is nested one level deeper than the original harness assumed (`resp.files[0].files[0]`), so the harness was normalizing uploaded Markdown files as blank metadata (`url_private_download: ""`, `size: 0`) and then failing to download them. The parser now unwraps the real file payload and keeps backward compatibility with simpler direct-file mocks.
- Fixed live harness thread correlation for repeated test questions. When the same `@Sleuth-dev ...` question text was reused across multiple uploads, the harness could match an older message with the same text and post the reply into that earlier thread. Upload-message resolution now prefers the uploaded Slack file ID over comment text so the operator sees the reply under the exact visible upload being tested.
- Live validation against the `neochrome-dev` workspace showed the current Slack bot token is missing the file scopes needed for this feature family: `files:write` blocks the new upload harness, and a direct `files.list` probe also reports missing `files:read`. That means the current development Slack app configuration cannot fully support document-context uploads until its OAuth scopes are expanded and the app is reinstalled.
- Fixed Slack file downloads returning HTML instead of raw file content. `GetFileContentAsync` was calling `url_private` (Slack's web-preview URL) which can return an HTML wrapper page for text files when fetched programmatically — even with a valid auth token. The fix switches to `url_private_download` (with `url_private` as fallback), which always returns raw file bytes. Added an HTML-response guard: if the downloaded content starts with `<`, the file is rejected with a user-facing error message and a server-side log entry instead of storing garbage HTML in thread context memory. Updated `SlackFileInfo` typedef to document both URL fields.

## 1.4.125 - 2026-05-17
- Fixed confirmation contamination (Codex Finding 2): when a user uploads a file with question text in the same message, the "I've loaded…" confirmation post was being included in the thread that `GatherThreadContextAsync` fetches for the same-turn AI response — appearing as prior assistant context before the model had answered anything. `TryStoreThreadMemoryFileAsync` now accepts a `SuppressConfirmation` flag; both `OnAppMentionAsync` and `OnMessageAsync` pass it as true when question text is present. The attribution footer (`Answer based on context from: filename`) covers the "which file was used" signal so no context is lost.
- Added 5 regression tests for thread context memory (Codex Finding 5): file-only upload posts confirmation without AI response; file + question suppresses confirmation and posts answer with attribution footer; follow-up reply reuses stored context and passes the Context Memory File block to the AI; attribution is absent when no context memory file exists; overwriting with a second file replaces the stored context for that thread. Extended `MockSlackApp` with `files` event field support and a configurable `GetFileContentAsync` jest mock. Suite: 584 tests, all passing (was 579).

## 1.4.124 - 2026-05-17
- Fixed thread context memory so Sleuth answers the question on the *initial* file upload instead of only posting the "I've loaded..." confirmation and ignoring the question. Previously `OnAppMentionAsync` and `OnMessageAsync` both returned immediately after storing the file, leaving the user's question unanswered. Both handlers now only return early when the message contains a file with no accompanying question text; when question text is present they fall through to the AI call, skipping command routing so admin commands are not accidentally triggered.
- Fixed context memory lookup for root messages: a root message has no `thread_ts`, so `GatherThreadContextAsync` was never called for it and the context memory block was not prepended to the AI prompt. Both handlers now derive `ContextThreadTS = thread_ts ?? (FileWasLoaded ? event.ts : null)` and use it as the thread root for the lookup — matching the key stored by `TryStoreThreadMemoryFileAsync` (`channel:event.ts`) so the block is included even for the first message in a thread.
- Added a grounding attribution footer to every AI response that was answered using a context memory file: `_Answer based on context from: *filename*_`. This gives the user a clear signal that the answer is grounded in the uploaded document, not the model's generic training knowledge. Web-search suggestions are suppressed when context memory was used (document analysis is not a web-search scenario).

## 1.4.123 - 2026-05-17
- Fixed a contradictory AI response pattern where Sleuth would simultaneously claim it could not see an uploaded document while also using content drawn from that same document (e.g. extracting party names like "Neochrome or BiomeScope" while saying "I can't see the agreement's contents"). Root cause: the system prompt did not tell the model that "the attached file" / "the uploaded document" in a thread where a Context Memory File block is present refers to that block — the model resolved the two reasoning paths independently and produced a mixed response. The chat system prompt (`data/static/ai/chat-instructions.md`) now explicitly instructs the model to treat the Context Memory File block as the document the user is referring to, to analyze it directly, and never to produce a response that both denies access to the document and uses information extracted from it.
- Added a new "Thread Context Memory" subsection to `ARCHITECTURE.md` documenting the full file-upload-to-AI-context pipeline: key derivation, immediate disk persistence, startup reload, block format prepended to thread text, and the system prompt guard that closes the "attached file" ambiguity.

## 1.4.122 - 2026-05-17
- Added Anthropic prompt caching to both `ProcessMessageWithJsonResponseAsync` and `ProcessMessageWithTextResponseAsync` in `src/ai-providers/anthropic-provider.js`. System instructions are now sent as an array with `cache_control: { type: "ephemeral" }` so repeated calls with the same schema-backed system prompt (reminder extraction, deduplication, date parsing) receive a cache hit and avoid re-paying input token costs.
- Hardened JSON parsing in both providers: `JSON.parse` is now wrapped in a try/catch in `anthropic-provider.js` and `openai-provider.js` so a truncated or malformed model response produces a descriptive error (`"Anthropic returned invalid JSON: ..."`) instead of a bare `SyntaxError` with no context on where it originated.
- Added error-code classification to `AnthropicProvider.TestConnectivityAsync`: the return value now includes a `code` field (`auth_failed` / `rate_limited` / `overloaded` / `api_error`) derived from the HTTP status so callers can distinguish a missing API key from a transient rate limit without parsing the error message string.
- Fixed Gemini API key exposure: `ProcessGeminiWebSearchAsync` in `src/workspace-ai.js` previously embedded the key as a URL query parameter (`?key=...`), making it visible in HTTP server and proxy logs. The key is now passed via the `x-goog-api-key` request header instead.
- Fixed a redundant model-name expression in `WorkspaceAI.ProcessMessageWithTextResponseAsync` (was passing `ArgModelName || this.#DefaultModelName` after already resolving it into `ModelName`; now passes `ModelName` directly).
- Added 8 new tests in `tests/workspace-ai-routing.test.js`: prompt caching blocks present for both text and JSON Anthropic requests, bare JSON Schema passthrough (no OpenAI envelope), descriptive error on malformed Anthropic JSON, descriptive error on malformed OpenAI JSON, `auth_failed` code on Anthropic 401, `rate_limited` code on Anthropic 429. Test suite grows from 569 to 577 passing tests.

## 1.4.121 - 2026-05-17
- Hardened the new multi-vendor `WorkspaceAI` surface so provider failures are no longer flattened into misleading "not found" or empty-catalog results. `GetModelAvailabilityAsync(...)` now preserves whether a model is valid, absent, blocked by missing provider config, or temporarily unverifiable because the provider catalog call failed. The `model-switch` and `set-channel-model` admin commands now surface those cases accurately instead of telling operators a model does not exist when the real problem is an unset API key or transient provider outage.
- Live model-catalog lookups now preserve per-provider fetch status instead of silently substituting `[]` on errors. The catalog-question flow refuses to answer from a partial cross-vendor catalog and names the failing provider(s), which keeps "Anthropic/OpenAI catalog fetch failed" distinct from "this workspace genuinely has no chat models available".
- Updated operator-facing workspace configuration docs and templates to document `ANTHROPIC_API_KEY`, and updated `ARCHITECTURE.md` to describe the more flexible multi-vendor AI layout: `src/workspace-ai.js` as the workspace-scoped dispatcher, provider implementations under `src/ai-providers/`, OpenAI-specific web search staying pinned to the OpenAI provider, and provider-aware validation/catalog status handling.

## 1.4.120 - 2026-05-16
- Added support for the Anthropic Claude API alongside the existing OpenAI integration, so a workspace can switch its default and complex chat models between `gpt-*` / `o*` and `claude-*` without code changes. `WorkspaceAI` is now a thin dispatcher that routes each Process* / GetAvailableModels / IsValidModel / TestConnectivity call to the provider that owns the requested model name. Routing is by prefix (`claude-*` → Anthropic, `gpt-*` / `o[0-9]-*` / `chatgpt-*` / `codex-*` / `computer-use-*` → OpenAI; unknown names fall back to OpenAI so custom IDs still work). Provider clients are built lazily, so a workspace that stays on OpenAI never instantiates the Anthropic SDK.
- Added a new optional workspace field `ANTHROPIC_API_KEY` (validated in `src/workspaces.js`). Switching to a `claude-*` model via `model-switch:default='claude-...'` rejects the change when the key is missing instead of failing later inside the SDK — `IsValidModelAsync` returns false for the unreachable provider so the existing `model-switch-command.js` flow reports it cleanly.
- Refactored the AI integration surface into `src/ai-providers/`: `index.js` (registry + model-prefix resolution), `openai-provider.js` (extracted from the old `WorkspaceAI` body), `anthropic-provider.js` (new `@anthropic-ai/sdk` wrapper using the Messages API + structured outputs for JSON responses). The OpenAI `{name, strict, schema}` JSON-schema envelope is reused for Claude — the Anthropic provider unwraps it so the existing schema files under `data/static/ai/` work unchanged.
- The `models` command now lists common Claude models alongside the OpenAI ones and notes the `ANTHROPIC_API_KEY` requirement. The live-model-catalog Q&A path (`@Sleuth AI what claude models are available?`) now fetches catalogs from every configured provider via the new `GetAvailableModelsByProviderAsync(...)`, grounds the answer in the union, and recognizes `claude`/`anthropic` as catalog-question keywords. `FilterLiveModelCatalogForChat` accepts `claude-*` IDs.
- `run-diagnostics` now probes every configured provider (via the new `TestProviderConnectivityAsync(...)`) and reports "not configured" rather than "FAILED" for providers without an API key. `src/app.js` startup probe now logs the configured default model so an admin can see at a glance which vendor was contacted.
- Gemini chat support is intentionally not implemented in this scope but the registry is structured so adding it is a single new file plus one `Providers` entry — no edits to feature modules required.
- Added `tests/ai-providers.test.js` (registry + Build) and `tests/workspace-ai-routing.test.js` (default model fallback, gpt-* → OpenAI, claude-* → Anthropic, JSON dispatch via structured outputs, missing-API-key rejection, runtime model-switch re-routing). Updated `tests/chat-module.integration.test.js` mock to expose `TestProviderConnectivityAsync` and `GetAvailableModelsByProviderAsync`. 569 tests pass.

## 1.4.119 - 2026-05-15
- Added a 🛑 stop-reaction to handsfree mode. When a user adds an `octagonal_sign` reaction to any message in a handsfree thread, Sleuth posts "Got it, I'll stop monitoring this thread unless you tag me again." and stops auto-responding to subsequent messages in that thread. The reaction can be placed on any message — root or reply — and `GetMessageThreadTsAsync` (new method in `slack-app.js`) uses `reactions.get` to resolve the thread root regardless. `#ShouldRespondToMessageAsync` now treats `octagonal_sign` identically to `no_bell` when scanning thread reactions, so the suppression persists across app restarts without any additional state. Adding a `bell` reaction after a 🛑 re-enables handsfree mode as expected.

## 1.4.118 - 2026-05-15
- Fixed a restart-time hole in the new Slack List title-edit sync. `1.4.117` correctly handled live `updated` events from a managed per-user row, but if the app restarted before the next poll, the first post-startup scan saw that row as `added`, merely re-adopted the `reminder_id`, and skipped summary reconciliation. `ListsModule` now reconciles the row summary during managed-row adoption too, so previously edited per-user rows self-heal back into the reminder JSON on the first poll after startup.
- This specifically closes the live dev-server case where the Slack List row already showed `test manual edit` but `data/runtime/reminders/neochrome-dev_reminders.json` still held the old title because the deployment restart reset the poll baseline before the summary write-back occurred. `#lessonslearned`: once an external poller uses diff-based change detection, startup "adoption" paths must enforce the same semantic reconciliation as steady-state update paths or restarts become silent data-loss windows.

## 1.4.117 - 2026-05-15
- Extended the per-user Slack Lists sync so manual title edits now round-trip back into Sleuth reminders instead of being silently ignored. When a managed row's `summary` field changes in a durable per-user list, `ListsModule` now treats that as an inbound edit, persists the new task title back into the reminder JSON, and mirrors the updated title to the shared list plus any other synced list contexts that track the same reminder.
- Added `SlackFormatUtils.RichTextToMrkdwn(...)` and `ReplaceReminderSummary(...)` so Slack Lists rich-text rows can be converted back into Slack mrkdwn without degrading mentions/links, and so Sleuth can rewrite only the mutable `Key task(s)` section of a reminder while preserving the original quoted-message envelope when the reminder came from a real Slack message.
- Added focused regression coverage in `tests/slack-format-utils.test.js` and `tests/lists-module.test.js` for summary round-tripping. `#lessonslearned`: once a per-user list becomes genuinely editable, "summary text is immutable" stops being a safe simplifying assumption; the persisted reminder model needs an explicit mutable-summary path rather than treating the List title as a disposable projection.

## 1.4.116 - 2026-05-15
- Fixed a real Slack Lists permissions bug in the new per-user sync flow. Sleuth was creating durable per-user lists and then only granting the invocation channel `read` access, which left the target user opening a Sleuth-owned list in Slack's "View only" mode even for workspace owners/admins. Per-user list creation now grants the target Slack user `write` access directly via `slackLists.access.set(... user_ids, access_level:'write')`, while keeping the originating channel on a secondary `read` share for discoverability.
- `EnsureUserListAsync` now re-applies those access grants on resync too, so re-running `@Sleuth AI generate-list for @user` repairs previously created view-only per-user lists in place instead of requiring manual list deletion/recreation.
- Tightened the access-grant contract in `src/lists-module.js` so list announcements happen only after the new access calls run, and user write access is treated as the required success condition for per-user list setup. Channel read-sharing is now best-effort instead of the gate, which matches the actual feature goal: the assignee must be able to edit the list even if the broadcast/share step is imperfect.
- Added regression coverage in `tests/lists-module.test.js` for the new permission model: per-user lists now expect a user-level `write` grant plus an optional channel-level `read` grant, and setup fails specifically when Slack rejects the user write grant. `#lessonslearned`: Slack workspace role is not the same thing as object-level Lists permission; if Sleuth creates the object, the sync design must explicitly grant the human editor rights instead of assuming admin/owner status will bypass the app-owned ACL.

## 1.4.115 - 2026-05-15
- Added a new live-operator Slack Lists harness at `scripts/lists-harness.js`, wired as `npm run lists:harness -- <command> ...`. The harness boots Sleuth's real Slack wrapper plus `RemindersModule` and `ListsModule` in one-shot mode (no long-lived Socket Mode listener) so an operator or VS Code agent can drive list testing against a real workspace without poking private internals by hand.
- The harness exposes explicit subcommands for the missing live-test surfaces we found on dev: `status`, `ensure-user-list`, `poll-now`, `list-rows`, `create-manual-row`, `complete-row`, and `delete-row`. Mutating commands require `--execute`; all commands return JSON so agents can chain them deterministically.
- Added a small set of operator-facing public methods to `src/lists-module.js` to support that harness cleanly: forced poll execution, sync-status snapshots, per-user row inspection, and test-only row creation/completion/deletion that intentionally bypass Sleuth's echo-suppression path so the next poll sees them as inbound Slack-side edits.
- This closes the live-test gap where dev had only the shared list active and no server-side way to create a per-user list, force a poll, or simulate list-row mutations programmatically. `#lessonslearned`: if a feature depends on an external UI surface like Slack Lists, ship a read-write operator harness alongside the feature or "manual QA only" becomes the hidden production contract.

## 1.4.114 - 2026-05-14
- Implemented bi-directional sync between Sleuth reminders and durable per-user Slack Lists. The existing shared "Sleuth To-do's" list remains output-only and unchanged. Per-user lists are a new parallel subsystem: `@Sleuth AI generate-list for @user` now creates a persistent `Sleuth Reminders — @username` list (no date stamp) and registers it under the user's Slack ID. Subsequent calls resync the list in-place rather than creating a new one.
- Added `src/list-context.js` — a data-holder abstraction for one Slack list's sync state (`Kind`, `ItemCache`, `EchoSuppressRowIds`, `DeleteRowOnComplete` policy, etc.). `ListsModule` now holds `#SharedContext` + a `#UserContexts` map and a `#ContextsByListId` dispatch index instead of flat scalar fields, enabling arbitrarily many simultaneous lists without code duplication.
- Extended the poll loop to cover all contexts sequentially with 250 ms inter-context spacing. Echo suppression (outbound writes mark the affected row ID; next poll skips it, then clears) prevents the bot's own writes from being re-processed as inbound user edits.
- Wired inbound poll handlers for user contexts: checking a row's completed state calls `RemindersModule.CompleteReminderFromListAsync` and leaves the row as a history record; deleting a row calls `RemindersModule.CancelReminderFromListAsync` and removes it. The shared list's inbound handlers remain no-op stubs.
- Split the reminder deletion path in `src/reminders-module.js` by reason: `#DeleteRemindersAsync(ids, reason)` now routes `'completed'` to `ListsModule.HandleReminderCompletedAsync` (marks done, keeps per-user row, deletes shared row) and any other reason to `HandleReminderRemovedAsync` (deletes the row from all contexts). Added public `CompleteReminderFromListAsync`, `CancelReminderFromListAsync`, and `CreateReminderFromListRowAsync` methods to `RemindersModule`.
- Added Phase 2 create-from-row: a hand-authored row in a user's list (summary + parseable due_date required; assignee + target channel optional) triggers `CreateReminderFromListRowAsync` and writes the assigned `reminder_id` back into the row. Rows missing required fields are marked with a new `needs-info` status choice instead of silently looping.
- Removed `ListsModule.GenerateUserSnapshotListAsync` and `#BuildUserSnapshotListNameAsync` (replaced by `EnsureUserListAsync`). Removed the `ListsModule` direct reference from `RemindersReactionHandler` (completion/cancel fan-out now flows entirely through `RemindersModule`). Rewired `reminders-app-mention-handler.js` `generate-list` response copy to reflect the persistent, synced behavior.
- Updated the v2 cache format (`{ version:2, shared:{…}, userLists:{userID:{…}} }`) with legacy-flat migration on load and atomic tmp-then-rename saves. Added 8 new tests (545 total, was 538) covering `EnsureUserListAsync` create/resync, inbound completion/cancel, echo suppression, Phase 2 valid/invalid row creation, and cache v2 migration.

## 1.4.113 - 2026-05-13
- Changed the startup GitHub Actions UX so Sleuth no longer appends the CI result after the changelog block inside the main startup message. `src/app.js` now posts the standard startup/changelog message immediately and schedules a separate GitHub Actions follow-up about 4 seconds later through `src/github-actions-startup-summary.js`, which makes the test result visible as its own Slack message instead of burying it below the changelog snippet.
- Added focused follow-up coverage in `tests/github-actions-startup-summary.test.js` for the delayed Slack post path and the no-config no-op path. Live dev-server inspection also showed the current `neochrome-dev` workspace is not yet configured with `GITHUB_ACTIONS_REPO`, so no startup Actions summary will appear there until that workspace JSON is updated.

## 1.4.112 - 2026-05-13
- Added `src/github-actions-startup-summary.js`, a small startup-only helper that fetches the latest GitHub Actions workflow run for a configured repo and returns one Slack-ready summary line. The startup notification path in `src/app.js` now kicks off these lookups in parallel before posting startup messages and waits up to about 3.5 seconds for results, so the normal "Sleuth has been updated..." post can include CI status when it arrives quickly without stalling boot indefinitely.
- Added optional workspace fields `GITHUB_ACTIONS_REPO`, `GITHUB_ACTIONS_WORKFLOW`, and `GITHUB_ACTIONS_BRANCH` in `src/workspaces.js`, `config/workspace-template.json`, `docs/web-api.md`, and `README.md`. The branch filter defaults to Sleuth's current git branch, and if that branch has no runs the helper falls back to the repo's latest overall run.
- Added focused coverage in `tests/github-actions-startup-summary.test.js` for branch-scoped fetches, workflow-scoped fetches, fallback to the latest overall run, and timeout behavior, plus validation coverage for the new optional workspace fields in `tests/workspaces.test.js`.

## 1.4.111 - 2026-05-13
- Hardened the new per-user Slack Lists snapshot flow so Sleuth no longer reports success when Slack rejects the channel access grant for the generated list. `ListsModule.GenerateUserSnapshotListAsync(...)` now aborts before row creation and returns an explicit error instead of posting a success message for a list the request channel cannot actually open. Added a focused regression in `tests/lists-module.test.js` covering the `slackLists.access.set` failure path.

## 1.4.110 - 2026-05-13
- Added an additive, on-demand Slack Lists snapshot command for per-user task exports: `@Sleuth AI generate-list for @user`. The reminder command lives in `src/reminders-app-mention-handler.js`, resolves the mentioned Slack user ID, pulls that user's assigned reminders from the existing assignee index, and asks `ListsModule` to create a brand-new one-shot list for just that user.
- Added `ListsModule.GenerateUserSnapshotListAsync(...)` in `src/lists-module.js`. The new path creates an isolated list with the same reminder schema as the live synced workspace list, grants read access to the channel where the command was invoked, waits for Slack's list-propagation window, writes the selected reminders into the snapshot, and returns the list permalink/title/counts without mutating the main synced list's `listId`, schema, or reminder-to-row cache.
- Refactored the shared reminder-list schema and item-create payload construction so the live synced list and generated snapshot lists use the same Slack field contract. This keeps Task/Status/Completed/Assignee/Source/Message serialization aligned instead of forking a second Lists payload implementation.
- Added route coverage in `tests/reminders-app-mention-handler.test.js`, snapshot-isolation coverage in `tests/lists-module.test.js`, and fixed `scripts/validate-command-catalog.js`'s local SlackApp stub so `npm run validate:commands` works again after the newer `HandleAction` and reminder dependency wiring. `npm run build`, `npm run validate:commands`, and the targeted `reminders-app-mention-handler`, `lists-module`, and `slack-app-user-identity` Jest suites pass.

## 1.4.109 - 2026-05-13
- Hardened the new Slack user-identity resolver against sequential API hammering when Slack is degraded. If `users.info` fails but Sleuth has a stale cached identity, `src/slack-app.js` now places that entry into a temporary error back-off window instead of immediately treating it as expired again on the very next lookup. This keeps the stale identity available while avoiding a per-request retry loop during outages or rate limiting.
- Added a focused regression to `tests/slack-app-user-identity.test.js` proving that, after a stale-cache fallback, a second sequential read within the back-off window reuses the cached identity without making another `users.info` call. `npm run build` passes and the targeted `slack-app-user-identity`, `github-comment-relay`, and `lists-module` Jest suites pass.

## 1.4.108 - 2026-05-13
- Promoted Slack user lookup into a first-class runtime resolver in `src/slack-app.js`. `GetUserIdentityAsync(...)` now owns `users.info` lookups with an in-memory cache, in-flight request coalescing, a normalized identity payload (`DisplayName`, `RealName`, `Username`, admin/owner flags, etc.), and stale-on-error fallback so one transient Slack API failure does not immediately collapse user labeling back to raw IDs.
- Rebased `GetUserDisplayNameAsync(...)` and `IsAdminOrOwnerAsync(...)` onto that shared resolver instead of each making their own ad hoc `users.info` calls. This keeps display-name reads and admin checks consistent and avoids duplicate Slack lookups for the same user inside one runtime window.
- Extended the test harness contract in `tests/mocks/mock-slack-app.js` with `SetUserIdentities(...)` / `GetUserIdentityAsync(...)` so feature tests can exercise richer Slack identity behavior without re-implementing lookup logic per module.
- Added focused regression coverage in `tests/slack-app-user-identity.test.js` for concurrent lookup coalescing, stale-cache fallback on Slack API failure, and cache sharing across display-name/admin checks. The Slack Lists mention-rendering fix from the current worktree remains covered by the targeted Lists suite. `npm run build` passes and the targeted `slack-app-user-identity`, `github-comment-relay`, and `lists-module` Jest suites pass. `#lessonslearned`: if Slack identity resolution matters to user-facing output, do not hide it behind one-off helper methods; make it a shared cached contract early so future features inherit consistency by default.

## 1.4.107 - 2026-05-13
- Fixed the Slack Lists API contract mismatches in `src/lists-module.js`. List creation no longer sends the undocumented `channel_id` argument or uses generic `files.share` / `files.sharedPublicURL`; Sleuth now creates the List via `slackLists.create`, grants reminder-channel visibility through the documented `slackLists.access.set` method, and posts the constructed List permalink into the reminder channel as an announcement.
- Fixed reminder row updates and deletions to use Slack's documented row/cell payloads. `slackLists.items.update` now sends `cells` with `row_id` + `column_id` typed values instead of the old `{ item_id, item }` shape, and `slackLists.items.delete` now sends the documented `{ list_id, id }` payload.
- Aligned the created List schema with the reminder write path by adding explicit `status` and `completed` columns, seeding those fields on item creation, and teaching update/readback code to use the new custom columns. Also replaced the stale `slackLists.info` assumption with a documented `slackLists.items.list` existence check and fixed `slackLists.items.info` readback to consume `record`.
- Added focused regression coverage in `tests/lists-module.test.js` for the create/access flow and the update/delete request shapes. `npm run build` passes and the targeted Lists suite passes. `#lessonslearned`: when an API family is new and evolving, "method exists" is not enough validation; lock the exact request and response shapes into tests or the integration will quietly drift onto undocumented payloads.

## 1.4.106 - 2026-05-12
- Switched the Stratalist view-mode completed-item glyph from the emoji `✅` (`U+2705`) to the Unicode ballot-box pair partner `☑` (`U+2611`). The incomplete-item glyph stays as `☐` (`U+2610`), so both states now come from the same Unicode "Ballot box" range. This renders with consistent stroke weight across platforms instead of the previous mix of a flat outline and a colored/rounded emoji. Affects `@Sleuth AI view stratalist <slug-or-url>` output only; the unrelated `✅` reaction emoji for reminder completion is untouched.

## 1.4.105 - 2026-05-12
- Added a "Search the web for: <query>" Block Kit suggestion button to freeform chat answers from `@Sleuth AI`. When a user asks a general question without tagging anyone else, the bot's answer now ships with a one-click button that re-runs the question through the OpenAI web-search provider. The button is suppressed whenever the inbound message contains a user mention other than the bot, on the assumption that the user is bringing a teammate into the conversation rather than asking for an external web lookup.
- Added a `HandleAction(actionId, handler)` infrastructure to `src/slack-app.js` plus a `BlockActionInfo` typedef. Bolt runs in Socket Mode so `block_actions` deliveries ride the existing WebSocket — no new HTTP route or signing-secret plumbing was needed. Each `HandleAction` call registers a dedicated Bolt action subscription at start; the dispatcher acks within Bolt's 3-second window before running the handler chain.
- Wired the new action layer into `ChatModule.#OnChatGoogleSearchActionAsync`, which re-routes the button's carried query through the same `HandleWebSearchProviderCommandAsync` used by the explicit `web-search` command, posting the result as a sibling reply in the original thread.
- Added 3 new integration cases in `tests/chat-module.integration.test.js` covering button render, suppression on teammate mention, and the click-through web-search flow. Mirrored `HandleAction` + `SimulateActionAsync` into `tests/mocks/mock-slack-app.js`. Requires a one-time toggle: enable Interactivity & Shortcuts in the Slack app dashboard (Socket Mode means no Request URL is needed). 517/517 Jest tests pass; `npm run build` passes.

## 1.4.104 - 2026-05-07
- Updated Stratalist view-mode checklist rendering to use the exact Unicode checkbox glyphs you requested: completed items now render with `✅` (`U+2705`) and incomplete items render with `☐` (`U+2610`) instead of ASCII `[x]` / `[ ]`. This affects the read-only `@Sleuth AI view stratalist <slug-or-url>` output only.

## 1.4.103 - 2026-05-07
- Added a maintainable first-class Stratalist read-only integration: `@Sleuth AI view stratalist <slug-or-url>`. The command lives in `ChatModule` rather than the reminder pipeline, fetches the public JSON companion endpoint, and renders the shared checklist back into Slack with `[ ]` / `[x]` state plus a link back to the original Stratalist page. This ships the low-risk viewing workflow first without committing the reminder-import path yet.
- Split shared Stratalist behavior into a reusable deterministic module at `src/stratalist.js` for slug/URL normalization, public-list fetches, payload validation, due-date display formatting, and Slack rendering. The earlier spike module `src/stratalist-import.js` now depends on that shared contract instead of owning its own fetch/parsing rules, which keeps future import work from forking the external-integration surface.
- Added regression coverage in `tests/stratalist.test.js` and `tests/chat-module.integration.test.js` for shared rendering, fetch/error handling, and the new chat command route. `npm test`, `npm run build`, and `npm run validate:commands` pass.

## 1.4.102 - 2026-05-07
- Promoted `data/static/ai/command-catalog.json` from an intent-only asset into the canonical docs/source-of-truth for chat-command help metadata. Added route mappings, help visibility/order metadata, and missing catalog entries for registered chat routes such as `rmm`, `rmm ifl`, `changelog`, `ask-self`, `ask-woo`, `web-search-advanced`, and the live model-catalog question path.
- Added a shared `src/command-catalog.js` renderer/validator plus two new operator scripts: `npm run generate:help` regenerates [data/static/HELP.md](data/static/HELP.md) into a much shorter command-first guide, and `npm run validate:commands` verifies catalog shape, enforces the 1-2 sentence help-description rule, checks that every registered `ChatModule` route is covered by a catalog entry, and fails if `HELP.md` is stale.
- Extended the same registry treatment to reminder app-mention commands. `src/reminders-app-mention-handler.js` now registers its deterministic reminder/search/admin routes through `CommandRouter`, the command-catalog `RegisteredRoutes` metadata now covers those reminder routes as well, and the validator instantiates both registries before checking for drift.
- Replaced the hand-maintained admin `commands` output with catalog-driven rendering and kept the `help` command deterministic by reading the generated `HELP.md` with a catalog-render fallback. Added regression coverage in `tests/command-catalog.test.js`. `#lessonslearned`: if you want real guardrails, do not put a live LLM in the documentation build path; keep the prose generation deterministic and validate the sentence budget structurally.

## 1.4.101 - 2026-05-05
- Tightened `help <query>` guidance for vague search requests. When a user says something underspecified like `@Sleuth AI help search things`, the help-mode path no longer overcommits to a weak `web-search things` suggestion. Instead it now presents a short menu of concrete exact commands for the main search families: OpenAI web search, Gemini/Google web search, reminder search, and Notion search.
- Updated the `rmm` / help-mode intent instructions so the complex-model resolver treats vague search language (`search things`, `help search`, `find something`, `look stuff up`) as ambiguous unless the user names a source or provides a real topic. Specific queries such as `help search web for automated web browsers` still resolve directly to the appropriate search command.
- Added regression coverage in `tests/chat-module.integration.test.js` for the new vague-search help behavior. `npm test`, `npm run build`, and `npm run validate:ai` pass.

## 1.4.100 - 2026-05-05
- Extended `help` / `features` into a guidance entrypoint without changing the existing bare-command behavior. `@Sleuth AI help` and `@Sleuth AI features` still render the static help document, but `@Sleuth AI help <request>` and `@Sleuth AI features <request>` now route into the same suggestion-only intent resolver used by `rmm`, returning the best exact command instead of the generic help file.
- Added a more specific `help/features + query` command route ahead of the bare help route in `ChatModule`, and updated `src/chat-commands/help-features-command.js` so this “help mode” never executes actions — it only suggests the matching command, along with permission, normalization, rationale, and confidence.
- Added regression coverage in `tests/chat-module.integration.test.js` for the new guidance-mode behavior: bare `help` still returns documentation, while `help switch models` and `features search web ...` produce intent-backed command suggestions. `npm test`, `npm run build`, and `npm run validate:ai` pass.

## 1.4.99 - 2026-05-05
- Expanded the `rmm` command-intent corpus from a narrow model/admin slice into a broader command-only retrieval layer. The curated catalog in `data/static/ai/command-catalog.json` now includes web-search providers, Notion search, reminder search/list commands, reminder channel toggles, GitHub sync/test commands, `show-stats`, and `ping`, so the complex-model resolver sees the commands users actually mean instead of only model-switch/diagnostics candidates.
- Extended the `rmm` structured schema with `query_text` and updated canonical-command building so intent resolution can return exact search-style commands such as `web-search <query>`, `gemini-search <query>`, `notion search <query>`, and reminder search commands, rather than clarifying simply because the earlier schema only had model-name fields.
- Improved command retrieval scoring by including syntax examples in the lexical match surface, and added regression coverage for the exact gap that motivated this pass: a request like `rmm search google for automated web browsers` now surfaces the web-search candidates to the resolver and can suggest `gemini-search automated web browsers`. `npm test`, `npm run build`, and `npm run validate:ai` pass.

## 1.4.98 - 2026-05-05
- Added an `rmm` / `rmm ifl` command-intent layer for Slack app mentions. `@Sleuth AI rmm <request>` now runs a dedicated structured-output intent pass through `WorkspaceAI`'s complex model against a curated command catalog in `data/static/ai/command-catalog.json`, then replies in-thread with the closest exact Sleuth command. `@Sleuth AI rmm ifl <request>` uses the same resolution path but will only auto-execute commands explicitly pre-authorized in the catalog (`CanExecuteWithIfl`) so the feature cannot turn into a freeform command executor.
- Added a shared normalization hints file at `data/static/ai/command-normalization.json` and wired it into direct command routing. Common model aliases such as `gpt5`, `gpt 5`, and `chatgpt 5` now normalize to `gpt-5`, and relaxed direct forms like `model-switch 'gpt 5'` and `set channel model 'gpt5 mini'` canonicalize before the `CommandRouter` runs. This fixes the missing-dash / missing-colon frustration without weakening the underlying handler contracts.
- Added new AI assets (`rmm-instructions.md`, `rmm-schema.json`) plus regression coverage in `tests/chat-module.integration.test.js` and `tests/command-intent-resolver.test.js` for fuzzy direct-command parsing, `rmm` suggestion mode, and `rmm ifl` pre-authorization gates. `npm test`, `npm run build`, and `npm run validate:ai` pass.

## 1.4.97 - 2026-05-05
- Hardened workspace config validation for persisted model overrides. `Workspaces.ValidateWorkspaceInfo` now rejects non-string or empty `DEFAULT_MODEL_NAME` / `COMPLEX_MODEL_NAME` values, so a malformed workspace JSON fails fast with a clear config error instead of leaking a bad model name into `WorkspaceAI` and failing later during startup or OpenAI requests.
- Restored fail-open behavior for optional client search mappings. `src/client-mapping.js` now returns an empty mapping set when `data/static/client-channel-mapping.json` is missing or contains invalid JSON, instead of throwing and potentially breaking `search reminders` flows in environments where that file is absent or corrupt.
- Added regression coverage in `tests/workspaces.test.js` for optional model-name validation and in `tests/client-mapping.test.js` for missing/invalid client-mapping config handling.

## 1.4.96 - 2026-05-05
- Manual `:alarm_clock:` reminders with no explicit time trigger no longer blindly copy the original message into the task bullet. Previously the force-schedule fallback in `src/reminders-module.js` replaced the AI analysis with a synthetic `"tomorrow morning"` reminder and set `reminder_message` to the raw Slack text, so question-style client asks like `How hard is it to make our Ground Advantage $5 shipping to $6` surfaced verbatim in the scheduled reminder. The fallback now makes a second, narrow AI pass through `RemindersAIPipeline.ExtractManualReminderTaskAsync()` using a dedicated prompt/schema pair (`manual-reminder-task-instructions.md` / `manual-reminder-task-schema.json`) to infer a concise imperative task title such as `Change Ground Advantage $5 shipping to $6`.
- Added regression coverage in `tests/reminders-integration.test.js` for the full `:alarm_clock:` force-schedule path and in `tests/reminders-ai-pipeline.test.js` for the new manual-task extraction prompt/example. `npm test`, `npm run build`, and `npm run validate:ai` pass.

## 1.4.95 - 2026-05-05
- `model-switch:'<model>'` now persists across service restarts. Previously the command only mutated the in-memory `WorkspaceAI` instance — every reboot reverted to the hardcoded defaults (`gpt-4o-mini` for chat, `gpt-4o` for date extraction), and admins had no way to make a new default stick without editing source. The handler now writes the new value to optional `DEFAULT_MODEL_NAME` and `COMPLEX_MODEL_NAME` fields on the workspace JSON via `Workspaces.SaveWorkspaceInfoAsync`, and `WorkspaceAI`'s constructor reads those fields at boot. Priority order: explicit constructor arg > workspace JSON field > hardcoded fallback. Backwards-compatible — workspaces that have never run `model-switch` keep using the hardcoded defaults exactly as before.
- The persist call happens before the user-facing "Default model switched to '<name>'" reply, so a persist failure (disk full, permission denied) surfaces as the existing "Failed to switch model: <error>" message rather than a misleading success.
- Added a new `tests/model-switch-command.test.js` suite (2 cases) asserting the persist callback fires with the mutated `WorkspaceInfo` after a successful switch and is *not* called when the requested model fails the live-catalog validation. Added one constructor test in `tests/workspace-ai.test.js` confirming `DEFAULT_MODEL_NAME` / `COMPLEX_MODEL_NAME` from the workspace JSON are honored at boot, with the hardcoded fallbacks still kicking in when those fields are absent. 452/452 Jest tests pass.

## 1.4.94 - 2026-05-05
- Fixed `ask-self` route matcher to tolerate punctuation between the command and the query. The previous regex `/^ask-self\s+(.+)/is` required whitespace as the only separator, so a phrasing like `ask-self, how does X work?` or `ask-self: explain Y` did not route to the RAG-grounded handler — instead it fell through to the freeform LLM chat path, which has no Sleuth corpus and produces hallucinated boilerplate answers about the system. The new regex `/^ask-self\b[\s,:;.!?]+(.+)/is` accepts whitespace, comma, colon, semicolon, period, exclamation, and question mark as separators while `\b` keeps `ask-selfanswer` and `ask-self-foo` from matching.
- Added 8 positive cases (whitespace, double-whitespace, comma, colon, semicolon, period, exclamation, question mark) and 4 negative cases (no separator, hyphen suffix, no query, trailing space only) as regression coverage in `tests/chat-module.test.js`. 448/448 Jest tests pass.

## 1.4.93 - 2026-05-05
- Web-search provider failures (`web-search`, `gemini-search`, and their aliases) now surface the underlying provider error message into the Slack reply instead of the generic `Sorry, I couldn't complete that web search. Check the logs for details.` The new reply is a one-line preamble plus the actual error in a code block, e.g. for a Gemini `API_KEY_INVALID` you now see the full Google `INVALID_ARGUMENT` payload directly in Slack instead of having to SSH into the server to read the journal. Truncated at 600 chars; any `key=<value>` substring (e.g. an embedded fetch URL) is rewritten to `key=<redacted>` before posting so a network-error message can never leak the workspace API key.
- Added `tests/chat-module.integration.test.js` regression cases covering both behaviors: surfaces the underlying error message verbatim, and redacts an `AIzaSy…`-style key embedded in a fetch error URL. 446/446 Jest tests pass.
- Added regression coverage for the previously fixed `model-switch` invariants (admin gate + route anchoring) — `test(model-switch): regression coverage for admin gate + route anchoring` (2 cases). The fixes shipped in v1.4.90 but lacked tests, so a future refactor of `CommandRouter` could have silently regressed them.

## 1.4.92 - 2026-05-05
- Expanded `@Sleuth AI search reminders <query>` so the haystack now includes the originating channel name and any GitHub issue/PR URLs on the reminder, in addition to `ReminderMessageText`. A reminder posted in `#client-a-eng` or linking `github.com/Acme/client-a-app/issues/42` now matches `search reminders client-a` even if the reminder text never mentions the client. Both exact and fuzzy (Levenshtein) match paths share the same haystack via `#BuildReminderSearchHaystack`.
- Added a client-tag layer at `data/static/client-channel-mapping.json` (loaded by `src/client-mapping.js`) mapping client names + aliases to channel IDs, channel-name patterns, and GitHub repo patterns. When a search query mentions a client name as a whole word, the search expands to include all reminders matching that client's mappings — letting `search reminders client-a` reach private/renamed channels whose names don't contain "client-a". The mapping file ships with one example Client A stub; populate `ChannelIDs`/`ChannelNamePatterns`/`GitHubRepoPatterns` per client.
- Added two reusable admin scripts to help populate the client mapping: `scripts/reconcile-channels.js` (paginated `conversations.list`) and `scripts/reconcile-users.js` (paginated `users.list`). Both resolve a Slack token from `--token` → `SLACK_BOT_TOKEN` env var → `--workspace <name>` (workspace JSON's `LIVE_TOKEN`), and write sorted JSON to stdout or `--out <path>`.
- Added Jest coverage in `tests/client-mapping.test.js` (resolution + match predicates) and three new cases in `tests/reminders-app-mention-handler.test.js` (channel-name match, GitHub-URL match, channel-ID-via-mapping match). All 442 tests pass.

## 1.4.91 - 2026-05-05
- Improved reminder extraction guidance for short follow-up clauses that inherit prior task context. Messages like `CBDAffs turned off on Client C. Will do Client A tomorrow morning.` should now preserve the carried-forward action and schedule `CBDAffs turn off on Client A` instead of over-compressing to `Do Client A`.
- Added a Jest guard to keep the carry-forward reminder extraction example in the prompt.

## 1.4.90 - 2026-05-01
- Hardened `model-switch` command: it is now restricted to workspace admins/owners, and command parsing is anchored to the start of the mention-stripped command text so conversational mentions of `model-switch:...` no longer route as a command.

## 1.4.89 - 2026-05-01
- Refactored `ChatModule` for SRP/OCP. Adding a new chat command no longer requires edits in two places (the dispatcher in `#OnAppMentionAsync` and `DescribeChatRoute`); both now consume a single `CommandRouter` registry populated by `#RegisterCommandRoutes`. Adding a new web-search provider no longer requires edits in 4+ places (dispatcher, route describer, two handlers, `commands` reference output); all consume the new `WebSearchProviders` registry in `src/web-search-providers.js` keyed by `{ Id, Aliases, Label, LoadingMessage, CommandsListDescription, InvokeAsync }`.
- Extracted all 16 chat command handlers from `src/chat-module.js` into per-command files under `src/chat-commands/` (e.g. `restart-command.js`, `ask-self-command.js`, `web-search-provider-command.js`, `model-switch-command.js`, etc.). Each handler is a free function with no `require('../chat-module')` and no access to `#`-private fields — the route registration in `#RegisterCommandRoutes` is the only binding glue, passing only what each handler needs from `this`. The two near-identical web-search handlers (`#OnWebSearchCommandAsync`, `#OnGeminiSearchCommandAsync`) collapsed into one shared `HandleWebSearchProviderCommandAsync` that takes the matched provider as a parameter.
- `static DescribeChatRoute` is now `#DescribeChatRoute` (instance method) since it reads from the instance-level router. Routes carry an optional `DescribePattern` so route classification can stay generous (e.g. `/^model-switch:/i` matches malformed commands too) while dispatch stays strict (`/model-switch:'([^']+)'/i`), preserving the original wrench-triage diagnostic behavior.
- `chat-module.js` shrank from 2390 to 1574 lines (−816). All 431 Jest tests pass; zero new TypeScript errors. No behavior change — pure refactor.
- #lessonslearned: Bulk regex-based extraction of class methods into separate files is brittle when the brace-counting regex eats sibling members or when handlers reach back into private state. The durable pattern is closure-binding at registration: handlers stay self-contained free functions, the registration site (`#RegisterCommandRoutes`) does the dependency injection, and `#`-private fields never leak. This refactor was attempted once before via a one-shot `unprivate.py` + regex extractor and broke the file completely; the working version landed in incremental commits with `npm test` green between each.

## 1.4.88 - 2026-04-30
- Added `google-search` and `search-google` as aliases for the `gemini-search` command — all four phrasings (`gemini-search`, `search-gemini`, `google-search`, `search-google`) now route to the same Gemini-powered handler.
- Fixed Gemini web search Slack rendering: previously the raw `searchEntryPoint.renderedContent` HTML/CSS widget was concatenated to the answer and dumped into the Slack message. The handler now extracts the structured `webSearchQueries` array instead and renders a Slack-friendly `_Related searches:_` footer of Google search links beneath the sources.

## 1.4.87 - 2026-04-30
- Added `@Sleuth AI gemini-search <query>` (and `search-gemini` alias) to support web searches powered by Google Gemini using the `gemini-flash-latest` model. This command uses the Gemini REST API and integrates Google Search Grounding to return sourced answers directly in Slack, complete with compliance HTML rendering.
- Added `GEMINI_API_KEY` as an optional per-workspace configuration setting required to authenticate Gemini-powered searches. The existing natural-language web search auto-routing continues to use the OpenAI API by default.

## 1.4.86 - 2026-04-30
- Auto-complete notifications for GitHub-linked reminders are now mirrored into the originating Slack thread in addition to the main reminder channel. After `#PostAutoCompleteNotificationAsync(...)` posts the existing top-level message to `TargetChannelID`, it calls a new `#PostOriginatingThreadNotificationAsync(...)` helper that posts the same notification text into `OriginalChannelID` threaded on `OriginalThreadTs ?? OriginalMessageID`. The mirror is skipped silently for legacy reminders that lack either coordinate, and any failure mirroring is isolated (warn-logged, never propagates) so the main-channel post outcome and the FSM transition both remain authoritative.
- Added regression coverage in `tests/github-sync-module.test.js` confirming the mirror posts when both coordinates are set, falls back from `OriginalThreadTs` to `OriginalMessageID`, and is skipped when the channel or both anchors are missing.

## 1.4.85 - 2026-04-30
- Expanded the GitHub comment-relay stop signal beyond the original 🛑 emoji. Thread replies that contain ⏹/⏹️ (`:stop_button:`, with or without the FE0F variation selector) or the case-insensitive text command `stop relay` now also mark all matching reminders as `GitHubRelayStopped`, persist that state, and acknowledge with the existing `:no_entry_sign:` reaction. Detection is centralized in a single `ContainsStopRelayTrigger(...)` helper so the trigger surface is one source of truth.
- Added regression coverage for the new triggers (⏹ alone, ⏹️ with FE0F, mixed-case `stop relay`) and a guard test confirming that messages mentioning `stop` without `relay` continue to be relayed normally.

## 1.4.84 - 2026-04-29
- Expanded natural-language web search aliases to cover casual domain-based phrasings: `check <domain.tld> ...` and `search <domain.tld> ...` now route to web search via `ExtractNaturalLanguageWebSearchQuery`. The presence of a recognizable TLD (`.com`, `.org`, `.net`, `.io`, `.co`, `.app`, `.dev`, `.ai`, `.uk`, `.us`) is the high-confidence signal; internal commands like `check if reminders are enabled` or `search my reminders` do not match. Full query text starting from the domain is passed to `ProcessWebSearchAsync` so the web search model has complete context.
- Added `search-web` as a reverse-order alias for the `web-search` command so `@Sleuth AI search-web <query>` routes through the same handler. Both spellings accept an empty or whitespace-only query and return the usage hint.
- Updated `data/static/HELP.md` web search entry to surface the domain-based phrasing examples alongside existing lookup aliases.

## 1.4.83 - 2026-04-29
- Fixed GPT-5-family chat model handling for per-channel overrides by recognizing dotted GPT-5 model IDs such as `gpt-5.5` and retrying once with temperature `1` when an unknown model rejects temperature `0`. This prevents Slack chat replies from silently failing on newer OpenAI model IDs while preserving the existing centralized model-configuration contract.
- Expanded `@Sleuth AI models` to show the current channel, that channel's override, the effective chat model in-context, the workspace default, the complex/date-extraction model, and the number of saved channel overrides. `show-channel-model` now reuses the same override/effective-model wording for consistency.
- Expanded `:wrench:` chat diagnostics beyond `ask-self`: Sleuth now posts generic chat triage for app-mention/Sleuth-owned chat threads, including routing classification, auto-response state, effective model selection, and stored thread context-memory status, while still falling through to reminder triage for unrelated messages and reminder metadata.
- Added chat AI latency logs that record success/failure timing, selected model, channel, and prompt character count for normal replies and override fallbacks. This makes slow GPT-5-family replies observable in production logs instead of looking like a Slack delivery problem.
- #lessonslearned: When model IDs are user-selectable at runtime, hardcoded family matching needs a defensive fallback path or operators will discover upstream naming changes before the app does.

## 1.4.82 - 2026-04-29
- Added shutdown persistence coverage for chat thread context memory by invoking `ChatModule.StopAsync()` during graceful SIGINT teardown.
- Fixed thread-memory upload responses to always reply on the root thread (`thread_ts` when present) so uploads inside existing threads do not fork into separate conversation threads.
- Hardened context-memory file upload handling by catching Slack file download failures, logging them server-side, and posting an actionable in-thread user message instead of failing silently.
- Removed `url_private` from Slack file fetch error text to avoid leaking private Slack file URLs into application logs.

## 1.4.81 - 2026-04-29
- Fixed `@Sleuth AI web-search` command parsing so a whitespace-only invocation like `web-search    ` now returns the usage hint instead of falling through to generic chat.
- Hardened Slack source link rendering for web-search responses by validating source URLs and escaping reserved Slack link characters before embedding them in `<url|title>` markup.

## 1.4.80 - 2026-04-29
- Added Phase 1 web search command: `@Sleuth AI web-search <query>` sends the query through `WorkspaceAI` to OpenAI's Responses API with integrated `web_search`, then posts the sourced answer back in-thread.
- Reserved `@Sleuth AI web-search-advanced <query>` for the planned buffered multi-step synthesis mode and added a clear placeholder response until that mode is implemented.

## 1.4.79 - 2026-04-29
- Natural-language questions about currently available OpenAI/ChatGPT models now fetch the live OpenAI model catalog available to the workspace API key and let the chat model answer from that grounded list. The exact `@Sleuth AI models` command still shows Sleuth's current model configuration.

## 1.4.78 - 2026-04-27
- Added per-channel OpenAI model overrides for chat replies. Workspace admins/owners can now run `@Sleuth AI set-channel-model:'<model>'` to use a more capable model in a specific channel (e.g. `gpt-4o` in a `#project-planning` channel) while leaving the workspace default unchanged elsewhere. Supporting commands: `@Sleuth AI clear-channel-model` and `@Sleuth AI show-channel-model`. The `models` and `commands` admin views were updated to surface these.
- Overrides are persisted per workspace at `data/runtime/workspaces/<WORKSPACE_NAME>_channel_models.json` so they survive restarts. Scope is limited to chat replies (app mention and hands-free message handlers) — reminder-detection AI continues using the workspace `ComplexModelName`. If a stored override fails at chat time (e.g. the model has been deprecated since it was saved), the request is retried once with the workspace default and the failure is logged.

## 1.4.77 - 2026-04-18
- Extended `GET /workspace/:name/reminders` for external integrations. The default response remains the raw reminders array, and callers can now request `?format=rebalance` for a normalized export envelope with metadata, stable lowercase state normalization, optional `activeOnly=true`, and `state=` filtering. This is intended for external consumers such as `rebalance-OS` that need to read the Neochrome reminders file over HTTP instead of copying JSON off disk.
- Web API startup now accepts `WEB_API_BEARER_TOKEN` and `WEB_API_PORT` environment overrides, while preserving the legacy `"test"` token and port `2020` defaults when those variables are absent. `sleuth-app.service` now supports an optional `/root/sleuth-app/.env.runtime` file so production deployments can set those values without editing `src/app.js`.

## 1.4.76 - 2026-04-16
- Added an admin-only `@Sleuth AI ask-woo <question>` command for querying a configured WP DB Toolkit RAG service from Slack. The integration is fail-closed per workspace, lazy-loaded so broken optional code cannot poison startup, and posts a short working acknowledgement before returning the upstream answer in-thread.
- Added per-workspace configuration fields for the WP DB Toolkit integration: `WPDBTK_RAG_ENABLED`, `WPDBTK_RAG_BASE_URL`, `WPDBTK_RAG_SERVICE_TOKEN`, and `WPDBTK_RAG_DEFAULT_SOURCE`.
- Added regression coverage for the new client helper, command gating, timeout/error handling, and lazy-load failure path.

## 1.4.75 - 2026-04-16
- Tightened the `ask-self` RAG ingest contract so source-code indexing is safer and easier to tune: code-file inclusion now follows recursive `src/**` rules while still excluding `src/rag/**`, raw code is ranked below regular docs during retrieval, and ingest skips any source file that exceeds the configured byte-size or chunk-count guards instead of letting one large module dominate the vector corpus.
- Canonicalized changelog handling in the RAG pipeline to uppercase `CHANGELOG.md` only. The lowercase duplicate filename is no longer treated as a changelog corpus source or citation label.

## 1.4.74 - 2026-04-16
- Startup changelog previews now reuse the shared Slack markdown normalizer used by `ask-self`, with a startup-specific plain-bold heading mode. `#` and `##` changelog headings are converted to Slack bold in the startup message instead of showing raw markdown or emoji-prefixed heading styling.

## 1.4.73 - 2026-04-16
- Fixed the startup changelog preview on case-sensitive systems by updating startup notification code to read the canonical uppercase `CHANGELOG.md` filename. This restores the shortened changelog snippet in Slack startup messages on Linux hosts.

## 1.4.72 - 2026-04-16
- Added a hardened one-shot Slack CLI harness for operator-driven real-workspace smoke tests: `npm run slack:harness:post -- ...`. It is dry-run by default, holds a single lock file to prevent concurrent runs, enforces a hard timeout, requires exact channel validation before posting, and authenticates through a new one-shot `SlackApp` client path without starting Sleuth's long-lived Socket Mode event loop.
- Added `PIPELINE.md` at the repo root to document the live Sleuth execution model: startup ordering, Slack event routing, reminder/chat/AI pipelines, file-based persistence, Web API responsibilities, the Jest and Mock Slack test layers, and the new one-shot Slack smoke-test harness.

## 1.4.71 - 2026-04-16
- Fixed release-blocking `npm run build` failures introduced with the `ask-self` RAG module by tightening JSDoc/checkJs types in `src/rag/`, adding a local `better-sqlite3` declaration for TypeScript resolution, and making Slack markdown normalization array inference explicit. No runtime behavior change intended.

## 1.4.70 - 2026-04-15
- Added `ask-self` app-mention command: `@Sleuth ask-self <question>` answers questions about Sleuth itself, grounded in a local RAG index built from the repo's docs, changelog, and recent GitHub PR bodies. Uses Gemini `gemini-embedding-001` for embeddings and `gemini-pro-latest` for synthesis. Index is stored in sqlite-vec under `data/rag/` (gitignored, rebuilt via `npm run rag:ingest`).
- Hard-gated to the Neochrome workspace via `NEOCHROME_TEAM_ID` allowlist. Non-Neochrome workspaces get zero response, zero RAG code entry, zero Gemini calls — the command is effectively invisible outside Neochrome. Fail-closed when the env var is unset (ask-self is inert everywhere, normal chat still works). Eight Jest regression tests in `tests/rag-ask-self-tenancy.test.js` cover the escape routes; CI static grep check in `.github/workflows/ci.yml` fails the build if the tenancy gate is removed from either gated file.
- `SlackApp.TeamId` is now captured at `StartAsync` from `auth.test` and exposed via a read-only getter for workspace-scoped feature gating.
- Containerized under `src/rag/` (ingest script, query module, external prompts) for future spin-off. Integration with the rest of Sleuth is limited to a `TeamId` getter on `SlackApp`, a new `ask-self` regex branch in `ChatModule`, and a `TeamId` getter on `MockSlackApp`.

## 1.4.69 - 2026-04-14
- Added `:mag:` discovery hint reaction: in channels where reminders are disabled, Sleuth now silently reacts to messages that look schedulable (direct ask + time trigger) so users know Sleuth is present and could help if enabled. Users can follow up with `:wrench:` for full channel/triage diagnostics. No AI calls — reuses the cheap regex shared with the deterministic fallback.

## 1.4.68 - 2026-04-14
- Workspace admins and owners can now enable/disable reminders in any channel, in addition to the channel creator. Unblocks bot setup in channels where the creator is unavailable.

## 1.4.67 - 2026-04-10
- `:wrench:` reminder triage diagnostic now reports channel status (auto-scheduling enabled/disabled, configured reminder target channel). When auto-scheduling is disabled in the current channel, the diagnostic includes a hint to enable it via `@Sleuth AI enable reminders`, closing a discoverability gap where triage would recommend `schedule` while the message was silently filtered from the auto-scheduling path.

## 1.4.66 - 2026-04-10
- Fixed GitHub comment relay not posting to GitHub when the original reminder message was a thread reply rather than a top-level channel message. Relay now stores `OriginalThreadTs` (the Slack thread root ts) at reminder creation time and matches against it; falls back to `OriginalMessageID` for top-level messages and legacy reminders without the new field.
- #lessonslearned: Slack's `thread_ts` always points to the thread root regardless of which reply in the thread triggered an action — store `thread_ts ?? null` separately from `ts` whenever the two need to be distinguished at query time.

## 1.4.65 - 2026-04-10
- Fixed GitHub comment relay crash when Slack message has no text (e.g. file-share-only or message_changed subtypes).

## 1.4.64 - 2026-04-10
- Added `:wrench:` reaction support for per-message reminder triage diagnostics posted in-thread.
- Triage diagnostics now guard against messages with no text (file shares, edits, block-kit-only) and post a clear "no text to triage" response.
- Triage diagnostic lines sanitize trigger/task values (escape quotes, collapse newlines, truncate) via new `SlackFormatUtils.SanitizeForInlineSlack` helper.
- Deterministic direct-ask fallback now rejects negation/cancellation phrases (e.g. "please don't deploy today") so the model's `ignore` recommendation is respected.
- Added deterministic fallback for direct request messages with explicit time triggers when reminder AI returns `ignore`.
- Improved reminder task text quality by falling back to actionable language when AI output is over-compressed.
- Added same-day handling for past `"this morning"` extraction to reduce accidental next-day scheduling.
- Updated reminder AI instructions for direct asks and multi-step task preservation.
- #lessonslearned: User-facing diagnostics exposed at the same reaction layer as manual scheduling are faster to adopt and easier to debug than log-only paths.

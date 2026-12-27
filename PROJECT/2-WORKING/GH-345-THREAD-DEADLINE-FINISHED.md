---
title: Thread task lists keep stated deadlines and leave out finished tasks
gh_issue: 345
source: https://github.com/HiQS-Labs/AEGIS-Sleuth-Slackbot/issues/345
status: In Progress
created: 2026-12-26
updated: 2026-12-27
owner: Claude
goal: When someone asks for the tasks in a thread, the list has the work still open at the end, with the deadlines people stated.
doc_type: bugfix
effort: 1
complexity: 2
risk: 2
phases: 1
related: [340, 342, 344]
---

# GH-345 — Thread task lists: deadlines and finished tasks

## Status

| What was just completed | What's next |
|---|---|
| Both targeted cases passed. Sonnet passed the new blind comparison. | [Current evidence](../../TESTS-RESULTS/2026-12-27+GH-345/RESULTS.md#independent-model-assessment) records a repeated title miss on the fixed sample. Each model is on hold for its own results. |

## Issue

| Issue | Scope | Acceptance check | Rating | State |
|---|---|---|---|---|
| [#345](https://github.com/HiQS-Labs/AEGIS-Sleuth-Slackbot/issues/345) | Two rules in the thread extraction prompt | Before/after measurement below, plus the existing suites | 55/45/50/85 | Qualification blocked |

Operator constraint (2026-12-26): nothing merges or deploys until a tested batch is ready. This PR stays open and joins that batch.

## Problem and evidence

Base `fdad643`. Path: `OnAppMentionAsync` → `#HandleMultiTaskExtractionAsync` (`src/reminders-app-mention-handler.js:935`) → `ExtractMultiTaskCandidatesAsync` (`src/reminders-ai-pipeline.js`), which sends `data/static/ai/multi-task-extraction-instructions.md` to the complex model. The list is posted by `#BuildMultiTaskProposalText`.

On confirm, `#HandleConfirmMultiTaskProposalAsync` builds `<@owner> title — due <deadline>` (`src/reminders-app-mention-handler.js:1083`) and passes it to `#TryScheduleRemindersAsync` with `ForceSchedule: false`. That runs the reminder analyzer again on this text (`src/reminders-module.js:2072`), and the analyzer's trigger goes to `ExtractDateWithGptAsync`, which counts from now. So a correct list and a correct schedule are two results, checked separately below.

1. **Deadlines.** The prompt says to copy an "explicit date/time" and to leave "vague (e.g. "next week")" blank unless `DeadlineConvention` is set. It does not place "today", "tonight", "tomorrow" or "asap". The date step has rules for all of them and for "next week" (`date-extraction-instructions.md`; "asap" arrives with #344), so blanking loses information the next step can use.
2. **Finished tasks.** The prompt asks for "ALL distinct actionable tasks mentioned". Nothing asks for the state at the end of the thread.

Baseline: 13 real threads, 2 runs each, with the real request ("find tasks in this thread") as the last message, as in production. They hold 16 labelled open tasks, so 32 chances over 2 runs. 9 of the 16 have a stated deadline (18 chances), 6 have none (12 chances), and 1 is not scored for its deadline because its two source messages differ. Labels were written before any prompt change. The threads are private, so only counts appear here.

| | Haiku 5.5 (medium) | Sonnet 5 (high, production's setting) |
|---|---|---|
| Items listed | 184 | 189 |
| Items that were already finished | 74 | 80 |
| Labelled open tasks found | 32 of 32 | 32 of 32 |
| Stated deadline kept on the right task | 10 of 18 | 16 of 18 |
| Undated task left undated | 12 of 12 | 12 of 12 |
| Deadline text that is not in the thread | 0 | 0 |
| Diagnostic: title names a time, deadline blank | 21 of 45 | 4 of 54 |
| Items with no owner | 44 | 27 |

Invented threads: 22 short threads with one known right answer each, 2 runs each. The current prompt gets 19 of 44 right on Haiku 5.5 and 31 of 44 on Sonnet 5. It fails on relative words, on "next week" and undated tasks when a client default is set, on reopened and replaced work, and on threads where everything is done.

The issue quotes 39 and 49 titles naming a time; this scorer also counts Tuesday, Monday and "end of week".

Consumers of the prompt: only this path. `promptVersion` is asserted in `tests/reminders-decision-capture.test.js`; `scripts/decision-replay.js` replays stored model replies, so a prompt change cannot alter it. `DeadlineConvention` is set for one client in `data/static/client-channel-mapping.json`.

Triangulate routing: "a change to a known system, no over-build temptation", so recon (above) and a small plan. No new mechanism is added.

## Solution fit

- **Outcome sought:** a confirmed list creates reminders for work that is still open, on the day people said.
- **Smallest viable bet:** edit the rules in one prompt file and move its version to `multi-task-v3`. No logic, schema or model change.
- **Alternatives rejected:** a second model pass to filter finished items (doubles cost and time for what one instruction may do); a code filter on words like "done" (cannot tell which task was done); a `status` field in the schema (needs display work, and the user does not need finished items at all); changing production's model (a separate decision, and Sonnet 5 lists as much finished work as Haiku).
- **Rollback:** revert the prompt and version. Nothing is stored in a new shape.

## Change

1. `data/static/ai/multi-task-extraction-instructions.md`:
   - Opening line: ask for all distinct actionable tasks **still open at the end of the thread**.
   - New rule: read the whole thread first, and let the latest message about a task decide its state. Leave a task out when that message shows it was done, cancelled, replaced by a newer request, or was a question that got its answer. An acknowledgment ("ok", "will do") does not finish a task. Work asked for again after it was done is open. If it is unclear whether a task is finished, keep it with low confidence and say why in the flag. The duplicate reminder ID stays a separate field.
   - Deadline rule: copy the latest deadline the thread gives for that task in the thread's own words, including relative ones ("today", "tonight", "tomorrow", "asap", "next week"), even when it is in a different message from the task (`explicit`). The one exception to copying: when the only timing is loose ("soon", "later") and `DeadlineConvention` is set, use the `DeadlineConvention` value exactly (`convention`). Loose timing with no default, or no timing at all, is null (`blank`). Never invent a deadline or move one from another task.
   - The verbatim line and the JSON template name the same exception, so the prompt does not contradict itself.
2. `src/reminders-ai-pipeline.js:58`: `PromptVersion` becomes `multi-task-v3`.
3. `tests/reminders-decision-capture.test.js`: line 168 expects v3. One new test asserts the rules in the prompt file (still open at the end, acknowledgment is not completion, relative words copied, the one `DeadlineConvention` exception). It fails on the old prompt file even with the version at v3.
4. `CHANGELOG.md`: extend the unreleased thread-task entry, checked with `git merge-tree` against #344.

Behaviour change to note: for a client with a `DeadlineConvention` (one in the shipped mapping), "next week" and undated tasks no longer get the default. Only loose timing does.

## Verification

Order matters: wording is chosen on the 13 baseline threads and the invented threads, then frozen, then checked on threads nobody has read.

1. **Baseline threads, both models, 2 runs each.** Pass when all of these hold for each model:
   - finished items fall by at least half: at most 37 for Haiku 5.5 and 40 for Sonnet 5;
   - of the 32 open-task chances, at most 1 is missed in total, and no task is missed in both runs (two different single misses fail the first part; the same task missed twice fails both);
   - stated deadlines are kept on the right task in at least 17 of 18 chances, and all 12 undated chances stay undated;
   - no deadline text is absent from the thread, other than the exact client default tagged `convention`;
   - items with no owner do not rise as a share of the list.
   The title count stays as a diagnostic and does not decide anything.
2. **Invented threads, both models, 2 runs each.** They cover each relative word, an undated control, "soon" with and without a client default, "next week" and undated with one, reopened, acknowledged, answered, cancelled, replaced, part-done and moved work, a date in another message, two tasks with one date, an unclear finish (low confidence with a flag), a duplicate of an open reminder, and a thread where everything is done (empty list). Pass when at least 42 of 44 are right for each model and no case fails in both runs.
3. **Scorer check.** The scorer accepts a right answer and rejects a deadline set to null, moved to another task or made up, and a dropped task. Already run: passes.
4. **Fresh threads.** At least 12 unread threads, current prompt against new prompt, on production's model. Two blind reviewers (Codex and Gemini) mark finished items listed, open tasks missed and which list is better, without knowing which prompt is which. Each thread counts once: a win needs both reviewers to agree; ties and splits are neutral. Pass when the new prompt wins more threads than it loses, lists no more finished items in total, and misses no more open tasks in total. If this step fails, stop and report. These threads are then used up; another wording would need newly drawn unread threads.
5. **Confirm path, in a disposable clone with #344 merged.** Take the confirmed text for "deploy next week" and "deploy asap" through the analyzer and the date step on production's model. Expect Monday 8 AM and #344's three hours. A failure here is recorded as a scheduling limit, with its own batch item; it does not change what the list should say.
6. **Suites.** `npm test`, `npm run build`, `validate:ai`, `validate:fsm`, `validate:reminder-pipeline`, `validate:commands`, `validate:changelog-tone`, the secret scan and `utils/pdda/pdda.sh run`.

What would reject an unfixed prompt: it fails step 1 (74 and 80 finished items, 10 and 16 of 18 deadlines), fails step 2 (19 and 31 of 44), and the pinned test fails on the old file.

At most two wording attempts on steps 1 and 2. If the second fails, stop and report.

### Amendment, 2026-12-26: independent labels

Both wording attempts are used. Results with the author's labels (limits in brackets):

| | Haiku, attempt 1 | Haiku, attempt 2 | Sonnet 5, attempt 1 | Sonnet 5, attempt 2 |
|---|---|---|---|---|
| Finished items (37 / 40) | 11 | 14 | 6 | 8 |
| Open tasks found (31 of 32, none missed twice) | 29, one missed twice | 32 | 32 | 31 |
| Stated deadline kept (17 of 18) | 16 | 17 | 15 | **11** |
| Undated left undated (12 of 12) | 12 | 12 | 12 | **9** |
| Invented deadlines (0) | 0 | 0 | 0 | 0 |
| No-owner share (before: 24% / 14%) | 24% | 23% | **23%** | **24%** |
| Invented threads (42 of 44) | 44 | 44 | 43 | 43 |

Attempt 2 passes for Haiku 5.5 and fails for Sonnet 5 on the bold rows. Reading the failures shows that some labels are open to dispute. One task labelled undated has "please do this asap" earlier in its thread, one dated task was later answered with "we will later", and one "asap" review was at least partly done. The author wrote those labels and has now seen the results, so the author must not correct them.

Rule, committed before any new label exists:

1. Two annotators (Codex and Gemini) get the anonymised threads and the 16 task descriptions. They do not see model output, the author's labels or this section. For every task they say open, finished or unclear, and give its latest deadline in the thread's words or "none".
2. A task counts as open, or a deadline as stated or absent, only where both agree. Anything else is not scored. All 16 tasks are relabelled, not only the disputed ones. Finished-message labels do not change.
3. The baseline and attempt 2 are scored again on those labels. No model is run again and the wording does not change. Attempt 1 is not a fallback.
4. Attempt 2 passes if, for each model, at most 1 open chance is missed and none twice, at most 1 stated-deadline chance is lost, at most 1 undated chance gains a deadline, and nothing is invented.
5. The no-owner share is reported but no longer decides. Removing finished items removes mostly owned items, so the share rises while the count falls (44 to 19, and 27 to 18). The count must not rise.
6. If attempt 2 still fails, stop and report. The fresh-thread check is unchanged and still has to pass on its own.

### Outcome, 2026-12-26: stopped before a PR

Codex failed the amendment (round 3, escalated): relabelling is fair, but rule 4 relaxed the limits after the results were known. It asked for the original strictness (at most one open miss, at most one lost deadline, no added date on undated work), at least 12 open, 7 dated and 5 undated agreed tasks, and an owner check on the same tasks. The annotators' labels meet that coverage: 15 open, 7 dated, 6 undated. Stored results on those labels, 2 runs each:

| | Haiku before | Haiku, attempt 2 | Sonnet 5 before | Sonnet 5, attempt 2 | Limit |
|---|---|---|---|---|---|
| Finished items listed | 74 | 14 | 80 | 8 | 37 / 40 |
| Open tasks found | 30 of 30 | 30 of 30 | 30 of 30 | 29 of 30 | 29 |
| Stated deadline kept | 8 of 14 | 13 of 14 | 12 of 14 | **11 of 14** | 13 |
| Undated left undated | 10 of 12 | **10 of 12** | 10 of 12 | **11 of 12** | 12 |
| Invented deadlines | 0 | 0 | 0 | 0 | 0 |
| Invented threads right | 19 of 44 | 44 of 44 | 31 of 44 | 43 of 44 | 42 |

No owner was lost on any task that both versions list.

- The finished-task rule works on both models.
- The deadline rule works on short threads. On long real threads it does not improve Sonnet 5, production's model. Most remaining misses involve relative dates in older messages: "today" or "next week" said well before the thread ended, or a date that a later "we will later" may have withdrawn.
- For those, copying the words is not clearly right either, because the date step counts from the moment of confirming. An old "today" becomes the day someone confirms.

The prompt text of attempt 2 is saved on this branch as unqualified work in progress. The version, test and changelog are unchanged. The fresh threads are still unread. To resume: decide the rule for old relative dates, revise this plan, and run a new plan review.

## Non-goals

- Which model production uses.
- Dates counted from the moment of confirming, so "tomorrow" in an old message resolves to the wrong day. Existing behaviour in `ExtractDateWithGptAsync`; a separate batch candidate.
- Unassigned tasks going to whoever confirms. A separate batch candidate.
- A rerun that finds nothing leaves the earlier list for the same thread confirmable (`src/reminders-app-mention-handler.js:1001`). Existing behaviour, more likely once finished tasks are left out; a separate batch candidate.
- `ArgCompletedReminders`, which the handler passes and the pipeline never uses. Noted, not changed.
- New test frameworks or committing the private benchmark.

## Rating rationale (2026-12-26)

55/45/50/85. Severity 45: wrong lists and wasted reminders, visible before the user confirms, no data loss. Priority 55: operator asked for it now, and it blocks the batch and the model decision. Appeal 50, neutral. Effort 85: a few prompt lines, most of the work is measurement. Recurrence: both models listed finished work in this one comparison (74 of 184 and 80 of 189 items); no earlier reports found, so the trend is unknown.

## Checkout manifest

- Task clone `gh345-thread-deadline-finished`, created 2026-12-26 from `origin/development` at `fdad643`.

## Batch checklist

**Dec 27 planning checkpoint.** The operator asked for one sweep using Advance, with no individual merges or deployments. The goal is to account for each request from the original message through the saved reminder. This draft covers the wider batch. The earlier #345 scope, failed review and two spent wording attempts remain on record. No new attempt is authorized by this draft.

### Verified starting point

- [x] Check the actual release boundary. [#343](https://github.com/HiQS-Labs/AEGIS-Sleuth-Slackbot/pull/343) promotes development `fdad643` to main `b014506`. It includes #337, #341 and #342. [#344](https://github.com/HiQS-Labs/AEGIS-Sleuth-Slackbot/pull/344) targets development at `872d025` on its feature branch. Both had passing test workflows and open review threads. #345 is local WIP `be83bc9`, with no qualifying result.
- [x] Recompute the independent-label results above from saved outputs. All four sets of 26 runs agree with the recorded totals. No new model calls or fresh threads used.
- [x] Run the handler, decision capture, integration, bulk edit and refinement suites on `872d025` (262 passed). A separate, isolated call to the duplicate checker returned `ignore / message_id` for different tasks and different owners sharing one source message. This proves the collision at that check. Reproduce through confirmation before attributing a particular lost task to it.

### 1. Agree on expected outcomes before implementation

- [x] **Approved date policy.** Keep the quoted timing and identify the specific message that last set it. Resolve relative words against that timestamp in the workspace time zone, respecting explicit zones. Show the actual date in the preview. If it has passed, show “Was due Dec 3” and hold for a new date. If no date was given, keep it blank and explain how to add one. Never silently roll forward or create a reminder from an expired phrase still in the title. Recheck elapsed deadlines at confirmation.
- [x] **Approved ownership policy.** Show the effective owner, including a configured default. Mark truly unassigned work “Needs owner” and skip it until assigned. Let the ready items proceed. Explain how to name an owner and rescan. Confirming a list must never silently assign work to the confirmer.
- [ ] Review the expanded design and fix the scorecard before new runs. Define the new scope and review budget explicitly after the escalation. Retain the original labels, thresholds and failure history. No model, effort or workspace setting changes in this batch.

### 2. Cover the whole path with regression cases

- [ ] **Source and task state.** Compare source, title, owner, deadline and final state per task. Test done, answered, cancelled, replaced, acknowledged, partially done, reopened, ambiguous and all-done work. Verify late corrections, long threads, pagination, missing context and repeated requests. Keep uncertain work visible with a reason. Check the unused completion-history input separately before treating it as evidence.
- [ ] **Dates.** Check the raw phrase, message number and timestamp against the transcript. A later message may supply the date for an earlier task. Cover today, tonight, tomorrow, next week, ASAP and its long form, EOD/COB, same weekday, before and after 5 PM, midnight, daylight saving, amended or withdrawn dates and client defaults. Keep loose timing separate from absent timing. Verify normal message detection and negative cases alongside thread confirmation.
- [ ] **Confirmation.** Test two tasks from one message with different owners and dates, a genuine duplicate, and two tasks with only one deadline. Preserve both distinct tasks and their real source links. Preserve duplicate protection on retries and normal messages. Verify the preview, immediate feedback, saved record and later digest agree after the second analysis. Show created, skipped and failed items with reasons, without exposing internal IDs.
- [ ] **Stale lists.** A newer empty scan currently returns before replacing the old proposal. Test empty, failed, overlapping and repeated scans, failed preview posting, edits after preview, double confirm, partial failure and retry. Only the latest successfully shown, still valid proposal can schedule work once. Check isolation across threads, channels and workspaces.
- [ ] **Operator cleanup in #343.** Rehearse a dry run against fixtures. Compare proposed wording to the originating message. Require evidence for closure beyond repeated bot text. Change an owner or title between review and write, then remove the retained copy of a duplicate. Verify the operator path refuses unsafe edits at write time, including changes to the retained copy. The current `--expect` check compares a downloaded snapshot. Cover the existing bot version checks too. Address the comment style finding and verify #344’s spelled-out ASAP fix before resolving reviews. No live reminder edits.

### 3. Qualify one candidate

- [ ] **Validate scoring first.** A local negative control showed a missing undated item earns undated credit. One output referencing two source messages can also earn two task hits. Neither condition occurred in the four saved sets. Each attempt-two model did have three cases with multiple candidates matching a labelled task. Adjudicate those matches blind and test missing, split, merged, swapped, invented and duplicate answers. Score verbatim evidence separately from the resulting calendar time.
- [ ] **Repeat the fixed comparison.** Run the same 13 threads twice per model. For each model require at least 29/30 open, 13/14 stated dates on the correct task, 12/12 undated, zero invented dates, no lost owners on matched tasks and no repeated miss. Cap finished items at 37 for Haiku 5.5 and 40 for Sonnet 5. Require at least 42/44 synthetic results per model with no case failing twice. Report every miss and the unassigned share. The earlier stop remains in force until the revised plan passes review.
- [ ] **Independent holdout.** Freeze the candidate before opening at least 12 unused threads. Compare against baseline on Sonnet 5 using the two blind reviewers and win rule above. Reject more missed open work or more finished items. Record deadline and owner failures separately. Never tune on the holdout. Revisit model selection separately using [#340](https://github.com/HiQS-Labs/AEGIS-Sleuth-Slackbot/issues/340).
- [ ] **Combined verification.** In isolation, integrate the exact intended changes once, including #344 and the reviewed successor to #345. Inspect the full diff against main. Check version, lockfile and latest changelog together at release preparation. Run build, full tests, AI and command validators, FSM, pipeline, isolation, rendering, tone, secret scan, PDDA, deterministic replay and authorized real-model replays. Reintroduce each defect to prove its test fails. Record the candidate tree, scores, review dispositions, rollback revision and any remaining risks in one go/no-go report. Stop on material drift.

### 4. Release only after approval

- [ ] Prefer one reviewed integration PR into development so intermediate fixes do not each trigger a dev deploy. Keep #343 on hold. Its head follows development, so earlier checks and release text will go stale. Reconcile overlapping PRs, preserve their original descriptions and document the actual release contents. Require explicit approval and verified, reported backup ZIPs before any server write, including an automatic deployment.
- [ ] After authorized integration, check development CI and read-only health. If separately authorized, exercise the Slack flow from a local client in the test workspace. Recheck the exact promotion diff, release version and all reviews on #343. Promote by merge commit only with approval. Treat production deployment as a separate approval with fresh verified backups, read-only verification and rollback criteria. Keep live cleanup and model changes separate.

**Advance handback** — Planning complete, 3 of 3 outcomes verified. No timer or pending run. Implementation remains stopped. Retain this clone for its local-only work. Reconcile any new issue intake with existing reports before publishing.

## Approved batch direction, 2026-12-27

The operator approved the sweep, including “Needs owner” and “Was due Dec 3”. This section supersedes the planning hold and narrower non-goals for this batch. Retain the prior escalation and all failed measurements. Use Sonnet 5.5 at its API default in place of Sonnet 5 for testing, with fresh baseline measurements at the same token rates. Keep Haiku 5.5 medium. Apply the same fixed gates above including the 40 finished-item ceiling for the replacement model and verify the improvement against its own baseline. No production model changes, release, merge or deploy. The two old wording attempts are spent. This is a source-aware implementation, with a frozen scoring contract and independent QA before publication.

1. Include the two #344 commits in this candidate. In RemindersAIPipeline keep the open-task rules, version the prompt and require a deadline source number for stated dates. Validate against numbered Slack messages and derive timestamps from those messages. Verify the quoted time belongs to that source. Resolve once at proposal time using the existing date extractor with an optional source clock and no roll-forward or jitter. Check DST and explicit zones. Fail closed on invalid references, elapsed dates, missing dates or owners. Keep the original date phrase separate for scoring. Test against the agreed labels with missing and ambiguous matches accounted for.
2. In RemindersAppMentionHandler show effective owners, overdue dates and concrete future dates. Invalidate older proposals before scanning. Fence overlapping async calls by proposal identity, consume once, check current human thread contents and deadline before scheduling, and explain skips. Test failed post, changed source, retry, blank title, duplicate and empty results. Avoid identifiers in output.
3. Pass reviewed fields as optional context through the existing injected TryScheduleRemindersAsync gateway. Keep the existing factory, duplicate check, queue, feedback and snooze contracts. Prevent another interpretation from changing the confirmed task, date or owner. Distinguish different reviewed tasks sharing a real source timestamp while retaining duplicate suppression on retry. Verify stored record, posted feedback and digest on local fixtures. No change to ordinary messages beyond #344.
4. For operator refinement, pass a minimal expected snapshot to the existing bulk route, validate before edits including retained duplicates and reject stale values at the mutation boundary. Check races across awaits, stale dependent actions and existing principal version behavior. Avoid a new API or writer. Cover the operator client, server and stale fixtures.
5. Apply the combined checks above, record any inconclusive result and retain the branch until verified. Revert the batch to undo it. No framework, new storage service, new model setting or automatic retry loop. The earlier prompt-only solution failed because neither the date origin nor the confirmation contract was preserved.

## Batch checkpoint, 2026-12-27

The later operator approval supersedes the planning-only checkpoint. The expanded plan received independent Codex approval. The workspace handler now receives its pipeline at startup. The proposal says “Needs owner” or “Was due” with the historical date, and skips unready tasks. A 30-minute proposal lifetime, complete paginated reads and a fresh comparison before insertion protect against stale work. The release, deployment and model configuration remain on hold.

The implementation review identified four cases. A legacy task on the same message now gets a content comparison. The gateway rechecks thread state after asynchronous duplicate analysis. Quoted deadlines require complete tokens. Elapsed hours use the source instant through daylight saving transitions. All four have regression tests.

**Qualification failed.** See the [test record](../../TESTS-RESULTS/2026-12-27+GH-345/RESULTS.md). Preserve all threshold and review history. The new holdout is spent. A subsequent iteration needs stronger open-task recall without restoring finished tasks, a separate review of ownership errors, a new unseen set, and two independent reviews. The older ordinary-message replay failures also remain open. Preserve the task clone for its local commits. No release qualification, PR publication, automatic restart or timer.

## Authorized continuation, Dec 27

The operator's Dec 27 request for Astra low and Advance until completion resumes this batch under the prior test approvals. The goal is one independently qualified candidate. Hold merges, deployments, live cleanup and model changes. No scheduled check-ins. Preserve prior attempts and thresholds. The first independent evaluation failed on missed work. The new work concerns distinct action coverage, including references to several tasks, and safe retries. Keep the two spent wording-only attempts closed. Verify the original deadline and owner gates with unique task matches before any fresh comparison. Compare on 12 unused cases drawn by the existing hash order, taking all ten remaining with six or more human messages first, then the longest remaining cases with at least four. Exclude earlier benchmark roots and secret matches as before. Freeze before inspecting the new cases. No further tuning on blind cases.


### Terminal checkpoint for this Advance run

**Repair budget exhausted, release on hold.** The operator requested completion mode. Three diagnosis, repair and verification rounds have been used for the action coverage and ordinary reply failures. No automatic continuation, timer, pending review or additional round is armed. Earlier failed assessments remain in force. See the [test record](../../TESTS-RESULTS/2026-12-27+GH-345/RESULTS.md) for the corrected first blind review and current evidence.

- [x] Reconcile the completed second review and identify where missed actions disappeared. The earlier holdout is spent.
- [x] Verify distinct owners and deadlines on one message, undated work, cancellation, a failed thread read, partial success and retry through local Slack fixtures, saved records, feedback and compact display.
- [x] Match labelled actions individually in a blinded review. Count a candidate once. Keep the limitations on partial matches visible.
- [x] Verify the local build, suite, validators, decision replay and the two new negative controls on the pre-change source.
- [ ] Qualify both models. Haiku lost the deadline on the same action twice. Keep the notification replay failure open as well.
- [ ] Only after the fixed gates pass, run the fresh blind comparison, final QA and batch release review. No model selection or release authorization is implied.

Retain the task clone with local-only work at implementation commit `4bf87c6`. The next design decision is how to preserve the relationship between a named task and a separate status or timing clause, and how to represent one notification about a dated change without duplication. Keep the existing gates. No additional wording attempts are authorized under this run.

## Operator amendment after the Dec 27 sanity check

The operator accepted independent qualification and requested the two scoped Ponytail changes with Advance in both sessions. Continue in completion mode for this approved change. No new budget for the previous three repair rounds or broad prompt experiments. One targeted implementation and verification pass. No timers, release, deployment or workspace changes.

Sonnet 5.5 can qualify independently for thread extraction. Keep its existing fixed thresholds, the fresh two-reviewer comparison and all shared checks. Apply the same original Haiku thresholds separately before considering Haiku adoption. The earlier Haiku miss cannot veto Sonnet. Neither a test run nor qualification changes a workspace's configured model.

1. Treat a progress statement plus its implementation method as one named deliverable with its own timing evidence. A separate action keeps its own date or lack of one. Use the existing schema and one model call.
2. A captured notification replay had one stored reminder with two redundant bullets. Preserve the effective period in a grounded title and leave the notification trigger intact. Check both the number of stored records and the visible task count. Preserve distinct actions and avoid broad semantic deduplication.


### Results under the amended criteria

- [x] Verify the two targeted examples and independent bullet and record counts. The ordinary replay passed 12/12.
- [x] Assess each test model independently. The earlier Haiku deadline defect did not recur. Haiku still missed undated work and an owner.
- [x] Complete the frozen Sonnet comparison on 12 previously unused threads with two blinded reviewers. Both found fewer missed open tasks and fewer finished tasks. Do not reuse these cases as unseen.
- [x] Resolve the repeated T08 scoring discrepancy. Grade the title shown to the user. Both runs omit the action. Sonnet gets 28/30 against the unchanged 29/30 minimum. See the [record](../../TESTS-RESULTS/2026-12-27+GH-345/RESULTS.md#independent-model-assessment).
- [ ] Final batch approval, integration and release stay separate. The operator has not authorized a merge, deployment or switch of workspace model.


### Advance terminal checkpoint after the amendment

The two operator-requested changes and the independent model assessment are complete. Release qualification remains blocked. The prior repair budget for missed work is exhausted. No timer or pending child run remains. The fresh 12 cases are spent. No workspace setting changed.

The implementation review requested a guard for replies that correct or cancel a proposal. Both negative cases failed before the fix and passed on `e2e5136`. The same code passed all 12 ordinary replays. Independent approval of this last delta remains outstanding. Preserve this checkout for the local-only commits. To resume the broader campaign, address the missing action in status-only titles without borrowing an unrelated action, then require the original fixed checks and an unused blind sample. A separate Haiku adoption decision still requires its undated and ownership checks.

## Operator-approved release checkpoint, 2026-12-27

The operator approved the final numbered checklist, including a single status-title repair, joint verification, one integration PR, verified backups, conditional development and production rollout, and a read-only refinement dry run. This supersedes the earlier release hold subject to those checks. The latest instruction requires a fresh blind sample if extraction changes. Extraction remains frozen.

- [x] The displayed action and target pass the original fixed criteria. The independent reviewer accepted the batch. The rescan finding was reproduced and corrected.
- [x] Reconcile #344 once, verify the release version and lockfile, and run the combined local checks. See the [decision and limitations](../../TESTS-RESULTS/2026-12-27+GH-345/RESULTS.md#batch-release-decision-for-14359).
- [ ] Verify integration CI, backups, development, promotion and production health in order. Keep #343 review resolution tied to its actual head.
- [ ] Review the current reminder inventory privately and stop at the dry run. No live edits or workspace model changes. Haiku adoption remains on hold.

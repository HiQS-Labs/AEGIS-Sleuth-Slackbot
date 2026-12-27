---
title: Thread task lists keep stated deadlines and leave out finished tasks
gh_issue: 345
source: https://github.com/HiQS-Labs/AEGIS-Sleuth-Slackbot/issues/345
status: In Progress
created: 2026-12-26
updated: 2026-12-26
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
| Two wording attempts measured; Codex escalated the scoring rule in round 3 | Stopped. Operator decides how old relative dates should be handled |

## Issue

| Issue | Scope | Acceptance check | Rating | State |
|---|---|---|---|---|
| [#345](https://github.com/HiQS-Labs/AEGIS-Sleuth-Slackbot/issues/345) | Two rules in the thread extraction prompt | Before/after measurement below, plus the existing suites | 55/45/50/85 | Plan QA |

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

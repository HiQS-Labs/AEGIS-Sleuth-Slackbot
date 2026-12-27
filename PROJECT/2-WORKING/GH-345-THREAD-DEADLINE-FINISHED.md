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
| Recon, baseline measurement and this plan | Codex plan QA, then the prompt change |

## Issue

| Issue | Scope | Acceptance check | Rating | State |
|---|---|---|---|---|
| [#345](https://github.com/HiQS-Labs/AEGIS-Sleuth-Slackbot/issues/345) | Two rules in the thread extraction prompt | Before/after measurement below, plus the existing suites | 55/45/50/85 | Plan QA |

Operator constraint (2026-12-26): nothing merges or deploys until a tested batch is ready. This PR stays open and joins that batch.

## Problem and evidence

Base `fdad643`. Path: `OnAppMentionAsync` → `#HandleMultiTaskExtractionAsync` (`src/reminders-app-mention-handler.js:935`) → `ExtractMultiTaskCandidatesAsync` (`src/reminders-ai-pipeline.js`), which sends `data/static/ai/multi-task-extraction-instructions.md` to the complex model. The list is posted by `#BuildMultiTaskProposalText`. On confirm, `#HandleConfirmMultiTaskProposalAsync` builds `<@owner> title — due <deadline>` and passes it to `#TryScheduleRemindersAsync`, where `ExtractDateWithGptAsync` turns the words into a date.

1. **Deadlines.** The prompt says to copy an "explicit date/time" and to leave "vague (e.g. "next week")" blank unless `DeadlineConvention` is set. It does not place "today", "tonight", "tomorrow" or "asap". The date step has rules for all of them and for "next week" (`date-extraction-instructions.md`; "asap" arrives with #344), so blanking loses information the next step can use.
2. **Finished tasks.** The prompt asks for "ALL distinct actionable tasks mentioned". Nothing asks for the state at the end of the thread.

Baseline: 13 real threads, 2 runs each, scored against labels written before any prompt change. The threads are private, so only counts appear here.

| | Haiku 5.5 (medium) | Sonnet 5 (high, production's setting) |
|---|---|---|
| Items listed | 182 | 201 |
| Items that were already finished | 87 | 90 |
| Labelled open tasks found | 32 of 32 | 32 of 32 |
| Title names a time but deadline is blank | 22 of 42 | 1 of 52 |

The issue quotes 39 and 49 titles naming a time; this scorer also counts Tuesday, Monday and "end of week".

Consumers of the prompt: only this path. `promptVersion` is asserted in `tests/reminders-decision-capture.test.js`; `scripts/decision-replay.js` replays stored model replies, so a prompt change cannot alter it. `DeadlineConvention` is set for one client in `data/static/client-channel-mapping.json`.

Triangulate routing: "a change to a known system, no over-build temptation", so recon (above) and a small plan. No new mechanism is added.

## Solution fit

- **Outcome sought:** a confirmed list creates reminders for work that is still open, on the day people said.
- **Smallest viable bet:** edit three lines of one prompt file and move its version to `multi-task-v3`. No code, schema or model change.
- **Alternatives rejected:** a second model pass to filter finished items (doubles cost and time for what one instruction may do); a code filter on words like "done" (cannot tell which task was done); a `status` field in the schema (needs display work, and the user does not need finished items at all); changing production's model (a separate decision, and Sonnet 5 lists as much finished work as Haiku).
- **Rollback:** revert the prompt and version. Nothing is stored in a new shape.

## Change

In `data/static/ai/multi-task-extraction-instructions.md`:

1. Opening line: ask for all distinct actionable tasks **still open at the end of the thread**.
2. New rule: read the whole thread first. Leave out a task when a later message shows it was done, cancelled, replaced by a newer request, or answered. If it is unclear whether a task is finished, keep it with low confidence and say why in the flag.
3. Deadline rule: copy the deadline the thread gives for the task in the thread's own words, including relative ones ("today", "tonight", "tomorrow", "asap", "next week"). Use `DeadlineConvention`, if set, only when the time is loose ("soon", "later"). Otherwise null. Never invent a deadline.

Behaviour change to note: for the one client with a `DeadlineConvention`, "next week" is now copied instead of being replaced by the convention.

## Verification

Order matters: wording is chosen on the 13 baseline threads, then frozen, then checked on threads nobody has read.

1. **Baseline threads, both models, 2 runs each.** Pass when all of these hold for each model:
   - finished items fall by at least half (Haiku from 87, Sonnet 5 from 90);
   - no labelled open task is lost in both runs, and at most 1 of 32 is lost overall;
   - titles naming a time with a blank deadline are at most 3 for each model;
   - items with no owner do not rise as a share of the list;
   - no deadline text appears that is not in the thread.
2. **Fresh threads.** At least 12 unread threads, current prompt against new prompt, on production's model. Two blind reviewers (Codex and Gemini) mark finished items listed, open tasks missed and which list is better, without knowing which prompt is which. Pass when the new prompt is preferred more often and misses no more open tasks than the current one.
3. **Adjacent path.** The real request message ("find tasks in this thread") is the last message the model sees; it must not be listed as a task. A thread where everything is done must give an empty list, which the handler already answers with "I did not find any distinct tasks in this thread."
4. **Suites.** `npm test`, `npm run build`, `validate:ai`, `validate:fsm`, `validate:reminder-pipeline`, `validate:commands`, `validate:changelog-tone`, the secret scan and `utils/pdda/pdda.sh run`. One existing-suite test pins the new rules and fails on the current prompt.

What would reject an unfixed prompt: step 1 fails on the current file (87 and 90 finished items, 22 blank deadlines), and the pinned test fails on it.

If step 1 or 2 fails after two wording attempts, stop and report instead of tuning further on the same threads.

## Non-goals

- Which model production uses.
- Dates counted from the moment of confirming, so "tomorrow" in an old message resolves to the wrong day. Existing behaviour in `ExtractDateWithGptAsync`; a separate batch candidate.
- Unassigned tasks going to whoever confirms. A separate batch candidate.
- `ArgCompletedReminders`, which the handler passes and the pipeline never uses. Noted, not changed.
- New test frameworks or committing the private benchmark.

## Rating rationale (2026-12-26)

55/45/50/85. Severity 45: wrong lists and wasted reminders, visible before the user confirms, no data loss. Priority 55: operator asked for it now, and it blocks the batch and the model decision. Appeal 50, neutral. Effort 85: three prompt lines, most of the work is measurement. Recurrence: seen in nearly every list from both models in one comparison; no earlier reports found, so the trend is unknown.

## Checkout manifest

- Task clone `gh345-thread-deadline-finished`, created 2026-12-26 from `origin/development` at `fdad643`.

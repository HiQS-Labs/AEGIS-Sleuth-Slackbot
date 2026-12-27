---
name: refine-reminders
description: Review a workspace's open Sleuth reminders against the Slack messages that triggered them, using four read-only Haiku 5.5 reviewers. Proposes clearer titles and reminders to close, checks every proposal in code, and shows a dry run; nothing changes until the operator approves the rows. Trigger on "refine the reminders", "improve the reminder wording", "review reminders against the original messages", "which reminders should be closed", "groom the reminder list", "/refine-reminders".
---

# Refine reminders

Four small reviewers read; one script checks; `bulk-edit-reminders` writes, after approval.

- **Reviewers** ([`reminder-reviewer.md`](reminder-reviewer.md), Haiku 5.5, `Read` tool only) compare
  each reminder with its source thread and propose `keep`, `retitle`, `complete`, `cancel` or `unsure`.
- **`refine-reminders.mjs`** rejects any proposal it cannot verify and lists it for the operator instead.
- **[`bulk-edit-reminders`](../bulk-edit-reminders/SKILL.md)** is the only write path. Read its
  "Before running" section first (tunnel, credentials).

## One-time setup

```bash
ln -s "$(pwd)/skills/refine-reminders" ~/.claude/skills/refine-reminders
ln -s "$(pwd)/skills/refine-reminders/reminder-reviewer.md" ~/.claude/agents/reminder-reviewer.md
```

The agent is available from the next session. The operator needs SSH access to the Sleuth host,
because source threads are read there through [`read-slack`](../read-slack/SKILL.md). In a sandboxed
session, run steps 1, 2 and 5 with the sandbox disabled and tell the operator.

## 1. Back up, and look up linked GitHub issues

```bash
node -- skills/bulk-edit-reminders/bulk-edit-reminders.mjs backup --workspace neochrome --env prod --tunnel
node skills/retire-closed-issue-reminders/find-closed-issue-reminders.mjs <backup.json>
```

The second command is optional. When it has run on the same backup, reviewers also see which linked
issues are closed.

## 2. Prepare four packets

```bash
node skills/refine-reminders/refine-reminders.mjs prepare <backup.json> -- --env-file ~/secrets/sleuth/vultr-sleuth-production.env
```

Flags after `--` go to `read-slack.sh`. Packets go to a private folder, `<backup>.refine/`. It prints
which reminders have no readable thread, and how many threads held only one message. If either is most of them, fix access before going on: without
the original message there is nothing to compare the wording with.

## 3. Run the reviewers

Start four `reminder-reviewer` agents in one message, one per packet, with only this prompt:
`Review <run-dir>/packet-N.json`. Save each reply unchanged as `<run-dir>/verdicts-N.json`. The
reviewers cannot write files, so the main session does it.

If `reminder-reviewer` is not installed, use another agent type that has no shell, edit or network
tools, set its model to Haiku, and tell it to read `reminder-reviewer.md` first and follow it. Never give
this job to an agent that can write: it reads messages from people outside this session.

## 4. Check, then review the result yourself

```bash
node skills/refine-reminders/refine-reminders.mjs plan <run-dir>
```

A proposal is moved to `human` (left unchanged) when:

- a close has no exact quote from a message after the request, or from a closed or merged GitHub link, or
  it only repeats the request;
- a duplicate points at a reminder that is also proposed for closing, or that is not assigned to
  everyone who owns the duplicate;
- a title fails the server's title contract, is over 90 characters or 14 words, names something the source never mentions, or belongs to
  a reminder with several tasks (a retitle would delete the others);
- the reviewer skipped a reminder, answered twice, or used an unknown verdict.

For each retitle it also prints `loses note` when the reminder has a context note, because the server
replaces that note together with the title.

The script proves that a quote exists, not that it means the task is done. So the main session reads
the thread in the packet for **every** `complete` and `cancel`, and compares every new title with the
request. Drop the ones that do not hold up. For a `human` row worth fixing, use `bulk-edit-reminders`
directly, under the same dry run and approval.

## 5. Dry run, approval, apply

```bash
node skills/refine-reminders/refine-reminders.mjs submit <run-dir> --only R01,R07 -- --env prod --tunnel
```

Show the operator the rows: old title, new title or the closing evidence, and the `human` list. **Only
after they approve specific rows**, repeat the command with just those keys and `--apply` (before `--`).
Approval covers those rows in that workspace only.

The submit takes a fresh backup first and stops, sending nothing, if the wording, owners or GitHub links of a chosen
reminder, or of the one kept in place of a duplicate, changed since the review. Only `--env`,
`--env-file`, `--backup-dir` and `--tunnel` may follow `--`. It sends one batch, up to 100 reminders. `complete` keeps a completion record;
`cancel` leaves none.

## 6. Verify

Take another backup and compare: closed reminders are gone, retitled ones show the new title, and all
others are unchanged.

## Privacy

Packets hold private Slack threads. They stay under `~/secrets/sleuth/`; never paste them into this
public repo, its issues or a commit. Delete the run folder when finished. Per `AGENTS.md`, never post
reminder IDs to Slack.

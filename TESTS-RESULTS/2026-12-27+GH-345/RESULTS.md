# GH-345 reminder batch qualification, 2026-12-27

**See the [independent model assessment](#independent-model-assessment) for the latest candidate.** Earlier failures and the original joint gate are preserved below. No workspace changes or release.

## What was tested

The candidate includes the two changes from #344 on top of development fdad643 and the local GH-345 work. Sonnet 5.5 used the API default effort and Haiku 5.5 used medium. Both Sonnet models had the same published input and output rates when checked. The Sonnet 5.5 control used the original prompt with the #344 checkout's schema. Sonnet 5 results remain historical. Private text, outputs and keys stay outside this repository.

## Fixed examples

Two runs on each of 13 threads per model. The control for Sonnet 5.5 listed 44 items marked finished, found 30 of 30 open, retained 10 of 14 deadlines and kept 10 of 12 undated. This sets the halving limit to 22. The Haiku control had 74, 30, 8 and 10 respectively.

| Candidate | Model | Finished listed | Open found / 30 | Stated / 14 | Undated / 12 | Synthetic / 44 |
|---|---|---:|---:|---:|---:|---:|
| Source evidence | Sonnet 5.5 | 6 | 28 | 12 | 12 | 44 |
| Source evidence | Haiku 5.5 | 16 | 30 | 14 | 12 | 44 |
| Include dated discussion | Sonnet 5.5 | 4 | 30 | 14 | 12 | 44 |
| Include dated discussion | Haiku 5.5 | 9 | 29 | 14 | 11 | 44 |
| Preserve undated requests, frozen | Sonnet 5.5 | 3 | 30 | 14 | 12 | 44 |
| Preserve undated requests, frozen | Haiku 5.5 | 13 | 30 | 14 | 12 | 44 |

Missing undated items get no credit. No final output served as a hit for two labelled tasks. Multiple outputs matched the same labelled source in four Sonnet and five Haiku instances. These are source-match totals, pending independent one-to-one adjudication. No owners were lost on matched source sets. No invented dates were detected. Estimates for the 26 frozen real-thread extractions were $0.591 for Sonnet and $0.050 for Haiku, excluding date resolution, other runs and reviews.

## Unseen threads

The prompt and schema were frozen before the 16 separate cases. Sonnet 5.5 ran once per case with each version. The Codex blind review preferred the candidate 9 times, the control 4 times and tied 3. Finished items listed fell from 28 to 4. Open items missed rose from 12 to 23. Date errors fell from 11 to 3 and owner errors rose from 7 to 10. Gemini completed the retry. It counted 29 finished items on the control and 6 on the candidate, 8 missed open items and 12 respectively, 4 date errors and 1, and 7 owner errors and 4. Together the reviewers gave the candidate 7 unanimous wins, 0 unanimous losses, 2 ties and 7 split decisions. Both reviewers independently counted more missed work. In F01, F04, F08 and F09 the candidate extraction already contained fewer separate actions before preview or confirmation. Some candidates combined actions. The aggregate scores do not establish a cause for every miss. The missed-work gate independently fails. Do not reuse these cases as an unseen test or relax the limits. A new evaluation needs a fresh sample and two completed independent reviews.

## Local verification

- Build and full local suite via `npm run build` and `npm test`. 3,138 Jest and 116 Node tests passed, four Jest tests skipped. All seven repository validators for AI, commands, FSM, isolation, reminder rendering, pipeline and changelog passed. Deterministic decision replay passed 23/23.
- The main and adjacent smoke paths are reproducible with `node_modules/.bin/jest --runInBand --runTestsByPath tests/reminders-integration.test.js -t 'a real thread mention'`. The actual module received a mock Slack mention. Two tasks from one message, dated by a later message, kept separate owners and the same reviewed instant through feedback, disk and compact display. Reconfirmation kept two records. In the second case a cancellation during dedup prevented the second write. No Slack writes or remote tests.
- A temporary source copy with the four changed runtime modules replaced by their #344 versions failed all 15 selected new tests. The same tests passed with the candidate modules restored.
- On each model nine source-clock date probes passed, including old relative phrases, the 5 PM cutoff, a DST boundary and explicit EST. Subsequent hardening added a deterministic elapsed-hours path and boundary checks for partial dates. The final guards have local regression coverage. The private model outputs were measured before these guard refinements.
- `node utils/reminder-replay.js utils/replay-scenarios.json` with the local test key passed 9/12 ordinary-message cases on the candidate and 8/12 on #344. Both missed GH-143 A and F (multiple tasks) and GH-55 (effective month). These failures remain open even though the control reproduced them.
- PDDA in observe mode reported 53 findings, including a legacy roadmap coverage warning for this plan. The current releases-backed ROADMAP-DASHBOARD already points here. No vendored checks or legacy roadmap entries were changed.


## Dec 27 continuation at `4bf87c6`

**No go.** The previous unseen comparison belongs to the earlier candidate. The fresh cases remain unused because the fixed gates failed. Neither model is recommended for a production change.

The first round separated requests and updates by action. Haiku retained only 10 of 12 undated examples. The second cleared timing on a blank resolution and clarified deferrals. A blind match found a previously assigned addressee missing on one Sonnet run. The third clarified directly addressed group requests. Each round ran 13 fixed threads twice and 22 synthetic cases twice on each model. Keep the failed rounds in the record.

### Final fixed results

A reviewer without model labels, timing fields or scores selected one candidate for each target from eligible titles and source text. No selected candidate served two targets. A source overlap alone is insufficient. Compound targets in T01 and T04 had partial matches and T08 relied on surrounding context, so the match count is an upper bound on full task coverage.

| Test model | Matched / 30 | Dates on selected action / 14 | Undated / 12 | Finished listed | Unassigned | Synthetic / 44 |
|---|---:|---:|---:|---:|---:|---:|
| Haiku 5.5 medium | 30 | **12** | 12 | 19 | 17/97 | 44 |
| Sonnet 5.5 default | 30 | 14 | 12 | 2 | 7/75 | 44 |

- T03 had two Haiku outputs for the same source in both runs. A vague status carried the deadline and the named work did not. Source-only scoring gave 14/14. Matching the action gave 12/14, below 13/14. The assigned owners of the selected control tasks were retained. No explicit dates failed the quote and source check. That check alone cannot prove correct attribution.
- Applying the same blind method to the earlier frozen outputs also changed the earlier Haiku result to 13/14 and identified one lost owner. The earlier Sonnet 5.5 control had 8/14 on selected actions. The earlier tables retain the original source-only figures.
- Estimated extraction cost for the final 26 real-thread calls was $0.053 for Haiku and $0.714 for Sonnet at the benchmark rates. Median elapsed times per extraction were 13.5 and 11.2 seconds respectively under concurrent load. These exclude date resolution, synthetic runs, earlier rounds and reviews.
- The ordinary replay at this revision passed 11/12. The collective-reference cases passed on the final two focused checks and the full run. GH-55 failed on all three. The full run returned two notifications and omitted the effective month. We did not loosen the count or title expectations.
- Build passed. The full local suite passed 3,145 Jest tests and 116 Node tests, with 4 Jest skips. The seven validators listed above and 23 deterministic scenarios passed. The focused suites passed 359 tests. Standalone Jest stayed open after reporting results and was stopped. The repository's standard test command with forced exit completed. The local sanitization hook passed its 32 shape rules on 900 tracked files. It has no private name rules. PDDA still reported 53 findings in observe mode.
- The new live-only fallback and withdrawn-date tests both failed against the previous runtime files from `5bc5e70` in an isolated copy and passed on this candidate. Separate integration tests verified that a rescan after a partial failure retained the first ID and produced no duplicate feedback, with different dates and owners preserved through disk and display.
- The approved plan predates the latest changes. Final code approval and a fresh blind comparison are outstanding. No PR, merge, deployment, Slack write or workspace change. To return to the previous local implementation, use revision `5bc5e70` as the reference. The integration base remains `fdad643`. Both #344 patches are already represented here.


## Independent model assessment

Operator amendment on Dec 27. Sonnet 5.5 and Haiku 5.5 qualify separately. The implementation at `0731615` uses thread prompt v5. SHA-256 of the thread instructions before and after the model tests was `bdd667539f9d35ac8b2f34f1a307b7e1f1a3a06f1a23607b8dabca551afbf795`. The control was #344 at `872d025`. Raw messages and model outputs remain private.

### What changed and what was verified

- The original notification replay counted visible task bullets as reminders. Replaying the captured analysis through the scheduler established one stored record with two redundant bullets. The harness now checks both counts independently. Offline controls with two records, two bullets, both or missing record evidence failed. The effective period and the notification time remain separate requirements.
- Before the deterministic title change, both `one notification per topic` cases failed. Run `node_modules/.bin/jest --runInBand --forceExit --runTestsByPath tests/reminders-integration.test.js -t 'one notification per topic|recipient commitment|a repaired pointer'`. Six passed. The same topic produced one bullet in one stored record. A different topic survived as a second bullet without the month. Neither case invoked another model. This repair covers direct replies to a matching proposal with a named month. It is deliberately narrow.
- The local real-model replay `node utils/reminder-replay.js utils/replay-scenarios.json` passed 12/12, including GH-55, GH-143 A and F. Real provider calls used isolated data with mocked Slack. No live messages were sent.
- Thread extraction smoke using the existing private runner with two repetitions on each model. One person asked for a region filter on a sales dashboard. The other replied “Working on that today”, explained the dropdown implementation and separately committed to drafting an onboarding checklist. All four outputs named the filter once, assigned it to the second person, quoted “today” from message 2 and left the checklist undated. The original progress example T03 also kept the named action and date together in both runs on each model.
- Build passed. The local suite passed 3,147 Jest tests with 4 skipped, plus 116 Node tests. The seven validators and 23/23 deterministic replays passed. The local sanitization hook passed 32 shape rules across 900 tracked files. The private name rules were unavailable. PDDA reported 53 observe-mode findings including the legacy roadmap check.

### Fixed comparison

Each model ran 13 real threads twice and 22 synthetic cases twice. Both passed 44/44 synthetic cases and 14/14 stated dates on matched tasks. Zero invented dates or failed quote checks. Independent title matching used a blinded packet with candidate indices and eligible source numbers. One candidate could count once only.

| Metric | Sonnet 5.5 default | Haiku 5.5 medium |
|---|---:|---:|
| Finished items listed | 4 | 18 |
| Open tasks by source | 30/30 | 29/30 |
| Open tasks by latest blind match | 28/30 | 28/30 |
| Correctly undated | 12/12 | 11/12 |
| Lost owners on matched tasks | 0 | 1 |
| Unassigned share | 9/67 | 15/97 |
| Estimated cost for 26 extractions | $0.697 | $0.054 |

Haiku remains on hold. An undated action was missing in T02 and a previously present owner was lost in T12. T08 also had one vague title. On Sonnet both disputed matches were T08. The entire candidate arrays, including owner and source references, were byte-identical to the previous two accepted Sonnet results. Both refer to a specific target and cite the request and reply, but the visible title omits the action. The prior context-aware reviewer counted them, the new reviewer did not. That yields 30/30 with the prior interpretation and 28/30 under the stricter reading. Do not hide this disagreement or treat the stricter gate as passed. Several compound tasks were also represented by partial titles. The approval to separate models did not lower the 29/30 threshold.

### New blind comparison

With the previously accepted source interpretation unchanged, Sonnet was compared on 12 unused threads against #344. The first ten had at least six human messages and two had five, selected by the recorded hash rule. Each side ran once on Sonnet 5.5. The two independent reviewers saw anonymized transcripts with randomized A/B order. All cases are now spent. The comparison informs the decision but cannot settle the fixed title dispute.

| Reviewer | Finished listed, control → candidate | Open missed | Date errors | Owner errors |
|---|---:|---:|---:|---:|
| Codex | 16 → 3 | 9 → 7 | 8 → 1 | 27 → 24 |
| Gemini | 19 → 2 | 8 → 4 | 6 → 0 | 18 → 19 |

Eight unanimous wins, one unanimous loss and three neutral decisions. The fresh comparison passed the stated win, finished-work and missed-work rules. Owner errors were mixed. The counts describe this sample only. The prior 16 cases remain excluded. No threshold change, promotion or production model change.


### Review disposition at `e2e5136`

The reviewer identified a stale-month risk when the reply corrects the proposal or says it was cancelled. The two new `qualified reply` controls both reproduced the stale month on `0731615`. The repair now requires the complete reply to be simple assent with at most a short scheduling phrase. Both controls passed along with the six related integration cases. Build, 3,149 Jest tests (4 skipped), 116 Node tests, seven validators, 23 deterministic replays and a new 12/12 ordinary model replay passed. The thread prompt, schema and pipeline hashes remained unchanged. No fresh comparison data was used for tuning. The independent code reviewer requested changes on the previous revision. The last fix has local verification only.

**Qualification remains on hold for both models independently.** The proposal shows the title and confirmation passes that title to scheduling. A reference to the right source messages cannot supply an action absent from the visible title. Count the repeated T08 misses against Sonnet, 28/30, below the 29/30 minimum. Earlier source-based results and the fresh blind result are separate evidence. Haiku also misses an undated task and loses an owner. A broader blind owner regression is uncertain. Gemini's increase came from one thread while Codex found no thread with a higher owner error count. No model selection, merge or deployment.

## Batch release decision for 1.4.359

**GO for integration review.** The operator approved one final bounded title repair and a conditional batch release. The tested release revision is `8c7c842`, tree `26a7738292a47212d59fab6cc420be9e67e762fa`. Production rollback reference is `b014506`. Development started at `fdad643`. Require green CI on the integrated change, verified backups and development verification before promotion. This record does not claim a deployment.

- The initial positive handler test failed on the status alone. The preview now recovers a named update only when the last exchange cites the status, a question to the same owner about the same target and that owner's explicit outstanding reply. Confirmation consumes the same title. The independent reviewer passed the full batch, confirmed the action and target, and confirmed the month correction and cancellation fix. The reviewer also reproduced a prior scan command hiding the exchange. A separate negative run reproduced it. Bare earlier scan commands are now ignored for title repair only. All seven focused checks pass, including mismatched owner or client, missing citations, missing assent and a later correction.
- A deterministic replay of saved model responses through the production display helper changed both T08 titles and no other Sonnet titles (2 of 67). Both now explicitly say which integration to update and on which production site. The original blinded raw extraction stays at 28/30. Scoring the two repaired titles against the same labelled actions gives **30/30 displayed**, 14/14 stated deadlines, 12/12 undated, no invented deadline, no lost owner, no repeated miss, four finished items and 9/67 unassigned. The existing synthetic result is 44/44. A better title does not grant permission to schedule an undated task.
- No new blind sample was consumed. The SHA-256 checks for the extraction instructions, schema and pipeline match the frozen candidate. The display helper changed zero of 69 candidate titles from the 12 previously blinded threads. The earlier mixed owner results still apply. This is paired display verification on saved outputs, not a new estimate of model variability.
- **Hold Haiku separately.** The display repair recovers one T08 title. It still misses an undated action in T02 and loses an owner in T12. Displayed coverage is 29/30, undated 11/12. No workspace model changes.
- Both commits in #344 are patch-equivalent to the corresponding two commits in this branch by Git range comparison. Do not merge #344 again. The three #343 concerns have coverage for unassigned confirmation, stale reviewed edits including the retained copy, and the operator-script comment. The existing snooze suppression path remains in place.
- The package version and both lockfile version fields agree with the newest changelog at 1.4.359. Build, 3,156 Jest tests (four skipped), 116 Node tests, seven validators, 23 deterministic cases and all 12 ordinary real-model replays passed. An isolated local development startup returned an empty authenticated workspace list and shut down cleanly. The hook passed 32 shape checks across 900 files. Private name rules were unavailable. No live Slack posts or remote tests were used.
- PDDA in observe mode still reports the same 53 errors as the previous run. The legacy roadmap check flags this plan even though the releases-backed dashboard links it. The release and changelog checks report zero errors.

### Integration review follow-up for #346

- Reproduced the hour-early deadline across the Los Angeles spring time change for CET, EAT and a numeric offset. All three failed before the change. The date extractor already converts explicit zones to the base offset. The proposal now leaves those instants alone and adjusts local wall times for the target day. Recognition covers common abbreviations, region/city identifiers, selected full names and numeric offsets. Unrecognized abbreviations are still a limitation.
- The 12 focused tests passed, including spring and fall transitions. In a separate Sonnet 5.5 check the initial parallel run returned HTTP 400. A serial run of the same four synthetic examples succeeded. For March 15, 2027, 5 PM CET, 7 PM EAT and 17:00 +01:00 all resolved to 16:00 UTC. Local 5 PM resolved to midnight UTC on March 16.
- Renamed new callback parameters and local bindings to match the guide. The pipeline file hash changed. The thread extraction method matched the previous revision after normalizing local names, and its prompt and schema hashes still match. No model extraction change or fresh blind sample. Replaying the saved outputs through display selection still gives 30/30 for Sonnet and leaves the 69 blind titles unchanged.
- Build, 3,167 Jest tests (four skipped), 116 Node tests, seven validators, 23 deterministic cases, 12 ordinary real-model scenarios and isolated startup passed. The 53 observe-mode PDDA errors match the previous run.

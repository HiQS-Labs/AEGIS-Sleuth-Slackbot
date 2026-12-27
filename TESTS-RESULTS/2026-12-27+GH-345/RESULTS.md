# GH-345 reminder batch qualification, 2026-12-27

**Hold.** The latest candidate fails deadline attribution and an ordinary notification replay. The earlier candidate lost open tasks on unseen threads. No release or workspace model change is qualified.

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

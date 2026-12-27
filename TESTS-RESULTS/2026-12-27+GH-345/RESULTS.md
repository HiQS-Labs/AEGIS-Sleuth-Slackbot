# GH-345 reminder batch qualification, 2026-12-27

**Hold.** The current change loses open tasks on previously unseen threads. Nothing here qualifies a release or changes a workspace model.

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

The prompt and schema were frozen before the 16 separate cases. Sonnet 5.5 ran once per case with each version. The Codex blind review preferred the candidate 9 times, the control 4 times and tied 3. Finished items listed fell from 28 to 4. Open items missed rose from 12 to 23. Date errors fell from 11 to 3 and owner errors rose from 7 to 10. The second review returned a provider safety block. No two-reviewer verdict exists. The missed-work gate independently fails. Do not reuse these cases as an unseen test or relax the limits. A new evaluation needs a fresh sample and two completed independent reviews.

## Local verification

- Build and full local suite via `npm run build` and `npm test`. 3,138 Jest and 116 Node tests passed, four Jest tests skipped. All seven repository validators for AI, commands, FSM, isolation, reminder rendering, pipeline and changelog passed. Deterministic decision replay passed 23/23.
- The main and adjacent smoke paths are reproducible with `node_modules/.bin/jest --runInBand --runTestsByPath tests/reminders-integration.test.js -t 'a real thread mention'`. The actual module received a mock Slack mention. Two tasks from one message, dated by a later message, kept separate owners and the same reviewed instant through feedback, disk and compact display. Reconfirmation kept two records. In the second case a cancellation during dedup prevented the second write. No Slack writes or remote tests.
- A temporary source copy with the four changed runtime modules replaced by their #344 versions failed all 15 selected new tests. The same tests passed with the candidate modules restored.
- On each model nine source-clock date probes passed, including old relative phrases, the 5 PM cutoff, a DST boundary and explicit EST. Subsequent hardening added a deterministic elapsed-hours path and boundary checks for partial dates. The final guards have local regression coverage. The private model outputs were measured before these guard refinements.
- `node utils/reminder-replay.js utils/replay-scenarios.json` with the local test key passed 9/12 ordinary-message cases on the candidate and 8/12 on #344. Both missed GH-143 A and F (multiple tasks) and GH-55 (effective month). These failures remain open even though the control reproduced them.
- PDDA in observe mode reported 53 findings, including a legacy roadmap coverage warning for this plan. The current releases-backed ROADMAP-DASHBOARD already points here. No vendored checks or legacy roadmap entries were changed.

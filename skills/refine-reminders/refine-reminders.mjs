#!/usr/bin/env node
// refine-reminders.mjs — split a bulk-edit-reminders backup into review packets, check the reviewers'
// verdicts, and hand the approved ones to bulk-edit-reminders. The reviewers are models and only
// propose; every rule that must hold whatever a model says is enforced here. This script never calls
// Sleuth itself: the only write path is bulk-edit-reminders, and only with --apply.
import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import SlackFormatUtils from '../../src/slack-format-utils.js';
import TitleContract from '../../src/reminder-title-contract.js';
import TaskGrounding from '../../src/task-grounding.js';

const usage = `usage: refine-reminders.mjs prepare <backup.json> [--reviewers 4] [-- <read-slack.sh connection flags>]
       refine-reminders.mjs plan <run-dir>
       refine-reminders.mjs submit <run-dir> --only R01,R02 [--apply] [-- <bulk-edit-reminders.mjs flags>]

prepare  writes packet-N.json per reviewer into <backup>.refine/ (private).
plan     checks verdicts-N.json (each reviewer's reply) and prints what is proposed.
submit   dry-runs the approved rows through bulk-edit-reminders; --apply then sends them.`;

// connection settings only: an action passed here would skip the review and --only.
const ForwardedFlags = { '--env': true, '--env-file': true, '--backup-dir': true, '--tunnel': false };
const here = path.dirname(fileURLToPath(import.meta.url));
const ReadSlackPath = path.join(here, '../read-slack/read-slack.sh');
const BulkEditPath = path.join(here, '../bulk-edit-reminders/bulk-edit-reminders.mjs');
const verdicts = ['keep', 'retitle', 'complete', 'cancel', 'unsure'];
// long threads keep their start (the request) and their end (the outcome).
const ThreadLimit = 12000;
// shorter quotes ("yes", "done") match almost any thread; reviewers add the message header line.
const MinQuote = 12;
// each read is its own SSH login; sshd starts refusing at about ten at once.
const ParallelReads = 4;

function fail(ArgMessage) { throw new Error(ArgMessage); }
function ReadJson(ArgPath) { return JSON.parse(fs.readFileSync(ArgPath, 'utf8')); }
function WritePrivate(ArgPath, ArgValue) { fs.writeFileSync(ArgPath, JSON.stringify(ArgValue, null, 1), { mode: 0o600 }); }
/** Comparable text: quote markers and whitespace differences do not matter. */
function flatten(ArgText) { return String(ArgText ?? '').replace(/^\s*>+/gm, ' ').replace(/\s+/g, ' ').trim().toLowerCase(); }

/** Link to the message that triggered the reminder; the stored one wins over a rebuilt one. */
function SourceLink(ArgRecord, ArgWorkspace) {
  const stored = SlackFormatUtils.ParseLegacyReminderContent(ArgRecord.ReminderMessageText).SourceUrl;
  if(stored && /^https:\/\/[a-z0-9-]+\.slack\.com\/archives\//.test(stored)) return stored.replace(/&amp;/g, '&');
  if(!ArgRecord.OriginalChannelID || !ArgRecord.OriginalMessageID) return null;
  const thread = ArgRecord.OriginalThreadTs ? `?thread_ts=${ArgRecord.OriginalThreadTs}` : '';
  return `https://${ArgWorkspace}.slack.com/archives/${ArgRecord.OriginalChannelID}/p${ArgRecord.OriginalMessageID.replace('.', '')}${thread}`;
}

async function ReadThreadAsync(ArgLink, ArgFlags) {
  let text;
  try { text = (await promisify(execFile)('bash', [ReadSlackPath, ArgLink, ...ArgFlags], { timeout: 60000, maxBuffer: 16 * 1024 * 1024 })).stdout.trim(); }
  catch(error) { return { error: (error.stderr || error.message).trim().slice(0, 200) }; }
  if(!text) return { error: 'the source thread is empty' };
  if(text.length <= ThreadLimit) return { text };
  const half = ThreadLimit / 2;
  return { text: `${text.slice(0, half)}\n[… ${text.length - ThreadLimit} characters omitted …]\n${text.slice(-half)}` };
}

/** Link → thread for every distinct link, a few at a time. */
async function ReadThreadsAsync(ArgLinks, ArgFlags) {
  const queue = [...new Set(ArgLinks.filter(Boolean))];
  const threads = new Map();
  await Promise.all(Array.from({ length: ParallelReads }, async () => {
    for(let link = queue.shift(); link; link = queue.shift()) threads.set(link, await ReadThreadAsync(link, ArgFlags));
  }));
  return threads;
}

/** Link states already looked up by retire-closed-issue-reminders, when it ran on the same backup. */
function GitHubStates(ArgBackupPath) {
  const file = `${ArgBackupPath}.closed-issues.json`;
  if(!fs.existsSync(file)) return new Map();
  return new Map(ReadJson(file).map(ArgRow => [ArgRow.ReminderID, ArgRow.links.map(ArgLink =>
    `${ArgLink.ref}: ${ArgLink.mergedAt ? 'merged' : ArgLink.state}${ArgLink.stateReason ? ` (${ArgLink.stateReason})` : ''} ${ArgLink.title || ''}`.trim())]));
}

async function PrepareAsync(ArgBackupPath, ArgReviewers, ArgFlags) {
  if(!Number.isInteger(ArgReviewers) || ArgReviewers < 1 || ArgReviewers > 8) fail('--reviewers must be 1 to 8');
  const records = ReadJson(ArgBackupPath);
  if(!Array.isArray(records)) fail(`backup ${ArgBackupPath} is not a JSON array of reminders`);
  if(records.length === 0) fail('the backup has no pending reminders; nothing to review');
  const workspace = path.basename(ArgBackupPath).match(/^([A-Za-z0-9_-]+)_reminders_/)?.[1];
  if(!workspace) fail('expected a bulk-edit-reminders backup named <workspace>_reminders_<time>.json');
  const RunDir = `${ArgBackupPath.replace(/\.json$/, '')}.refine`;
  // no recursive: an earlier run's verdicts must never be mixed with new packets.
  try { fs.mkdirSync(RunDir, { mode: 0o700 }); }
  catch(error) { fail(error.code === 'EEXIST' ? `${RunDir} already exists; take a fresh backup for a new run` : error.message); }

  const states = GitHubStates(ArgBackupPath);
  const links = records.map(ArgRecord => SourceLink(ArgRecord, workspace));
  const threads = await ReadThreadsAsync(links, ArgFlags);
  const rows = records.map((ArgRecord, ArgIndex) => {
    const text = String(ArgRecord.ReminderMessageText || '');
    const thread = threads.get(links[ArgIndex]) ?? { error: 'the reminder has no source message' };
    const tasks = SlackFormatUtils.ParseLegacyReminderContent(text).BulletTasks;
    return {
      // short keys: a reviewer copies these back far more reliably than UUIDs.
      key: `R${String(ArgIndex + 1).padStart(2, '0')}`,
      ReminderID: ArgRecord.ReminderID,
      AssigneeIDs: ArgRecord.AssigneeIDs ?? null,
      title: SlackFormatUtils.ExtractReminderTitle(text),
      tasks: tasks.length,
      state: ArgRecord.State ?? null,
      created: ArgRecord.CreatedOn ?? null,
      due: ArgRecord.ShouldPostOn ?? null,
      channel: ArgRecord.OriginalChannelName ?? null,
      owners: ArgRecord.AssigneeIDs ?? (ArgRecord.AssigneeID ? [ArgRecord.AssigneeID] : []),
      SourceTs: ArgRecord.OriginalMessageID ?? null,
      text,
      thread: thread.text ?? null,
      ThreadError: thread.error ?? null,
      github: states.get(ArgRecord.ReminderID) ?? [],
    };
  });
  WritePrivate(path.join(RunDir, 'run.json'), { workspace, reviewers: ArgReviewers, rows });
  const index = rows.map(({ key, title, channel, created, owners }) => ({ key, title, channel, created, owners }));
  for(let reviewer = 1; reviewer <= ArgReviewers; reviewer++) {
    const mine = rows.filter((_ArgRow, ArgIndex) => ArgIndex % ArgReviewers === reviewer - 1)
      .map(({ ReminderID: _ArgId, AssigneeIDs: _ArgOwners, ...ArgRest }) => ArgRest);
    // every reviewer sees all titles, so a duplicate in somebody else's packet can still be named.
    WritePrivate(path.join(RunDir, `packet-${reviewer}.json`), { today: new Date().toISOString().slice(0, 10), review: mine, AllReminders: index });
  }
  const unread = rows.filter(ArgRow => !ArgRow.thread);
  console.log(`prepared: ${rows.length} reminders, ${ArgReviewers} packets, ${rows.length - unread.length} with their source thread → ${RunDir}`);
  for(const row of unread) console.log(`  no thread ${row.key}  ${row.ThreadError}`);
}

/** Reviewer reply → verdict array; tolerates a code fence or a sentence around the JSON. */
function ParseVerdicts(ArgPath) {
  if(!fs.existsSync(ArgPath)) fail(`missing ${path.basename(ArgPath)}; save that reviewer's reply first`);
  const text = fs.readFileSync(ArgPath, 'utf8');
  let parsed;
  try { parsed = JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1)); }
  catch { fail(`${path.basename(ArgPath)} holds no JSON array`); }
  if(!Array.isArray(parsed) || parsed.some(ArgItem => !ArgItem || typeof ArgItem !== 'object')) fail(`${path.basename(ArgPath)} is not an array of verdicts`);
  return parsed;
}

function TitleProblem(ArgRow, ArgTitle) {
  const content = SlackFormatUtils.ParseLegacyReminderContent(ArgRow.text);
  // a retitle replaces the whole Key task(s) block, or the whole text when there is none.
  if(ArgRow.tasks > 1) return `holds ${ArgRow.tasks} tasks; a retitle would drop all but one`;
  if(content.WriterMarkerIndex === -1 && content.Lines.length > 1) return 'has no task section; a retitle would erase the quoted message';
  const check = TitleContract.ValidateReminderTitle(ArgTitle);
  if(!check.ok) return `title refused by the title contract (${check.reasons.join(', ')})`;
  const invented = TaskGrounding.UngroundedTerms(ArgTitle, `${ArgRow.text}\n${ArgRow.thread ?? ''}\n${ArgRow.github.join('\n')}`);
  return invented.length ? `title names something the source never mentions: ${invented.join(', ')}` : null;
}

/** Text under the task bullet (the context note); the server's retitle replaces it together with the title. */
function DroppedNote(ArgText) {
  return (SlackFormatUtils.ParseLegacyReminderContent(ArgText).TaskBlock ?? '').split('\n').slice(1).map(ArgLine => ArgLine.trim()).filter(Boolean).join(' ');
}

function CloseProblem(ArgRow, ArgItem, ArgItems) {
  if(ArgItem.verdict === 'cancel' && ArgItem.duplicateOf) {
    const target = ArgItems.get(ArgItem.duplicateOf);
    if(ArgItem.duplicateOf === ArgRow.key || !target) return `duplicateOf ${ArgItem.duplicateOf} is not another reminder in this run`;
    // two reviewers can each call the other's reminder the duplicate; closing both loses the task.
    return ['complete', 'cancel'].includes(target.verdict) ? `its duplicate ${ArgItem.duplicateOf} is proposed for closing too` : null;
  }
  const quote = flatten(ArgItem.evidence);
  if(quote.length < MinQuote) return 'no quoted evidence for closing it';
  if(![ArgRow.thread, ...ArgRow.github].some(ArgSource => flatten(ArgSource).includes(quote))) return 'the quoted evidence is not in the source thread or GitHub states';
  if(flatten(ArgRow.text).includes(quote)) return 'the quoted evidence is the request itself, not proof that it is done';
  return null;
}

/** Checked rows, always recomputed from the reviewers' files so nothing stale or edited is submitted. */
function evaluate(ArgRunDir) {
  const run = ReadJson(path.join(ArgRunDir, 'run.json'));
  const items = new Map();
  const notes = [];
  const repeated = new Set();
  for(let reviewer = 1; reviewer <= run.reviewers; reviewer++) {
    const assigned = new Set(run.rows.filter((_ArgRow, ArgIndex) => ArgIndex % run.reviewers === reviewer - 1).map(ArgRow => ArgRow.key));
    for(const item of ParseVerdicts(path.join(ArgRunDir, `verdicts-${reviewer}.json`))) {
      if(!assigned.has(item.key)) { notes.push(`reviewer ${reviewer} answered ${item.key}, which is not in its packet; ignored`); continue; }
      if(items.has(item.key)) repeated.add(item.key);
      items.set(item.key, item);
    }
  }
  const rows = run.rows.map(ArgRow => {
    const item = items.get(ArgRow.key);
    const result = { key: ArgRow.key, ReminderID: ArgRow.ReminderID, title: ArgRow.title, text: ArgRow.text, evidence: item?.evidence ?? '', duplicateOf: item?.duplicateOf ?? null };
    if(!item) return { ...result, action: 'human', problem: 'the reviewer gave no verdict' };
    if(repeated.has(ArgRow.key)) return { ...result, action: 'human', problem: 'the reviewer gave more than one verdict' };
    if(!verdicts.includes(item.verdict)) return { ...result, action: 'human', problem: `unknown verdict '${item.verdict}'` };
    if(item.verdict === 'keep') return { ...result, action: 'keep' };
    if(item.verdict === 'unsure') return { ...result, action: 'human', problem: `reviewer unsure: ${item.evidence || 'no reason given'}` };
    if(item.verdict === 'retitle') {
      const NewTitle = TitleContract.NormalizeReminderTitle(String(item.title ?? '')).text;
      if(NewTitle === ArgRow.title) return { ...result, action: 'keep' };
      const problem = TitleProblem(ArgRow, NewTitle);
      return problem ? { ...result, action: 'human', problem: `retitle to "${NewTitle}": ${problem}` } : { ...result, action: 'retitle', NewTitle };
    }
    const problem = CloseProblem(ArgRow, item, items);
    return problem ? { ...result, action: 'human', problem: `${item.verdict}: ${problem}` } : { ...result, action: item.verdict };
  });
  return { run, rows, notes };
}

function plan(ArgRunDir) {
  const { rows, notes } = evaluate(ArgRunDir);
  const counts = ['retitle', 'complete', 'cancel', 'human', 'keep'].map(ArgAction => `${ArgAction}=${rows.filter(ArgRow => ArgRow.action === ArgAction).length}`);
  console.log(`reminders=${rows.length} ${counts.join(' ')}`);
  for(const note of notes) console.log(`note: ${note}`);
  for(const action of ['retitle', 'complete', 'cancel', 'human'])
    for(const row of rows.filter(ArgRow => ArgRow.action === action)) {
      console.log(`\n${action.padEnd(8)} ${row.key}  ${row.title}`);
      if(row.NewTitle) console.log(`      new  ${row.NewTitle}`);
      if(row.NewTitle && DroppedNote(row.text)) console.log(`      loses note  ${DroppedNote(row.text)}`);
      if(row.problem) console.log(`      why  ${row.problem}`);
      else if(row.duplicateOf) console.log(`      dup  ${row.duplicateOf}  ${rows.find(ArgOther => ArgOther.key === row.duplicateOf)?.title}`);
      else if(row.evidence) console.log(`      why  ${String(row.evidence).replace(/\s+/g, ' ').slice(0, 300)}`);
    }
}

function RunBulkEdit(ArgArgs) {
  const result = spawnSync(process.execPath, ['--', BulkEditPath, ...ArgArgs], { encoding: 'utf8' });
  process.stdout.write(result.stdout ?? '');
  process.stderr.write(result.stderr ?? '');
  if(result.status !== 0) fail(`bulk-edit-reminders exited ${result.status}`);
}

function submit(ArgRunDir, ArgKeys, ArgApply, ArgFlags) {
  for(let index = 0; index < ArgFlags.length; index++) {
    if(!Object.hasOwn(ForwardedFlags, ArgFlags[index])) fail(`${ArgFlags[index]} cannot be passed through; only ${Object.keys(ForwardedFlags).join(', ')}`);
    if(ForwardedFlags[ArgFlags[index]]) index++;
  }
  if(ArgKeys.length === 0) fail('--only must name the approved keys, e.g. --only R01,R07');
  const { run, rows } = evaluate(ArgRunDir);
  const chosen = [...new Set(ArgKeys)].map(ArgKey => {
    const row = rows.find(ArgRow => ArgRow.key === ArgKey);
    if(!row || !['retitle', 'complete', 'cancel'].includes(row.action)) fail(`${ArgKey} has no checked action to submit${row?.problem ? ` (${row.problem})` : ''}`);
    return row;
  });
  // what each decision relied on: the reminder itself and, for a duplicate, the one that stays.
  // due dates are left out: Sleuth moves them itself every time it re-posts a reminder.
  const relied = new Set(chosen.flatMap(ArgRow => ArgRow.action === 'cancel' && ArgRow.duplicateOf ? [ArgRow.key, ArgRow.duplicateOf] : [ArgRow.key]));
  const ExpectPath = path.join(ArgRunDir, 'expect.json');
  WritePrivate(ExpectPath, run.rows.filter(ArgRow => relied.has(ArgRow.key))
    .map(({ ReminderID, text, AssigneeIDs }) => ({ ReminderID, ReminderMessageText: text, AssigneeIDs })));
  const args = [
    '--workspace', run.workspace, '--expect', ExpectPath, '--reason', 'refine-reminders review', ...ArgFlags,
    ...chosen.flatMap(ArgRow => ArgRow.action === 'retitle' ? ['--retitle', `${ArgRow.ReminderID}=${ArgRow.NewTitle}`] : [`--${ArgRow.action}`, ArgRow.ReminderID]),
  ];
  RunBulkEdit([...args, '--dry-run']);
  if(!ArgApply) return console.log('dry run only. Repeat with --apply once the operator has approved these rows.');
  RunBulkEdit(args);
}

async function MainAsync(ArgV) {
  const split = ArgV.indexOf('--');
  const own = split === -1 ? ArgV : ArgV.slice(0, split);
  const flags = split === -1 ? [] : ArgV.slice(split + 1);
  const [command, target, ...rest] = own;
  if(!command || command === '-h' || command === '--help') return console.log(usage);
  const options = { reviewers: 4, only: [], apply: false };
  for(let index = 0; index < rest.length; index++) {
    if(rest[index] === '--reviewers' && command === 'prepare') options.reviewers = Number(rest[++index]);
    else if(rest[index] === '--only' && command === 'submit') options.only = String(rest[++index] ?? '').split(',').map(ArgKey => ArgKey.trim()).filter(Boolean);
    else if(rest[index] === '--apply' && command === 'submit') options.apply = true;
    else fail(`unknown argument: ${rest[index]}\n${usage}`);
  }
  if(!target) fail(usage);
  if(command === 'prepare') return PrepareAsync(path.resolve(target), options.reviewers, flags);
  if(command === 'plan') return plan(path.resolve(target));
  if(command === 'submit') return submit(path.resolve(target), options.only, options.apply, flags);
  fail(`unknown command: ${command}\n${usage}`);
}

MainAsync(process.argv.slice(2)).catch(error => {
  process.stderr.write(`ERROR: ${error.message}\n`);
  process.exitCode = 1;
});


'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

// runs the real script, read-slack.sh and bulk-edit-reminders.mjs; only `ssh` and HTTP are faked.
describe('refine-reminders', () => {
  const script = path.join(__dirname, '../skills/refine-reminders/refine-reminders.mjs');
  let directory;
  let BackupPath;
  let RunDir;
  let posts;
  let live;

  const thread = [
    '--- Dec 1, 2026, 9:00 AM UTC · Ann · ts=1.000001', 'Can someone deploy the billing export fix?', '',
    '--- Dec 2, 2026, 9:00 AM UTC · Bob · ts=1.000002', 'Billing export fix is live in production', '',
    '--- Dec 3, 2026, 9:00 AM UTC · Bob · ts=1.000003', 'done', '',
  ].join('\n');
  const text = (...ArgTasks) => `<@U1> - please follow up on <https://test-ws.slack.com/archives/C1/p1700000000000001|this>:\n>Can someone deploy the billing export fix?\n\nKey task(s):\n${ArgTasks.map(ArgTask => `• ${ArgTask}`).join('\n')}`;
  const record = (ArgId, ...ArgTasks) => ({ ReminderID: `${ArgId.repeat(8)}-1111`, State: 'scheduled', AssigneeIDs: ['U1'], OriginalMessageID: '1.000001', ReminderMessageText: text(...ArgTasks) });

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'refine-reminders-'));
    BackupPath = path.join(directory, 'test-ws_reminders_20261226T000000000Z.json');
    RunDir = BackupPath.replace(/\.json$/, '.refine');
    posts = path.join(directory, 'posts.jsonl');
    live = path.join(directory, 'live.json');
    fs.writeFileSync(path.join(directory, 'thread.txt'), thread);
    fs.writeFileSync(path.join(directory, 'ssh'), `#!/bin/sh\necho x >> "${directory}/ssh.log"\n[ -f "${directory}/thread.txt" ] || { echo "not_in_channel" >&2; exit 1; }\ncat "${directory}/thread.txt"\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(directory, 'fetch.mjs'), `import fs from 'node:fs';
      globalThis.fetch = async (_url, options) => {
        const body = options.body ? JSON.parse(options.body) : null;
        if(body) fs.appendFileSync(${JSON.stringify(posts)}, JSON.stringify(body) + '\\n');
        else fs.appendFileSync(${JSON.stringify(path.join(directory, 'gets.log'))}, 'x');
        const data = body ? { results: body.reviewedActions.map(ArgItem => ({ ...ArgItem, status: 'updated' })), counts: {} } : JSON.parse(fs.readFileSync(fs.existsSync(${JSON.stringify(live + '.later')}) && fs.readFileSync(${JSON.stringify(path.join(directory, 'gets.log'))}, 'utf8').length > 1 ? ${JSON.stringify(live + '.later')} : ${JSON.stringify(live)}, 'utf8'));
        return { ok: true, status: 200, json: async () => ({ success: true, data }) };
      };`);
  });

  afterEach(() => fs.rmSync(directory, { recursive: true, force: true }));

  function run(...ArgArgs) {
    return spawnSync(process.execPath, [script, ...ArgArgs], { encoding: 'utf8', timeout: 20000, env: {
      ...process.env, PATH: `${directory}${path.delimiter}${process.env.PATH}`, NODE_OPTIONS: `--import ${path.join(directory, 'fetch.mjs')}`,
      SLEUTH_WEB_API_BASE_URL: 'http://127.0.0.1:1', SLEUTH_WEB_API_TOKEN: 'operator-test',
      SLEUTH_SSH_HOST: '', SLEUTH_SSH_ENV_FILE: '', SLEUTH_WORKSPACE: '',
    } });
  }

  /** One packet per call unless told otherwise, with the reviewers' replies already saved. */
  function review(ArgRecords, ArgVerdicts, ArgReviewers = 1) {
    fs.writeFileSync(BackupPath, JSON.stringify(ArgRecords));
    fs.writeFileSync(live, JSON.stringify(ArgRecords));
    const prepared = run('prepare', BackupPath, '--reviewers', String(ArgReviewers), '--', '--host', 'fake');
    if(prepared.status !== 0) throw new Error(prepared.stderr);
    (ArgReviewers === 1 ? [ArgVerdicts] : ArgVerdicts).forEach((ArgList, ArgIndex) =>
      fs.writeFileSync(path.join(RunDir, `verdicts-${ArgIndex + 1}.json`), typeof ArgList === 'string' ? ArgList : JSON.stringify(ArgList)));
    return prepared;
  }

  const Submit = (...ArgArgs) => run('submit', RunDir, ...ArgArgs, '--', '--backup-dir', directory);
  const quote = 'Billing export fix is live in production';

  test('prepare splits every reminder across private packets with its thread, reading each thread once', () => {
    const prepared = review(['a', 'b', 'c', 'd', 'e'].map(ArgId => record(ArgId, 'Deploy it')), [[], [], [], []], 4);
    expect(prepared.stdout).toContain('5 reminders, 4 packets, 5 with their source thread');
    const packets = [1, 2, 3, 4].map(ArgNumber => JSON.parse(fs.readFileSync(path.join(RunDir, `packet-${ArgNumber}.json`), 'utf8')));
    expect(packets.map(ArgPacket => ArgPacket.review.map(ArgRow => ArgRow.key))).toEqual([['R01', 'R05'], ['R02'], ['R03'], ['R04']]);
    expect(packets[1].review[0].thread).toContain(quote);
    expect(packets[1].AllReminders).toHaveLength(5);
    expect(packets[1].AllReminders[0].owners).toEqual(['U1']);
    expect(JSON.stringify(packets)).not.toContain('ReminderID');
    expect(fs.readFileSync(path.join(directory, 'ssh.log'), 'utf8').trim().split('\n')).toHaveLength(1);
    expect(fs.statSync(RunDir).mode & 0o777).toBe(0o700);
    expect(fs.statSync(path.join(RunDir, 'packet-1.json')).mode & 0o777).toBe(0o600);
    expect(run('prepare', BackupPath).stderr).toContain('already exists');
  });

  test('different threads are read at the same time without getting in each other\'s way', () => {
    // slow enough that all four reads overlap; each answers with the thread it was asked for.
    fs.writeFileSync(path.join(directory, 'ssh'), '#!/bin/sh\nsleep 0.3\nfor last; do :; done\necho "asked: $last"\n', { mode: 0o755 });
    const records = ['a', 'b', 'c', 'd'].map((ArgId, ArgIndex) => {
      const base = record(ArgId, 'Deploy it');
      return { ...base, ReminderMessageText: base.ReminderMessageText.replace('p1700000000000001', `p170000000000000${ArgIndex + 2}`) };
    });
    expect(review(records, []).stdout).toContain('4 reminders, 1 packets, 4 with their source thread');
    const { review: rows } = JSON.parse(fs.readFileSync(path.join(RunDir, 'packet-1.json'), 'utf8'));
    rows.forEach((ArgRow, ArgIndex) => expect(ArgRow.thread).toContain(`'1700000000.00000${ArgIndex + 2}'`));
  });

  test('closing needs a real quote that is not the request itself', () => {
    review(['a', 'b', 'c', 'd'].map(ArgId => record(ArgId, 'Deploy the billing export fix')), [
      { key: 'R01', verdict: 'complete', evidence: quote },
      { key: 'R02', verdict: 'complete', evidence: 'Shipped it yesterday, all good' },
      { key: 'R03', verdict: 'complete', evidence: 'Can someone deploy the billing export fix?' },
      { key: 'R04', verdict: 'complete', evidence: 'done' },
    ]);
    const { stdout } = run('plan', RunDir);
    expect(stdout).toContain('reminders=4 retitle=0 complete=1 cancel=0 human=3 keep=0');
    expect(stdout).toMatch(/^complete R01/m);
    expect(stdout).toContain('not in a message after the request');
    expect(stdout).toContain('no quoted evidence');
  });

  test('a reminder made from a reply is reviewed with its whole thread', () => {
    fs.writeFileSync(path.join(directory, 'ssh'), '#!/bin/sh\nfor last; do :; done\necho "asked: $last"\n', { mode: 0o755 });
    review([{ ...record('a', 'Do it'), OriginalThreadTs: '1690000000.000009' }], []);
    expect(JSON.parse(fs.readFileSync(path.join(RunDir, 'packet-1.json'), 'utf8')).review[0].thread).toContain("'1690000000.000009'");
  });

  test('a short later reply counts with its header; the request, its header or a bare header do not', () => {
    const [request, , , , , , done] = thread.split('\n');
    fs.writeFileSync(path.join(directory, 'thread.txt'), `${thread}\n--- Dec 4, 2026, 9:00 AM UTC · Sleuth · ts=1.000004\nTasks: Deploy the billing export fix\n`);
    review(['a', 'b', 'c', 'd', 'e'].map(ArgId => record(ArgId, 'Deploy the billing export fix')), [
      { key: 'R01', verdict: 'complete', evidence: `${done}\ndone` },
      { key: 'R02', verdict: 'complete', evidence: `${request}\nCan someone deploy the billing export fix?` },
      { key: 'R03', verdict: 'complete', evidence: done },
      { key: 'R04', verdict: 'complete', evidence: 'Deploy the billing export fix' },
      { key: 'R05', verdict: 'complete', evidence: 'Can someone deploy the billing export fix?' },
    ]);
    const { stdout } = run('plan', RunDir);
    expect(stdout).toContain('complete=1 cancel=0 human=4');
    expect(stdout).toMatch(/^complete R01/m);
    expect(stdout).toContain('only a message header');
    expect(stdout).toContain('repeats the request');
  });

  test('the request is not proof even when the stored reminder does not quote it', () => {
    // long requests are stored without their text.
    const base = record('a', 'Ship it');
    review([{ ...base, ReminderMessageText: base.ReminderMessageText.replace(/>Can.*/, '') }], [{ key: 'R01', verdict: 'complete', evidence: 'Can someone deploy the billing export fix?' }]);
    expect(run('plan', RunDir).stdout).toContain('complete=0 cancel=0 human=1');
  });

  test('a reminder whose thread could not be read is never closed on a quote', () => {
    fs.rmSync(path.join(directory, 'thread.txt'));
    const prepared = review([record('a', 'Deploy it')], [{ key: 'R01', verdict: 'complete', evidence: quote }]);
    expect(prepared.stdout).toContain('no thread R01  not_in_channel');
    expect(run('plan', RunDir).stdout).toContain('complete=0 cancel=0 human=1');
  });

  test('a linked issue state found by retire-closed-issue-reminders counts as evidence', () => {
    fs.writeFileSync(`${BackupPath}.closed-issues.json`, JSON.stringify([{ ReminderID: 'aaaaaaaa-1111', links: [{ ref: 'o/r/7', state: 'closed', stateReason: 'completed', title: 'Export bug' }] }, { ReminderID: 'bbbbbbbb-1111', links: [{ ref: 'o/r/8', state: 'open', title: 'Import bug' }] }]));
    review([record('a', 'Deploy it'), record('b', 'Deploy it')], [
      { key: 'R01', verdict: 'complete', evidence: 'o/r/7: closed (completed) Export bug' }, { key: 'R02', verdict: 'complete', evidence: 'o/r/8: open Import bug' },
    ]);
    expect(run('plan', RunDir).stdout).toMatch(/complete=1 cancel=0 human=1[^]*^complete R01/m);
  });

  test('two reviewers naming each other as the duplicate cannot close both reminders', () => {
    review([record('a', 'Deploy it'), record('b', 'Deploy the fix')], [
      [{ key: 'R01', verdict: 'cancel', duplicateOf: 'R02' }], [{ key: 'R02', verdict: 'cancel', duplicateOf: 'R01' }],
    ], 2);
    expect(run('plan', RunDir).stdout).toContain('cancel=0 human=2');
    fs.writeFileSync(path.join(RunDir, 'verdicts-2.json'), JSON.stringify([{ key: 'R02', verdict: 'keep' }]));
    expect(run('plan', RunDir).stdout).toContain('cancel=1 human=0 keep=1');
  });

  test('a duplicate is not canceled when one of its owners is not on the reminder that stays', () => {
    review([{ ...record('a', 'Deploy it'), AssigneeIDs: ['U1', 'U2'] }, record('b', 'Deploy the fix')], [{ key: 'R01', verdict: 'cancel', duplicateOf: 'R02' }, { key: 'R02', verdict: 'keep' }]);
    expect(run('plan', RunDir).stdout).toContain('U2 would lose it; R02 is not assigned to them');
  });

  test('a retitle never drops tasks, breaks the title contract or invents a name', () => {
    review([record('a', 'Do it\n  _Waiting on finance._'), record('b', 'Deploy one', 'Deploy two'), record('c', 'Do it'), record('d', 'Do it'), record('e', 'Do it')], [
      { key: 'R01', verdict: 'retitle', title: 'Deploy the billing export fix' },
      { key: 'R02', verdict: 'retitle', title: 'Deploy the billing export fix' },
      { key: 'R03', verdict: 'retitle', title: 'Deploy the billing export fix to Acme' },
      { key: 'R04', verdict: 'retitle', title: 'Deploy' },
      { key: 'R05', verdict: 'retitle', title: 'Deploy the billing export fix and then deploy the billing export fix again and once more' },
    ]);
    const { stdout } = run('plan', RunDir);
    expect(stdout).toContain('retitle=1 complete=0 cancel=0 human=4');
    expect(stdout).toContain('or 14 words');
    expect(stdout).toContain('loses note  _Waiting on finance._');
    expect(stdout).toContain('holds 2 tasks');
    expect(stdout).toContain('never mentions: Acme');
    expect(stdout).toContain('refused by the title contract');
  });

  test('missing, repeated, unknown and out-of-packet verdicts all go to the operator', () => {
    review(['a', 'b', 'c'].map(ArgId => record(ArgId, 'Deploy it')), `Here you go:\n\`\`\`json\n${JSON.stringify([
      { key: 'R01', verdict: 'keep' }, { key: 'R01', verdict: 'complete', evidence: quote },
      { key: 'R02', verdict: 'delete' }, { key: 'R99', verdict: 'complete', evidence: quote },
    ])}\n\`\`\``);
    const { stdout } = run('plan', RunDir);
    expect(stdout).toContain('human=3 keep=0');
    expect(stdout).toContain('answered R99, which is not in its packet');
    fs.rmSync(path.join(RunDir, 'verdicts-1.json'));
    expect(run('plan', RunDir).status).toBe(1);
  });

  test('submit sends nothing without --apply, and only the approved checked rows with it', () => {
    review(['a', 'b', 'c'].map(ArgId => record(ArgId, 'Do it')), [
      { key: 'R01', verdict: 'complete', evidence: quote },
      { key: 'R02', verdict: 'retitle', title: 'Deploy the "billing" export fix' },
      { key: 'R03', verdict: 'unsure', evidence: 'old' },
    ]);
    expect(Submit().stderr).toContain('--only must name');
    expect(Submit('--only', 'R03', '--apply').stderr).toContain('R03 has no checked action');
    const dry = Submit('--only', 'R01,R02');
    expect(dry.status).toBe(0);
    expect(dry.stdout).toContain('dry run: 2 action(s); nothing was sent');
    expect(fs.existsSync(posts)).toBe(false);

    expect(Submit('--only', 'R02', '--apply').status).toBe(0);
    const sent = fs.readFileSync(posts, 'utf8').trim().split('\n').map(ArgLine => JSON.parse(ArgLine));
    expect(sent).toEqual([{ expected: [expect.objectContaining({ ReminderID: 'bbbbbbbb-1111', AssigneeIDs: ['U1'] })], reviewedActions: [{ reminderId: 'bbbbbbbb-1111', action: 'retitle', title: 'Deploy the "billing" export fix', reason: 'refine-reminders review' }] }]);
  });

  test('a reminder edited after the review stops the whole submit', () => {
    const records = [record('a', 'Do it')];
    review(records, [{ key: 'R01', verdict: 'complete', evidence: quote }]);
    fs.writeFileSync(live, JSON.stringify([record('a', 'Deploy the second fix too')]));
    const result = Submit('--only', 'R01', '--apply');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('changed or gone since the review: aaaaaaaa');
    expect(fs.existsSync(posts)).toBe(false);
  });

  test('new GitHub links after the review stop the send, and no check file is left behind', () => {
    review([record('a', 'Do it')], [{ key: 'R01', verdict: 'complete', evidence: quote }]);
    fs.writeFileSync(live, JSON.stringify([{ ...record('a', 'Do it'), GitHubUrls: ['https://github.com/o/r/issues/9'] }]));
    expect(Submit('--only', 'R01', '--apply').stderr).toContain('changed or gone since the review');
    expect(fs.readdirSync(RunDir).filter(ArgName => ArgName.startsWith('expect'))).toEqual([]);
  });

  test('an edit or a new owner between the dry run and the send stops the send', () => {
    review([record('a', 'Do it')], [{ key: 'R01', verdict: 'complete', evidence: quote }]);
    fs.writeFileSync(`${live}.later`, JSON.stringify([{ ...record('a', 'Do it'), AssigneeIDs: ['U2'] }]));
    const result = Submit('--only', 'R01', '--apply');
    expect(result.stdout).toContain('nothing was sent');
    expect(result.stderr).toContain('changed or gone since the review');
    expect(fs.existsSync(posts)).toBe(false);
  });

  test('a duplicate is not canceled once the reminder kept in its place is gone', () => {
    const records = [record('a', 'Deploy it'), record('b', 'Deploy the fix')];
    review(records, [{ key: 'R01', verdict: 'cancel', duplicateOf: 'R02' }, { key: 'R02', verdict: 'keep' }]);
    expect(Submit('--only', 'R01').status).toBe(0);
    fs.writeFileSync(live, JSON.stringify([records[0]]));
    expect(Submit('--only', 'R01', '--apply').stderr).toContain('gone since the review: bbbbbbbb');
    expect(fs.existsSync(posts)).toBe(false);
  });

  test('an action passed through after -- is refused', () => {
    review([record('a', 'Do it'), record('b', 'Do it')], [{ key: 'R01', verdict: 'complete', evidence: quote }, { key: 'R02', verdict: 'keep' }]);
    const result = run('submit', RunDir, '--only', 'R01', '--apply', '--', '--backup-dir', directory, '--cancel', 'bbbbbbbb-1111');
    expect(result.stderr).toContain('--cancel cannot be passed through');
    expect(fs.existsSync(posts)).toBe(false);
  });
});

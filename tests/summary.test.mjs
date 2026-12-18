// Run with node --test tests/summary.test.mjs. Exercise the selector without storing 24,000-character prompts in the suite.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadConnector } from './load.mjs';

const {
  default: Recall,
  selectEvidence, evidenceLine, exchangePairs, situationsOf, SUMMARY_CHARS,
  createdPullUrl, pullStep, pullVerb, pullConfirmedInOutput, pullActionOf, observed,
  stepsOf, failureLine, errorExcerpt, signatureOf, reportDigest, renderPassageMarkdown, joinSessions, BRIEF_FAN_OUT,
} = await loadConnector(fileURLToPath(new URL('../connector.ts', import.meta.url)), [
  'selectEvidence', 'evidenceLine', 'exchangePairs', 'situationsOf', 'SUMMARY_CHARS',
  'createdPullUrl', 'pullStep', 'pullVerb', 'pullConfirmedInOutput', 'pullActionOf', 'observed',
  'stepsOf', 'failureLine', 'errorExcerpt', 'signatureOf', 'reportDigest', 'renderPassageMarkdown', 'joinSessions', 'BRIEF_FAN_OUT',
]);

const turn = (n, role, text) => {
  const at = String(n).padStart(4, '0');
  return { id: `t${at}`, role, at, text };
};

test('short sessions preserve Markdown and do not ask for ranking', () => {
  const question = turn(1, 'person', 'Why?');
  const reply = turn(2, 'agent', '## Finding\n\nTwo writers.');
  assert.deepEqual(selectEvidence([reply, question], assert.fail), [question, reply]);
});

test('a middle discovery, a proposal and a short assent survive a long investigation', () => {
  const items = [turn(1, 'person', 'Find out why the job stalls.')];
  for (let i = 2; i <= 100; ++i) items.push(turn(i, 'agent', 'working '.repeat(450)));
  items[39].text = 'Two writers hold the same lock.';
  items[50].text = 'Use a single writer?';
  items[51] = { ...turn(52, 'person', 'yep'), act: 'other', before: items[50] };
  items[99].text = '## Conclusion\n' + '🟢'.repeat(7000);
  items.push(turn(101, 'recap', 'Fixed the stall.'));
  const chosen = selectEvidence(items, candidates => {
    assert.ok(candidates.some(c => c.id === 't0040'));
    return new Set(['t0040']);
  });
  const ids = chosen.map(item => item.id);
  assert.deepEqual(ids, [...ids].sort());
  for (const i of [1, 40, 51, 52, 100, 101]) assert.equal(chosen.find(c => c.id === items[i - 1].id)?.text, items[i - 1].text);
  assert.ok(chosen.map(evidenceLine).join('\n').length <= SUMMARY_CHARS);
});

test('a correction keeps the old claim and fits the budget including labels and Unicode', () => {
  const items = Array.from({ length: 80 }, (_, i) => turn(i, i ? 'agent' : 'person', '😀'.repeat(2000)));
  items[7] = { ...turn(7, 'person', 'That was the cache, the root cause is elsewhere.'), act: 'correction', before: items[6] };
  const chosen = selectEvidence(items, () => new Set());
  assert.ok(chosen.some(c => c.id === 't0006'));
  assert.ok(chosen.some(c => c.id === 't0007'));
  const body = chosen.map(evidenceLine).join('\n');
  assert.ok(body.length <= SUMMARY_CHARS);
  assert.ok(body.isWellFormed());
});

test('an experience needs both sides in evidence and the exact reply the person answered', () => {
  const proposal = turn(1, 'agent', 'We can give all callers the text in the file.');
  const otherBranch = turn(2, 'agent', 'Use absolute paths.');
  const person = { ...turn(3, 'person', 'The parser still needs the original bytes.'), act: 'correction', before: proposal };
  const question = 'Can the same stream serve every reader?';
  const line = `situation — ${question} [t0001] [t0003]`;
  assert.deepEqual(situationsOf([line], exchangePairs([person])), []);
  const evidence = exchangePairs([proposal, otherBranch, person]);
  assert.deepEqual(situationsOf([
    'situation — Unknown person? [t0001] [t0099]',
    'situation — Different branch? [t0002] [t0003]',
    'situation — Third reference? [t0001] [t0003] [t0002]',
    'situation — A prescription. [t0001] [t0003]',
    'situation — Reversed? [t0003] [t0001]',
    line, line,
  ], evidence), [{ question, proposal: 't0001', turn: 't0003' }]);
});

test('ordinary summaries remain valid and one exchange never crowds out both places', () => {
  const pairs = new Map([['t0002', 't0001'], ['t0004', 't0003'], ['t0006', 't0005']]);
  assert.deepEqual(situationsOf(['understanding — Retry later [t0001]'], pairs), []);
  const situations = situationsOf([
    'situation — How often should this run? [t0001] [t0002]',
    'situation — Can we change this? [t0001] [t0002]',
    'situation — How often should this run? [t0003] [t0004]',
    'situation — Which failures can wait? [t0003] [t0004]',
    'situation — What about the next one? [t0005] [t0006]',
  ], pairs);
  assert.deepEqual(situations.map(item => item.turn), ['t0002', 't0004']);
});

test('failed pull request operations never count as observed changes', () => {
  for (const verb of ['comment', 'review', 'merge', 'close', 'create']) {
    const call = { pulls: [42], outcome: 'answer' };
    assert.equal(observed({ ...call, prAction: pullVerb({ verb }, false) }), '');
    assert.match(observed({ ...call, prAction: pullVerb({ verb }, true) }), /^PR 42 /);
    assert.equal(observed({ ...call, outcome: 'error', prAction: pullVerb({ verb }, true) }), '');
  }
});

test('compound pull request commands pair each PR with its own verified action', () => {
  assert.equal(
    observed({ outcome: 'answer', pulls: [42, 43], prAction: 'merged', prActions: [{ pull: 42, action: 'merged' }, { pull: 43, action: 'commented' }] }),
    'PR 42 merged · PR 43 commented'
  );
  assert.equal(
    observed({ outcome: 'answer', pulls: [42, 43], prAction: 'merged', prActions: [{ pull: 42, action: 'merged' }, { pull: 43, action: 'comment_failed' }] }),
    'PR 42 merged'
  );
  assert.equal(observed({ outcome: 'answer', pulls: [42, 43], prAction: 'merged' }), '');
});

test('conditional || fallback steps require output confirmation and never assume the failed branch succeeded', () => {
  const fallback = stepsOf('gh pr merge 42 --squash || gh pr comment 42 --body blocked', '/src');
  assert.equal(fallback.length, 2);
  assert.equal(fallback[0].mustSucceed, false);
  assert.equal(fallback[1].mustSucceed, false);

  const chain = stepsOf('cd /src && gh pr merge 42 --squash && gh pr comment 43 --body done', '/src');
  assert.equal(chain.length, 2);
  assert.equal(chain[0].mustSucceed, true);
  assert.equal(chain[1].mustSucceed, true);

  const masked = stepsOf('gh pr merge 42 --squash; echo done', '/src');
  assert.equal(masked[0].mustSucceed, false);

  const afterSubshell = stepsOf("cat <<'EOF' | (\ngh pr merge 177\nEOF\ncat\n)\ngh pr comment 8 --body ok", '/src');
  assert.equal(afterSubshell.at(-1).mustSucceed, true);

  const afterParamParen = stepsOf("url='a%28b'; url=${url//%28/(}\ncat <<'BODY'\ngh pr merge 177\nBODY\ngh pr comment 8 --body ok", '/src');
  assert.equal(afterParamParen.at(-1).mustSucceed, true);

  const commentUrl = 'https://github.com/acme/api/pull/42#issuecomment-100';
  assert.equal(pullConfirmedInOutput({ verb: 'merge', auto: false, autoOff: false }, 42, commentUrl), false);
  assert.equal(pullConfirmedInOutput({ verb: 'comment', auto: false, autoOff: false }, 42, commentUrl), true);
  assert.equal(pullConfirmedInOutput({ verb: 'create', auto: false, autoOff: false }, 42, commentUrl), false);

  const createFallback = stepsOf('gh pr create --fill || gh pr view --json url --jq .url', '/src');
  assert.equal(createFallback[0].mustSucceed, false);
  const createPiped = stepsOf('gh pr create --title x 2>&1 | tail -1', '/src');
  assert.equal(createPiped[0].mustSucceed, false);
  assert.equal(pullConfirmedInOutput({ verb: 'create', auto: false, autoOff: false }, 42, 'https://github.com/acme/api/pull/42'), false);
  assert.equal(observed({ outcome: 'answer', pulls: [42], prAction: 'opened', prActions: [] }), '');
  assert.equal(observed({ outcome: 'answer', pulls: [42], prAction: 'queued', prActions: [{ pull: 42, action: 'queued' }] }), '');
  assert.equal(pullConfirmedInOutput({ verb: 'merge', auto: false, autoOff: false }, 42, '! Pull request acme/api#42 is already queued to merge'), false);
  assert.equal(pullConfirmedInOutput({ verb: 'merge', auto: false, autoOff: false }, 42, '! The merge strategy for main is set by the merge queue'), false);
  assert.equal(pullConfirmedInOutput({ verb: 'merge', auto: false, autoOff: false }, 42, '✓ Pull request acme/api#42 will be merged via the merge queue'), false);
  assert.equal(pullConfirmedInOutput({ verb: 'merge', auto: false, autoOff: false }, 42, '✓ Pull request OWNER/REPO#1 will be added to the merge queue for main when ready'), false);
  assert.equal(pullConfirmedInOutput({ verb: 'merge', auto: false, autoOff: false }, 42, '✓ Merged pull request acme/api#42 (Fix auto-merge)'), true);
  assert.equal(pullConfirmedInOutput({ verb: 'merge', auto: false, autoOff: false }, 42, '✓ Merged pull request acme/api#42 (Fix error handling)'), true);

  const strategyless = pullStep(stepsOf('gh pr merge 1', '/src')[0]);
  assert.equal(strategyless.strategy, false);
  assert.equal(pullActionOf(strategyless, 1, '✓ Pull request OWNER/REPO#1 will be added to the merge queue for main when ready', false, true, true), 'queued');
  assert.equal(pullActionOf(strategyless, 1, '', false, true, true), null);
  assert.equal(pullActionOf(strategyless, 1, '✓ Merged pull request OWNER/REPO#1 (Fix error handling)', false, true, true), 'merged');
  assert.equal(pullStep(stepsOf('gh pr merge 1 -Rother/thing', '/src')[0]).strategy, false);
  assert.equal(pullStep(stepsOf('gh pr merge 1 -sd', '/src')[0]).strategy, true);

  const withStrategy = pullStep(stepsOf('gh pr merge 42 --merge', '/src')[0]);
  assert.equal(withStrategy.strategy, true);
  assert.equal(pullActionOf(withStrategy, 42, '✓ Merged pull request acme/api#42 (Fix error handling)', false, true, true), 'merged');
  assert.equal(pullActionOf(withStrategy, 42, '! The merge strategy for main is set by the merge queue', false, true, true), 'queued');
  assert.equal(pullActionOf(withStrategy, 42, '', false, true, true), 'merged');

  const readyUndo = pullStep(stepsOf('gh pr ready 42 --undo', '/src')[0]);
  assert.equal(readyUndo.undo, true);
  assert.equal(pullActionOf(readyUndo, 42, '✓ Pull request acme/api#42 is converted to "draft"', false, true, true), 'draft');

  const disableAuto = pullStep(stepsOf('gh pr merge 42 --disable-auto', '/src')[0]);
  assert.equal(pullActionOf(disableAuto, 42, '! Pull request acme/api#42 is already queued to merge', false, true, true), 'queued');
  assert.equal(pullActionOf(disableAuto, 42, '✓ Auto-merge disabled for pull request acme/api#42', false, true, true), 'auto_merge_off');

  const autoMerge = pullStep(stepsOf('gh pr merge 42 --auto --squash', '/src')[0]);
  assert.equal(pullActionOf(autoMerge, 42, '✓ Squashed and merged pull request acme/api#42 (Retry)', false, true, true), 'merged');
  assert.equal(pullActionOf(autoMerge, 42, '✓ Pull request acme/api#42 will be automatically merged via squash when all requirements are met', false, true, true), 'auto_merge_on');
  assert.equal(pullActionOf(autoMerge, 42, '', false, true, true), null);

  assert.deepEqual(
    createdPullUrl('https://github.com/acme/api/pull/42#issuecomment-100\nhttps://github.com/acme/api/pull/43'),
    { repo: 'acme/api', pull: 43 }
  );
  assert.equal(createdPullUrl('https://github.com/acme/api/pull/42\nhttps://github.com/acme/api/pull/43'), null);

  // Compound commands scope confirmed outcomes, queue notices, and failures to each individual step/PR.
  const commentStep = pullStep(stepsOf('gh pr comment 42 --body done', '/src')[0]);
  const commentThenFail = 'https://github.com/acme/api/pull/42#issuecomment-100\n! Pull request acme/api#42 is not mergeable: the merge commit cannot be cleanly created.';
  assert.equal(pullActionOf(commentStep, 42, commentThenFail, true, true, false), 'commented');
  assert.equal(pullActionOf(withStrategy, 42, commentThenFail, true, true, false), 'merge_failed');

  const mergeFailOnly = '! Pull request acme/api#42 is not mergeable: the merge commit cannot be cleanly created.';
  assert.equal(pullActionOf(withStrategy, 42, mergeFailOnly, true, true, false), 'merge_failed');
  assert.equal(pullActionOf(commentStep, 43, mergeFailOnly, true, true, false), null);
  assert.equal(pullActionOf(commentStep, 42, mergeFailOnly, true, true, false), null);

  const mergedAndQueued = '✓ Squashed and merged pull request acme/api#42 (Retry)\n! Pull request acme/api#43 is already queued to merge';
  assert.equal(pullActionOf(withStrategy, 42, mergedAndQueued, false, true, false), 'merged');
  assert.equal(pullActionOf(withStrategy, 43, mergedAndQueued, false, true, false), 'queued');

  // A failed prerequisite (including `cd`, removed by stepsOf) never blames the skipped merge.
  const checksThenMerge = stepsOf('gh pr checks 42 && gh pr merge 42 --squash', '/src');
  assert.equal(checksThenMerge.length, 2);
  assert.equal(checksThenMerge[1].soleCommand, false);
  assert.equal(pullActionOf(pullStep(checksThenMerge[1]), 42, 'sad tests\tfail\t1m26s\tsweet link\t\n', true, checksThenMerge[1].mustSucceed, checksThenMerge[1].soleCommand), null);

  const cdThenMerge = stepsOf('cd /Users/alex/src/acme-api/deleted && gh pr merge 42 --squash', '/src');
  assert.equal(cdThenMerge.length, 1);
  assert.equal(cdThenMerge[0].soleCommand, false);
  assert.equal(pullActionOf(pullStep(cdThenMerge[0]), 42, 'bash: cd: /Users/alex/src/acme-api/deleted: No such file or directory', true, cdThenMerge[0].mustSucceed, cdThenMerge[0].soleCommand), null);
  assert.equal(stepsOf('gh pr merge 42 --squash', '/src')[0].soleCommand, true);

  // Foreign PR actions excluded by per-action repository identity or project visibility are omitted from observed outcomes.
  assert.equal(observed({ outcome: 'answer', pulls: [42], prAction: 'merged', prActions: [{ pull: 42, action: 'merged', repo: 'other/lib' }] }, 'acme/api', new Set()), '');
  assert.equal(
    observed({ outcome: 'answer', pulls: [42], prAction: 'merged', prActions: [{ pull: 42, action: 'merged', repo: 'other/lib' }, { pull: 42, action: 'commented', repo: 'acme/api' }] }, 'acme/api', new Set([42])),
    'PR 42 commented'
  );
  assert.equal(observed({ outcome: 'answer', pulls: [42, 43], prAction: 'merged', prActions: [{ pull: 42, action: 'merged' }, { pull: 43, action: 'commented' }] }, null, new Set([43])), 'PR 43 commented');

  // A foreign merge confirmation cannot override a local rejection on the same PR number.
  const crossRepoSteps = stepsOf('gh pr merge 42 -R acme/api --squash; gh pr merge 42 -R other/lib --squash', '/src');
  const crossRepoOut = 'X Pull request acme/api#42 is not mergeable: the merge commit cannot be cleanly created.\n✓ Squashed and merged pull request other/lib#42 (Retry)';
  assert.equal(pullActionOf(pullStep(crossRepoSteps[0]), 42, crossRepoOut, false, crossRepoSteps[0].mustSucceed, crossRepoSteps[0].soleCommand), 'merge_failed');
  assert.equal(pullActionOf(pullStep(crossRepoSteps[1]), 42, crossRepoOut, false, crossRepoSteps[1].mustSucceed, crossRepoSteps[1].soleCommand), 'merged');
});

test('selectEvidence preserves an exact answered proposal within a shared turn under budget', () => {
  const items = Array.from({ length: 80 }, (_, i) => turn(i + 1, i ? 'agent' : 'person', 'x'.repeat(800)));
  items[10] = { ...turn(11, 'person', 'Go with that.'), act: 'ruling', answeredId: 't0002', answeredText: 'Option A.' };
  const chosen = selectEvidence(items, () => new Set());
  const reply = chosen.find(c => c.id === 't0011');
  assert.ok(reply);
  assert.match(evidenceLine(reply), /\[t0011\] person \(answering \[t0002\]: Option A\.\): Go with that\./);
  assert.ok(chosen.map(evidenceLine).join('\n').length <= SUMMARY_CHARS);
});

test('shell errorExcerpt keeps the exit code and trailing diagnostic line from long stdout', () => {
  const longStdout = 'Exit code 1\n' + 'normal markdown line mentioning error in prose\n' + 'padding '.repeat(200) + '\n(eval):1: ===== not found';
  assert.equal(failureLine('shell', longStdout), '(eval):1: ===== not found');
  const excerpt = errorExcerpt('shell', longStdout, 600);
  assert.match(excerpt, /^Exit code 1\n/);
  assert.match(excerpt, /\(eval\):1: ===== not found/);
  assert.ok(excerpt.length <= 600);
});

test('failureLine skips aggregate build and test counts so distinct compiler errors keep distinct signatures', () => {
  const errA = 'Exit code 1\nsrc/App.cs(12,5): error CS0246: The type or namespace name \'Foo\' could not be found\nBuild FAILED.\n    0 Warning(s)\n    1 Error(s)\nTime Elapsed 00:00:01.23';
  const errB = 'Exit code 1\nsrc/App.cs(18,5): error CS0029: Cannot implicitly convert type \'int\' to \'string\'\nBuild FAILED.\n    0 Warning(s)\n    1 Error(s)\nTime Elapsed 00:00:01.23';
  assert.match(failureLine('shell', errA), /error CS0246/);
  assert.match(failureLine('shell', errB), /error CS0029/);
  assert.notEqual(signatureOf('Bash', 'shell', errA, '$ dotnet build'), signatureOf('Bash', 'shell', errB, '$ dotnet build'));
});

test('pi shell errorExcerpt preserves trailing Command exited with code status alongside diagnostic line', () => {
  const piOut = 'x'.repeat(700) + '\nfatal: bad revision\nCommand exited with code 128';
  assert.equal(failureLine('shell', piOut), 'fatal: bad revision');
  const excerpt = errorExcerpt('shell', piOut, 600);
  assert.ok(excerpt.includes('fatal: bad revision'));
  assert.ok(excerpt.includes('Command exited with code 128'));
  assert.ok(excerpt.length <= 600);

  const hugeDiag = 'fatal: ' + 'y'.repeat(700) + '\nCommand exited with code 128';
  const hugeExcerpt = errorExcerpt('shell', hugeDiag, 600);
  assert.ok(hugeExcerpt.endsWith('\nCommand exited with code 128'));
  assert.ok(hugeExcerpt.length <= 600);
});

test('signatureOf falls back to aim when a shell failure line has no letters', () => {
  const numericA = signatureOf('Bash', 'shell', 'Exit code 1\n42', '$ git status');
  const numericB = signatureOf('Bash', 'shell', 'Exit code 1\n99', '$ rg foo');
  assert.notEqual(numericA, numericB);
});

test('non-Latin diagnostics keep their identity', () => {
  const sig = text => signatureOf('Bash', 'shell', 'Exit code 1\n' + text, '$ ./check');
  assert.notEqual(sig('权限不足'), sig('文件不存在'));
});

test('renderPassageMarkdown adds frontmatter, session backlink, and heading only when absent', () => {
  const sessionUri = 'recall://claude/Users/alex/src/acme-api/sessions/2026-10/2026-10-21-0d221deb.rqlobject';
  const compaction = renderPassageMarkdown(
    { kind: 'compaction', at: '2026-10-21T09:30:00.000Z', text: 'This session is being continued from a previous conversation.' },
    'k0001', sessionUri, '2026-10-21', 'Retry the payment webhook'
  );
  assert.match(compaction, /^---\ndescription: "2026-10-21 compaction \(k0001\): Retry the payment webhook"/);
  assert.match(compaction, /\n# Compaction: Retry the payment webhook\n/);
  assert.match(compaction, /\[Session\]\(recall:\/\/claude\/Users\/alex\/src\/acme-api\/sessions\/2026-10\/2026-10-21-0d221deb\.rqlobject#symbol=k0001\)/);

  const handback = renderPassageMarkdown(
    { kind: 'handback', at: '2026-10-21T09:35:00.000Z', text: '# DuckDB 2.0 C API v2\n\nDetailed report.' },
    'c0052', sessionUri, '2026-10-21', ''
  );
  assert.match(handback, /^---\ndescription: "2026-10-21 handback \(c0052\): DuckDB 2\.0 C API v2"/);
  assert.ok(!handback.includes('# Handback:'), 'should not add duplicate H1 when passage already has one');

  const recap = renderPassageMarkdown(
    { kind: 'recap', at: '2026-10-21T09:40:00.000Z', text: 'Verified C API v2 symbol exports on Linux.' },
    'c0018', sessionUri, '2026-10-21', 'Parent session summary headline'
  );
  assert.match(recap, /^---\ndescription: "2026-10-21 recap \(c0018\): Verified C API v2 symbol exports on Linux\."/);
  assert.match(recap, /\n# Recap: Verified C API v2 symbol exports on Linux\.\n/);

  const fencedComment = renderPassageMarkdown(
    { kind: 'reply', at: '2026-10-21T09:42:00.000Z', text: 'Run this locally:\n\n```sh\n# Use offline mode\ndotnet test\n```' },
    't0002', sessionUri, '2026-10-21', 'Parent session'
  );
  assert.match(fencedComment, /^---\ndescription: "2026-10-21 reply \(t0002\): Run this locally:"/);
  assert.match(fencedComment, /\n# Reply: Run this locally:\n/);
  assert.ok(!fencedComment.includes('description: "2026-10-21 reply (t0002): Use offline mode"'));

  const windows = renderPassageMarkdown(
    { kind: 'reply', at: '2026-10-21T09:42:00.000Z', text: 'Run this locally:\r\n\r\n```sh\r\n# Use offline mode\r\nmake offline\r\n```' },
    't0002', sessionUri, '2026-10-21', 'Parent session'
  );
  assert.match(windows, /\n# Reply: Run this locally:\n/);

  const partUri = 'recall://claude/Users/alex/src/acme-api/sessions/2026-10/2026-10-21-0d221deb.part2.rqlobject';
  const multiPart = renderPassageMarkdown(
    { kind: 'compaction', at: '2026-10-21T09:30:00.000Z', text: 'Compacted summary.' },
    'k0001', sessionUri, '2026-10-21', 'Retry the payment webhook', partUri
  );
  assert.match(multiPart, /\nsession: "recall:\/\/claude\/Users\/alex\/src\/acme-api\/sessions\/2026-10\/2026-10-21-0d221deb\.rqlobject"\n/);
  assert.match(multiPart, /\[Session\]\(recall:\/\/claude\/Users\/alex\/src\/acme-api\/sessions\/2026-10\/2026-10-21-0d221deb\.part2\.rqlobject#symbol=k0001\)/);
});

test('joinSessions stops coordinator hubs from merging unrelated brief children into one piece', () => {
  const makeSession = (key, started, extra = {}) => ({
    key,
    value: {
      id: key, transcript: key, parent: null, folder: 'f', worktree: null, cwd: '/src',
      title: null, started, ended: started, branches: [], pushed: [], repo: 'acme/api',
      pulls: [], merged: [], forkedFrom: null, compactions: [],
      tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      turns: 1, calls: 0, linesUnread: 0, firstTyped: null, briefsSent: [], briefsSentAt: [],
      ...extra,
    },
  });
  // Hub sends 4 briefs (> BRIEF_FAN_OUT = 3): children keep startedBy but do not merge into one piece.
  const hub = makeSession('hub00001', '2026-11-01T00:00:00.000Z', {
    briefsSent: ['b1', 'b2', 'b3', 'b4'],
    briefsSentAt: ['2026-11-01T00:01:00.000Z', '2026-11-01T00:02:00.000Z', '2026-11-01T00:03:00.000Z', '2026-11-01T00:04:00.000Z'],
  });
  const children = ['b1', 'b2', 'b3', 'b4'].map((b, i) =>
    makeSession(`child00${i + 1}`, `2026-11-01T01:0${i}:00.000Z`, { firstTyped: b })
  );
  // Small pair sends 1 brief (<= BRIEF_FAN_OUT): still joins cleanly.
  const lead = makeSession('lead0001', '2026-11-02T00:00:00.000Z', { briefsSent: ['s1'], briefsSentAt: ['2026-11-02T00:01:00.000Z'] });
  const follow = makeSession('foll0001', '2026-11-02T01:00:00.000Z', { firstTyped: 's1' });
  const pieces = joinSessions([hub, ...children, lead, follow], [], 'acme/api');
  for (const child of children) {
    assert.equal(pieces.get(child.key)?.startedBy, 'hub00001');
    assert.notEqual(pieces.get(child.key)?.piece, pieces.get('hub00001')?.piece);
  }
  assert.equal(pieces.get('foll0001')?.piece, pieces.get('lead0001')?.piece);
  assert.equal(BRIEF_FAN_OUT, 3);

  // Coordinator whose subagent worked across > BRIEF_FAN_OUT branches does not merge its brief child into one piece.
  const delLead = makeSession('dele0001', '2026-11-03T00:00:00.000Z', { briefsSent: ['d1'], briefsSentAt: ['2026-11-03T00:01:00.000Z'] });
  const delSub = makeSession('dele0001/agent-a', '2026-11-03T00:02:00.000Z', { id: 'dele0001', parent: 'dele0001', branches: ['a', 'b', 'c', 'd'] });
  const delChild = makeSession('dchd0001', '2026-11-03T01:00:00.000Z', { firstTyped: 'd1' });
  const delPieces = joinSessions([delLead, delSub, delChild], [], 'acme/api');
  assert.equal(delPieces.get('dchd0001')?.startedBy, 'dele0001');
  assert.notEqual(delPieces.get('dchd0001')?.piece, delPieces.get('dele0001')?.piece);
});

test('report digests skip fenced comments and start with a real heading', () => {
  const text = 'Run this locally:\n\n```sh\n# Use offline mode\nmake offline\n```\n\n## Real result\n\nIt works.';
  assert.match(reportDigest(text), /^## Real result/);
});

test('analyze checkpoints into pieces on stop signal and skips calls scan when sessions carry opened', async () => {
  const queries = [];
  const puts = new Map();
  let aborted = false;
  const sessionRow = {
    key: 'sess0001',
    parent: null,
    trimmed: false,
    ended: '2026-11-01T00:00:00.000Z',
    reports: null,
    started: '2026-11-01T00:00:00.000Z',
    firstTyped: null,
    briefsSent: '[]',
    briefsSentAt: '[]',
    sideTasks: null,
    sideTasksAt: null,
    branches: '["feat/a"]',
    pushed: '[]',
    pulls: '[42]',
    namedRepos: null,
    pullRepos: '{"42":[null]}',
    opened: JSON.stringify([{ transcript: 'sess0001', pulls: [42], head: 'feat/a' }]),
  };
  const makeInstance = () => {
    const r = new Recall();
    r.clock = { now: () => '2026-11-02T00:00:00.000Z' };
    r.signal = { get aborted() { return aborted; } };
    r.db = {
      changes: () => ({ changed: [], removed: [], next: null }),
      get: () => null,
      getMany: () => ({}),
      put: (col, key, val) => puts.set(`${col}:${key}`, val),
      remove: () => {},
      query: (sql) => {
        queries.push(sql);
        if (sql.includes("collection = 'sessions'") && sql.includes("value->>'repo'")) return [{ repo: 'acme/api', n: 1 }];
        if (sql.includes("collection = 'sessions'") && sql.includes("value->>'opened'")) return [sessionRow];
        if (sql.includes("collection = 'sessions'")) return [sessionRow];
        if (sql.includes("collection = 'summaries'")) return [{ key: 'sess0001', basis: '4/2026-11-01T00:00:00.000Z', headline: 'Done' }];
        if (sql.includes("collection = 'calls'")) throw new Error('Should not scan calls when all sessions carry opened');
        return [];
      },
    };
    return r;
  };

  // Abort once summaries finishes and pieces starts: returns pieces cursor without re-running summaries.
  const first = makeInstance();
  const origQuery = first.db.query;
  first.db.query = (sql) => {
    const res = origQuery(sql);
    if (sql.includes("value->'opened'")) aborted = true;
    return res;
  };
  const paused = await first.analyze({ full: false, since: 0, until: 1 });
  assert.deepEqual(JSON.parse(paused.cursor), { phase: 'pieces' });
  assert.equal(puts.size, 0);

  // Resume directly in pieces phase: never re-scans turns/summaries, never scans calls, writes pieces.
  aborted = false;
  queries.length = 0;
  const second = makeInstance();
  const done = await second.analyze({ full: false, since: 0, until: 1 }, paused.cursor);
  assert.equal(done, undefined);
  assert.equal(queries.some(sql => sql.includes("collection = 'calls'")), false);
  assert.equal(queries.some(sql => sql.includes("collection = 'summaries'")), false);
  assert.deepEqual(puts.get('pieces:sess0001'), { piece: 'sess0001', startedBy: null, why: [], pulls: [42] });
});

test('writeAttachments spreads sealed lookups across attachment slices and filters each slice to owned files', () => {
  const attFiles = Array.from({ length: 24 }, (_, i) => ({
    key: `2026-12/${String(i + 1).padStart(4, '0')}`,
    value: { sealed: i < 22, rows: i === 21 ? 0 : 1, bytes: i === 21 ? 0 : 64, last: '2026-12-18T00:00:00.000Z' },
  }));
  const attRows = new Map();
  for (let i = 0; i < 21; i++) {
    const file = attFiles[i].key;
    const body = `${String(i).padStart(64, 'a')}/0000`;
    attRows.set(body, { file, order: 0, slice: 0, chars: 4, text: `row${i}` });
  }
  const makeInstance = (written, queries) => {
    const r = new Recall();
    r.files = {
      writeParquet: (path, _cols, items) => written.push({ path, items }),
      fail: (path, err) => { throw new Error(`unexpected fail on ${path}: ${err}`); },
    };
    r.db = {
      getMany: (_col, keys) => Object.fromEntries(keys.filter(k => attRows.has(k)).map(k => [k, attRows.get(k)])),
      query: (sql, params = []) => {
        queries.push({ sql, params });
        if (sql.includes("collection = 'attachment-files'")) {
          const after = params[0] ?? '';
          return attFiles.filter(f => f.value.sealed && f.key > after).map(f => ({ key: f.key, value: JSON.stringify(f.value) }));
        }
        if (sql.includes("collection = 'attachments'")) {
          const [f0, p0, k0, owned] = params;
          const allow = owned ? new Set(owned) : null;
          return [...attRows.entries()]
            .filter(([, v]) => !allow || allow.has(v.file))
            .map(([key, v]) => ({ key, file: v.file, place: v.order }))
            .filter(row => row.file > f0 || (row.file === f0 && (row.place > p0 || (row.place === p0 && row.key > k0))))
            .sort((a, b) => a.file.localeCompare(b.file) || a.place - b.place || a.key.localeCompare(b.key));
        }
        return [];
      },
    };
    return r;
  };

  // Partition kv across 6 slices: acts -> attachments(0..4..8..c..f) -> calls -> content.
  const bounds = [
    { after: undefined, through: { collection: 'attachments', key: '4000' } },
    { after: { collection: 'attachments', key: '4000' }, through: { collection: 'attachments', key: '8000' } },
    { after: { collection: 'attachments', key: '8000' }, through: { collection: 'attachments', key: 'c000' } },
    { after: { collection: 'attachments', key: 'c000' }, through: { collection: 'calls', key: '0000' } },
    { after: { collection: 'calls', key: '0000' }, through: { collection: 'content', key: 'ffff' } },
    { after: { collection: 'content', key: 'ffff' }, through: undefined },
  ];
  const seen = new Map();
  const perSliceCounts = [];
  for (const keys of bounds) {
    const written = [], queries = [];
    makeInstance(written, queries).writeAttachments({ full: true, since: 0, until: 1, keys });
    perSliceCounts.push({ written: written.length, queries: queries.length });
    for (const item of written) {
      assert.equal(seen.has(item.path), false, `duplicate parquet across slices: ${item.path}`);
      seen.set(item.path, item.items);
    }
    if (written.length > 0) {
      const attQuery = queries.find(q => q.sql.includes("collection = 'attachments'"));
      assert.ok(attQuery && attQuery.sql.includes('SELECT unnest($4::JSON::VARCHAR[])'));
      assert.equal(attQuery.params[3].length, written.length);
    }
  }
  // Every sealed file (including the empty 22nd sealed file) emitted exactly once; unsealed files skipped.
  assert.equal(seen.size, 22);
  assert.equal(seen.get('lookups/attachments/2026-12/0022.parquet').length, 0);
  // Slices past attachments do zero queries; work spreads across more than one attachment slice.
  assert.equal(perSliceCounts[4].queries, 0);
  assert.equal(perSliceCounts[5].queries, 0);
  assert.ok(perSliceCounts.slice(0, 4).filter(s => s.written > 0).length >= 3);

  // Unsplit full render emits all 22 sealed files without an unnest filter.
  const allWritten = [], allQueries = [];
  makeInstance(allWritten, allQueries).writeAttachments({ full: true, since: 0, until: 1 });
  assert.equal(allWritten.length, 22);
  assert.equal(allQueries.some(q => q.sql.includes('unnest')), false);
});

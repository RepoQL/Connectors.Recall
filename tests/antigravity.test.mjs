import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { loadConnector } from './load.mjs';

const {
  default: Recall, parseAntigravitySummaries, parseAntigravityAnnotation, antigravityFileUri, readAntigravity,
} = await loadConnector(fileURLToPath(new URL('../connector.ts', import.meta.url)), [
  'parseAntigravitySummaries', 'parseAntigravityAnnotation', 'antigravityFileUri', 'readAntigravity',
]);

test('Antigravity URI parsing and file:// workspace normalization handle macOS, Linux and Windows paths', () => {
  const unix = Recall.parse({ authority: 'antigravity', path: ['Users', 'alex', 'src', 'acme-api'], query: [] });
  assert.equal(unix.root, 'recall://antigravity/Users/alex/src/acme-api/');
  assert.equal(unix.target.project, '/Users/alex/src/acme-api');
  assert.equal(unix.target.harness, 'antigravity');

  const win = Recall.parse({ authority: 'antigravity', path: ['c:', 'src', 'acme'], query: [] });
  assert.equal(win.target.project, '/C:/src/acme');

  assert.equal(antigravityFileUri('file:///Users/alex/src/my%20repo/'), '/Users/alex/src/my repo');
  assert.equal(antigravityFileUri('file:///c:/src/acme/'), '/C:/src/acme');
  assert.equal(antigravityFileUri('https://example.com/repo'), null);
});

test('Antigravity protobuf summary and annotation parsers decode workspaces, parents, roles and titles', () => {
  const pb = readFileSync(fileURLToPath(new URL('../fixtures/antigravity-first/agyhub_summaries_proto.pb', import.meta.url)));
  const map = parseAntigravitySummaries(pb);
  const main = map.get('a1000001-1111-4222-8333-944455556666');
  const sub = map.get('a1000002-1111-4222-8333-944455556666');
  assert.ok(main);
  assert.equal(main.title, 'Auto order title');
  assert.deepEqual(main.workspaces, ['/Users/alex/src/acme-api']);
  assert.equal(main.repo, 'acme/api');
  assert.equal(main.branch, 'feat/orders');

  assert.ok(sub);
  assert.equal(sub.parent, 'a1000001-1111-4222-8333-944455556666');
  assert.equal(sub.worktree, 'subagent-verify');
  assert.equal(sub.role, 'Order Verifier');

  assert.equal(parseAntigravityAnnotation('title:"Keep \\"Original\\" Order"  last_user_view_time:{seconds:1}'), 'Keep "Original" Order');
  assert.equal(parseAntigravityAnnotation('no title here'), null);
});

test('Antigravity reader strips request wrappers, pairs background task completions and maps worktree paths', () => {
  const text = readFileSync(fileURLToPath(new URL('../fixtures/antigravity-first/brain/a1000001-1111-4222-8333-944455556666/.system_generated/logs/transcript_full.jsonl', import.meta.url)), 'utf8');
  const pb = readFileSync(fileURLToPath(new URL('../fixtures/antigravity-first/agyhub_summaries_proto.pb', import.meta.url)));
  const meta = parseAntigravitySummaries(pb).get('a1000001-1111-4222-8333-944455556666');
  let items = 0;
  const read = readAntigravity(text, meta, {
    transcript: 'a1000001-1111-4222-8333-944455556666',
    id: 'a1000001-1111-4222-8333-944455556666',
    parent: null,
    folder: 'brain',
    worktree: null,
    project: '/Users/alex/src/acme-api',
  }, () => items++, () => false);
  assert.equal(read.stopped, false);
  assert.equal(read.session.linesUnread, 0);
  assert.equal(read.turns.length, 4);
  assert.equal(read.turns[0].value.text, 'Can we drop the original order number? We already store it as an integer.');
  assert.deepEqual(read.turns[0].value.paths, ['src/Order.cs', 'src/Invoice.cs']);
  assert.equal(read.calls.find(c => c.value.input === 'dotnet test' && c.value.outcome === 'error')?.value.printed, 'failed');
  assert.equal(read.calls.find(c => c.value.input === 'dotnet test' && c.value.outcome === 'answer')?.value.printed, 'passed');
  assert.equal(read.calls.find(c => c.value.input === 'git push')?.value.outcome, 'rejected');
  assert.ok(items > 0);
});

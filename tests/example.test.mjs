import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadConnector } from './load.mjs';

const { default: Recall, readCodex, codexHeader } = await loadConnector(
  fileURLToPath(new URL('../connector.ts', import.meta.url)), ['readCodex', 'codexHeader']
);
const file = new URL('../example/sessions/2026/11/05/rollout-2026-11-05T12-00-00-019a5f2e-7c1d-7000-8000-000000000001.jsonl', import.meta.url);
const data = readFileSync(file, 'utf8');
const first = data.split('\n', 1)[0];
const { target: { project } } = Recall.parse({ authority: 'codex', path: ['work', 'shop'], query: [] });

test('a grant covering many projects still excludes a sibling and a review replay', () => {
  const row = JSON.parse(first);
  for (const cwd of ['/work/shop-old', '/work/shop/../private']) {
    row.payload.cwd = cwd;
    assert.equal(codexHeader(JSON.stringify(row), project), null);
  }
  row.payload.cwd = project;
  row.payload.thread_source = 'guardian_review';
  assert.equal(codexHeader(JSON.stringify(row), project), null);
});

test('the file points to the question and the correction belongs to the person', () => {
  const header = codexHeader(first, project);
  const facts = { id: header.id, transcript: header.id, parent: null, folder: project, worktree: null, project };
  let item = 0;
  const { turns } = readCodex(data, header, facts, () => ++item, () => false);
  const suite = JSON.parse(readFileSync(new URL('../example/suite.json', import.meta.url)));
  const expected = suite.generations[0].expect.views.recall_turns.contains;
  assert.deepEqual(turns.map(({ key, value }) => [key, value.speaker, value.text]),
    expected.map(t => [t.turn, t.speaker, t.text]));
  assert.deepEqual(turns[0].value.paths, ['src/Order.cs']);
});

function wrapped(input) {
  const rows = data.trim().split('\n').slice(0, 3).map(JSON.parse);
  rows[2].payload = { type: 'custom_tool_call', call_id: 'wrapped', name: 'exec', input };
  const header = codexHeader(first, project);
  const facts = { id: header.id, transcript: header.id, parent: null, folder: project, worktree: null, project };
  const { calls, turns } = readCodex(rows.map(row => JSON.stringify(row)).join('\n') + '\n', header, facts, () => 1, () => false);
  return { call: calls[0].value, paths: turns[0].value.paths };
}

test('one exec can name a file in a read, a shell command and a patch without becoming an edit itself', () => {
  const { call, paths } = wrapped(' '.repeat(700) + [
    'await tools.mcp__repoql__read({tokenBudget: 700, uriGlob: "src/A.cs#symbol=A;file:///src/B.cs;!src/C.cs => structure"})',
    "await tools.exec_command({cmd: 'cat src/D.cs'})",
    'await tools.apply_patch(`*** Begin Patch\n*** Update File: src/A.cs\n*** Move to: src/E.cs\n*** End Patch`)',
  ].join('\n'));
  assert.equal(call.tool, 'exec');
  assert.equal(call.family, undefined);
  assert.deepEqual(call.paths, ['file:///src/A.cs', 'file:///src/B.cs', '/work/shop/src/D.cs', 'src/A.cs', 'src/E.cs']);
  assert.deepEqual(call.files, [
    { path: 'src/A.cs', access: 'read' }, { path: 'src/B.cs', access: 'read' },
    { path: 'src/D.cs', access: 'mention' }, { path: 'src/A.cs', access: 'edit' },
    { path: 'src/E.cs', access: 'edit' },
  ]);
  assert.deepEqual(paths, ['src/A.cs', 'src/B.cs', 'src/D.cs', 'src/E.cs']);
});

test('skip examples, interpolations, ambiguous working directories and paths outside the project', () => {
  const { call, paths } = wrapped([
    '// tools.exec_command({cmd: "cat Ignore.cs"})',
    '/* tools.mcp__repoql__read({uriGlob:"Ignore.cs"}) */',
    "const example = 'tools.exec_command({cmd:\"cat Example.cs\"})'",
    'await tools.exec_command({cmd:`cat ${file}.cs`})',
    'await tools.exec_command({cmd:"cat Ambiguous.cs", workdir: dynamic})',
    'await tools.mcp__repoql__read({uriGlob:"../Else.cs;github://org/repo/Foreign.cs;src/*.cs"})',
    'await tools.mcp__repoql__explore({uriGlob:"src/Here.cs"})',
  ].join('\n'));
  assert.deepEqual(call.files, [{ path: 'src/Here.cs', access: 'mention' }]);
  assert.deepEqual(paths, ['src/Here.cs']);
});

test('the eight call paths and 24 turn paths have independent bounds', () => {
  const files = Array.from({ length: 30 }, (_, i) => 'src/' + i + '.cs');
  const { call, paths } = wrapped('await tools.mcp__repoql__read({uriGlob:"' + files.join(';') + '"})');
  assert.equal(call.paths.length, 8);
  assert.deepEqual(call.files.map(f => f.path), files.slice(0, 8));
  assert.deepEqual(paths, files.slice(0, 24));
});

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

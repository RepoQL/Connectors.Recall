import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { loadConnector } from './load.mjs';

const { default: Recall, shellPaths, insideProject } = await loadConnector(fileURLToPath(new URL('../connector.ts', import.meta.url)), ['shellPaths', 'insideProject']);
const parse = (authority, ...path) => Recall.parse({ authority, path, query: [] });

test('every harness reads the folder a percent-encoded URI names, and the root keeps the URI', () => {
  for (const [harness, slug] of [['claude', '-Users-alex-My-projects-caf-'], ['codex'], ['pi', 'Users-alex-My projects-caf\u00e9'], ['antigravity'], ['hermes']]) {
    const { root, title, target } = parse(harness, 'Users', 'alex', 'My%20projects', 'caf%C3%A9');
    assert.equal(root, `recall://${harness}/Users/alex/My%20projects/caf%C3%A9/`);
    assert.equal(title, '/Users/alex/My projects/caf\u00e9');
    assert.equal(target.project, title);
    if (slug) assert.equal(target.slug, slug);
  }
  assert.equal(parse('claude', 'C:', 'My%20projects', 'shop').target.slug, 'C--My-projects-shop');
  assert.equal(parse('claude', 'work', '100%').target.project, '/work/100%');
});

test('an encoded part cannot climb out of the path or add a name to it', () => {
  for (const part of ['%2E%2E', '%2e', 'a%2Fb', 'a%00b']) assert.throws(() => parse('claude', 'work', part), /absolute path/);
});

test('a command in a project whose path holds a space names its files', () => {
  const project = '/Users/alex/My projects/shop', escaped = project.replace(' ', '\\ ');
  for (const command of ['cat src/Order.cs', `cat "${project}/src/Order.cs"`, `cat ${escaped}/src/Order.cs`, `cd "${project}" && cat src/Order.cs`]) {
    assert.deepEqual(shellPaths(command, project), [`${project}/src/Order.cs`], command);
    assert.equal(insideProject(command, project), true, command);
  }
  assert.deepEqual(shellPaths('echo "see /tmp/a b.cs"', project), []);
  for (const command of [`cat "${project}-old/a.cs"`, 'cat "/Users/alex/My notes/a.cs"', `cat "${project}/a.cs" /etc/hosts`]) assert.equal(insideProject(command, project), false, command);
});

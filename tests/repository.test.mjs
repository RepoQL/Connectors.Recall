import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = file => readFileSync(resolve(root, file), 'utf8');

test('the example in the README still quotes the tested exchange', () => {
  const suite = JSON.parse(read('example/suite.json'));
  const turns = suite.generations[0].expect.views.recall_turns.contains;
  const readme = read('README.md');
  for (const { text } of turns.slice(0, 3)) assert.ok(readme.includes(text), text);
});

test('relative documentation links and section names resolve', () => {
  const files = ['README.md', 'CONTRIBUTING.md', ...['help', 'docs'].flatMap(dir =>
    readdirSync(resolve(root, dir)).filter(name => name.endsWith('.md')).map(name => dir + '/' + name))];
  for (const file of files) {
    const body = read(file).replace(/^```[^]*?^```/gm, '');
    for (const [, link] of body.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[\w+-]+:/.test(link)) continue;
      const [relative, anchor] = link.split('#');
      const target = relative ? resolve(root, dirname(file), relative) : resolve(root, file);
      assert.ok(existsSync(target), file + ' → ' + link);
      if (!anchor) continue;
      const headings = [...read(target).matchAll(/^#+ (.+)$/gm)].map(m =>
        m[1].toLowerCase().replace(/[^\p{L}\d _-]/gu, '').replaceAll(' ', '-'));
      assert.ok(headings.includes(anchor), file + ' → ' + link);
    }
  }
});

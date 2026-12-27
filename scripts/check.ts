import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { root, run } from './tools.ts';

const handwritten = new Set(['codex', 'reports', 'reports-late', 'ruled']);

// SQLite writes its own version into each file, so a database is compared by its schema and rows. Opening a copy leaves no
// log beside the fixture.
function rows(file: string) {
  const work = mkdtempSync(join(tmpdir(), 'recall-db-'));
  try {
    copyFileSync(file, join(work, 'state.db'));
    const db = new DatabaseSync(join(work, 'state.db'));
    try {
      const schema = db.prepare("SELECT name, sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string; sql: string }[];
      return JSON.stringify(schema.map(({ name, sql }) => [name, sql, sql.startsWith('CREATE TABLE') ? db.prepare(`SELECT * FROM ${name} ORDER BY rowid`).all() : []]));
    } finally { db.close(); }
  } finally { rmSync(work, { recursive: true, force: true }); }
}

export function compareFixtures(expected: string, actual: string) {
  const files = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(f => f.isFile()).map(f => join(f.parentPath, f.name).slice(dir.length + 1))
    .filter(f => !handwritten.has(f.split('/')[0])).sort();
  const generated = files(expected);
  assert.deepEqual(files(actual), generated, 'Generated fixture list has changed');
  for (const file of generated)
    assert(file.endsWith('.db') ? rows(join(expected, file)) === rows(join(actual, file))
      : readFileSync(join(expected, file)).equals(readFileSync(join(actual, file))), `Regenerate fixtures/${file}`);
}

if (import.meta.main) {
  process.chdir(root);
  run(process.execPath, '--test', ...readdirSync('tests').filter(f => /\.test\.(mjs|ts)$/.test(f)).map(f => join('tests', f)));
  const work = mkdtempSync(join(tmpdir(), 'recall-fixtures-'));
  try {
    const generator = join(work, 'fixtures.gen.mjs');
    copyFileSync('fixtures.gen.mjs', generator);
    run(process.execPath, generator);
    compareFixtures(join(work, 'fixtures'), join(root, 'fixtures'));
  } finally { rmSync(work, { recursive: true, force: true }); }
  if (process.argv.includes('--ci')) {
    const packages = { zsh: 'zsh', rg: 'ripgrep', jq: 'jq' };
    const missing = Object.entries(packages).filter(([tool]) => spawnSync('which', [tool]).status !== 0);
    if (missing.length) {
      run('sudo', 'apt-get', 'update', '-qq');
      run('sudo', 'apt-get', 'install', '-y', '--no-install-recommends', ...missing.map(([, pkg]) => pkg));
    }
  }
  for (const tool of ['bash', 'zsh', 'rg', 'jq', 'grep', 'awk', 'sed']) run('which', tool);
  run(process.execPath, 'tests/shell-oracle.mjs');
  run(process.execPath, 'tests/paths-oracle.mjs');
}

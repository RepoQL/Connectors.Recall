import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { cli, output, repository, root, run, sha256 } from './tools.ts';

export function singlePackage(dir: string) {
  const names = readdirSync(dir).filter(name => name.endsWith('.nupkg'));
  assert.equal(names.length, 1, 'Expected exactly one .nupkg');
  return join(dir, names[0]);
}

export function checkIdentity(name: string, spec: string, repo: string, commit: string, tag?: string) {
  const id = spec.match(/<id>([\w.-]+)<\/id>/)?.[1];
  const version = spec.match(/<version>(\d+\.\d+\.\d+(?:-[\w.-]+)?)<\/version>/)?.[1];
  assert(id && version && name === `${id}.${version}.nupkg`, 'Package name differs from metadata');
  const source = spec.match(/<repository\b[^>]+>/)?.[0];
  assert.equal(source?.match(/\burl="([^"]+)"/)?.[1], 'https://github.com/' + repo, 'Wrong repository');
  assert.equal(source?.match(/\bcommit="([^"]+)"/)?.[1], commit, 'Wrong source commit');
  if (tag) assert.equal(tag, 'v' + version, 'Tag does not match package version');
}

export function inspect(file: string, repo: string, commit: string, tag?: string) {
  const entries = output('unzip', '-Z1', file).split('\n');
  const spec = entries.find(name => /^[\w.-]+\.nuspec$/.test(name));
  assert(spec, 'Missing .nuspec');
  checkIdentity(basename(file), output('unzip', '-p', file, spec), repo, commit, tag);
  const files = output('git', 'ls-files', '--', 'manifest.yaml', 'README.md', 'sql/*.sql', 'help/*.md').split('\n');
  const expected = ['[Content_Types].xml', '_rels/.rels', spec, 'connector/connector.wasm', ...files.map(p => 'connector/' + p)];
  assert.deepEqual(entries.sort(), expected.sort(), 'Unexpected, missing or duplicate package entries');
  run('unzip', '-tq', file);
  for (const path of files) {
    const bytes = execFileSync('unzip', ['-p', file, 'connector/' + path]);
    assert(bytes.equals(readFileSync(path)), 'Package differs from ' + path);
  }
}

export function testPackage(file: string) {
  assert(file.endsWith('.nupkg'), 'Pass a package to verify');
  const suites = readdirSync('.').filter(name => /^suite(?:\..+)?\.json$/.test(name));
  assert(suites.includes('suite.json'), 'Missing main suite');
  for (const suite of ['example/suite.json', ...suites]) {
    console.log('Testing', suite);
    run(cli, 'connector', 'test', file, '--fixtures', suite);
  }
  const tests = readdirSync('tests/integration').filter(f => f.endsWith('.test.mjs')).map(f => join('tests/integration', f));
  assert(tests.length, 'Missing integration tests');
  execFileSync(process.execPath, ['--test', '--test-concurrency=1', ...tests],
    { stdio: 'inherit', env: { ...process.env, RECALL_MODULE: file } });
}

function build() {
  const commit = output('git', 'rev-parse', 'HEAD');
  const repo = repository();
  assert(!output('git', 'status', '--porcelain', '--untracked-files=all', '--', 'connector.ts', 'manifest.yaml',
    'README.md', 'help', 'sql'), 'Commit connector changes before stamping the package');
  mkdirSync('dist', { recursive: true });
  const work = mkdtempSync(resolve('dist/build-'));
  try {
    run(cli, 'connector', 'pack', 'connector.ts', '--out', work, '--repository', 'https://github.com/' + repo, '--commit', commit);
    const file = singlePackage(work);
    inspect(file, repo, commit, process.env.GITHUB_REF_TYPE === 'tag' ? process.env.GITHUB_REF_NAME : undefined);
    const digest = sha256(readFileSync(file));
    testPackage(file);
    assert.equal(sha256(readFileSync(file)), digest, 'Package changed during verification');
    copyFileSync(file, join('dist', basename(file)));
    writeFileSync('dist/SHA256SUMS', `${digest}  ${basename(file)}\n`);
    console.log('Verified', basename(file), digest);
  } finally { rmSync(work, { recursive: true, force: true }); }
}

if (import.meta.main) {
  process.chdir(root);
  if (process.argv[2]) testPackage(resolve(process.argv[2]));
  else build();
}

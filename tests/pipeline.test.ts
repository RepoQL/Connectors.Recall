import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { compareFixtures } from '../scripts/check.ts';
import { packages, site, verifyFeed } from '../scripts/feed.ts';
import { checkIdentity, singlePackage } from '../scripts/package.ts';
import { releaseArgs, verifyChecksum } from '../scripts/release.ts';
import { capabilities, install } from '../scripts/runtime.ts';
import { repository, sha256 } from '../scripts/tools.ts';

const repo = 'RepoQL/Connectors.Recall';
const id = 'RepoQL.Connectors.Recall';
const tag = 'v1.0.0-preview.1';
const name = id + '.1.0.0-preview.1.nupkg';
const sha = 'a'.repeat(40);
const legacy = '283b22b1e35cca6f77870b19fc648fe6f716c40bc8ae779274b30ea84e39459a';
const archive = Buffer.from('sample');
const digest = sha256(archive);
const pin = { version: '2.0.0', 'linux-x64': digest };
const release = (version: string, hash: string, immutable = true) => ({
  tag_name: 'v' + version, draft: false, immutable,
  assets: [{ name: id + '.' + version + '.nupkg', digest: 'sha256:' + hash }, { name: 'SHA256SUMS', digest: '' }],
});
const preview = release('1.0.0-preview.1', legacy, false);

function scratch(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'recall-ci-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('fixture comparison ignores hand-written examples but catches changed and stale generated rows', t => {
  const a = scratch(t), b = scratch(t);
  for (const dir of [a, b]) writeFileSync(join(dir, 'record'), 'same');
  mkdirSync(join(b, 'codex'));
  writeFileSync(join(b, 'codex/demo'), 'manual');
  compareFixtures(a, b);
  writeFileSync(join(b, 'record'), 'different');
  assert.throws(() => compareFixtures(a, b), /Regenerate/);
  writeFileSync(join(b, 'extra'), 'stale');
  assert.throws(() => compareFixtures(a, b), /fixture list/);
});

test('fork provenance excludes credentials and respects HTTPS and SSH origins', () => {
  assert.equal(repository('', 'git@github.com:org/fork.git'), 'org/fork');
  assert.equal(repository('', 'https://github.com/org/fork'), 'org/fork');
  assert.throws(() => repository('', 'https://token@github.com/org/fork'));
  assert.throws(() => repository('org/../fork'));
});

test('the feed writer can run before Recall, but release tags fail closed', () => {
  const old = { ...pin, version: '1.7.27' };
  assert.equal(capabilities(old, false), false);
  assert.throws(() => capabilities(old, true), /2.0/);
  assert.equal(capabilities(pin, true), true);
  assert.throws(() => capabilities({ ...pin, version: 'latest' }, false));
});

test('the binary must match the committed digest before it becomes executable', async t => {
  const dir = scratch(t);
  await assert.rejects(install(pin, dir, async () => new Response('bad')), /digest mismatch/);
  const file = await install(pin, dir, async url => {
    assert.equal(url, 'https://downloads.repoql.ai/2.0.0/linux-x64/rql');
    return new Response('sample');
  });
  assert.deepEqual(readFileSync(file), archive);
});

test('package inventory and source metadata must identify one build', t => {
  const dir = scratch(t);
  assert.throws(() => singlePackage(dir));
  writeFileSync(join(dir, name), '');
  assert.equal(singlePackage(dir), join(dir, name));
  writeFileSync(join(dir, 'stale.nupkg'), '');
  assert.throws(() => singlePackage(dir));
  const spec = `<id>${id}</id><version>1.0.0-preview.1</version><repository url="https://github.com/${repo}" commit="${sha}" />`;
  checkIdentity(name, spec, repo, sha, tag);
  assert.throws(() => checkIdentity(name, spec, repo, sha, 'v1.0.0'));
  assert.throws(() => checkIdentity(name, spec, repo, 'b'.repeat(40)));
  assert.throws(() => checkIdentity(name, spec, 'org/fork', sha));
});

test('release binds tag, commit, main ancestry and exact package bytes', () => {
  assert(releaseArgs(repo, tag, sha, sha, sha, name).includes('--prerelease'));
  assert(!releaseArgs(repo, 'v1.0.0', sha, sha, sha, id + '.1.0.0.nupkg').includes('--prerelease'));
  assert.throws(() => releaseArgs(repo, tag, sha, 'moved', sha, name));
  assert.throws(() => releaseArgs(repo, tag, sha, sha, 'other', name));
  assert.throws(() => releaseArgs(repo, 'v1.0.1', sha, sha, sha, name));
  const sums = digest + '  ' + name;
  assert.equal(verifyChecksum(name, archive, sums + '\n'), digest);
  assert.throws(() => verifyChecksum(name, Buffer.from('changed'), sums));
  assert.throws(() => verifyChecksum(name, archive, sums + '\nextra'));
});

test('only the exact original preview can predate immutable releases', () => {
  const stable = release('1.0.0', digest);
  const list = packages(repo, id, [preview, stable, { ...stable, draft: true }]);
  assert.deepEqual(list.map(p => p.legacy), [true, false]);
  assert.throws(() => packages(repo, id, [release('1.0.0-preview.1', digest)]), /changed/);
  assert.throws(() => packages(repo, id, [stable]), /Missing original/);
  assert.throws(() => packages(repo, id, [preview, { ...stable, immutable: false }]), /mutable/);
  assert.throws(() => packages(repo, id, [preview, stable, stable]), /Duplicate/);
  assert.throws(() => packages('org/fork', id, [preview]), /mutable/);
});

test('the anonymous check follows the NuGet index and rejects missing versions, wrong URLs and replaced bytes', async () => {
  const base = site('org/fork');
  assert.equal(base, 'https://org.github.io/fork');
  const expected = packages('org/fork', id, [release('1.0.0', digest)]);
  const flat = base + '/flatcontainer/';
  const folder = flat + id.toLowerCase() + '/';
  const url = folder + '1.0.0/' + id.toLowerCase() + '.1.0.0.nupkg';
  const index = (addr: string) => Buffer.from(JSON.stringify({ resources: [{ '@id': addr, '@type': 'PackageBaseAddress/3.0.0' }] }));
  const files = new Map([[base + '/index.json', index(flat)], [folder + 'index.json', Buffer.from('{"versions":["1.0.0"]}')], [url, archive]]);
  const check = () => verifyFeed(base, id, expected, async path => {
    assert(files.has(path), 'Unexpected request ' + path);
    return files.get(path)!;
  });
  await check();
  files.set(url, Buffer.from('changed'));
  await assert.rejects(check(), /Unexpected bytes/);
  files.set(folder + 'index.json', Buffer.from('{"versions":[]}'));
  await assert.rejects(check(), /Version index/);
  files.set(base + '/index.json', index('https://example.org/'));
  await assert.rejects(check(), /Unexpected NuGet/);
});

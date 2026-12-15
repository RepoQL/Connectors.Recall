// GitHub Releases is the durable history. Pages is a projection that can be regenerated from scratch.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { cli, output, repository, root, run, sha256 } from './tools.ts';
import { releaseVersion, verifyChecksum } from './release.ts';

type Release = {
  draft: boolean; immutable: boolean; tag_name: string;
  assets: { name: string; digest: string }[];
};
type Package = { tag: string; version: string; name: string; digest: string; legacy: boolean };

// This is the sole release from before immutability and attestations were enabled.
const first = '283b22b1e35cca6f77870b19fc648fe6f716c40bc8ae779274b30ea84e39459a';
export function packages(repo: string, id: string, releases: Release[]): Package[] {
  assert(/^[\w-]+(?:\.[\w-]+)*$/.test(id), 'Invalid package ID');
  const original = repo.toLowerCase() === 'repoql/connectors.recall';
  const result: Package[] = [];
  for (const release of releases) {
    if (release.draft || !release.tag_name.startsWith('v')) continue;
    const tag = release.tag_name;
    const version = releaseVersion(tag);
    const name = `${id}.${version}.nupkg`;
    const digest = release.assets.find(a => a.name === name)?.digest;
    assert(digest && /^sha256:[0-9a-f]{64}$/.test(digest), 'Missing package or digest for ' + tag);
    assert(release.assets.some(a => a.name === 'SHA256SUMS'), 'Missing checksum for ' + tag);
    const legacy = original && tag === 'v1.0.0-preview.1';
    if (legacy) assert.equal(digest, 'sha256:' + first, 'The original preview changed');
    else assert(release.immutable, 'Refusing mutable release ' + tag);
    assert(!result.some(p => p.version === version), 'Duplicate package version ' + version);
    result.push({ tag, version, name, digest: digest.slice(7), legacy });
  }
  if (original) assert(result.some(p => p.legacy), 'Missing original preview');
  return result;
}

export function site(repo: string) {
  const [owner, project] = repo.split('/');
  return `https://${owner.toLowerCase()}.github.io/${project}`;
}

async function download(url: string) {
  // Never pass a GitHub token to the package endpoints, including redirects.
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw Error(`${response.status} fetching ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

export async function verifyFeed(base: string, id: string, expected: Package[], get = download) {
  const index = JSON.parse((await get(base + '/index.json')).toString());
  const flat = index.resources.find((r: Record<string, string>) => r['@type'] === 'PackageBaseAddress/3.0.0');
  assert.equal(flat?.['@id'], base + '/flatcontainer/', 'Unexpected NuGet package endpoint');
  const path = flat['@id'] + id.toLowerCase() + '/';
  const { versions } = JSON.parse((await get(path + 'index.json')).toString());
  assert.deepEqual([...versions].sort(), expected.map(p => p.version).sort(), 'Version index differs from releases');
  for (const p of expected) {
    const url = path + p.version + '/' + p.name.toLowerCase();
    assert.equal(sha256(await get(url)), p.digest, 'Unexpected bytes for ' + p.name);
    console.log('Verified', url, p.digest);
  }
}

async function build(repo: string, id: string, expected: Package[]) {
  const base = site(repo);
  const feed = resolve('dist/feed');
  mkdirSync('dist', { recursive: true });
  mkdirSync(feed); // Refuse a stale directory left by a previous build.
  const work = mkdtempSync(resolve('dist/packages-'));
  try {
    for (const p of expected) {
      const url = `https://github.com/${repo}/releases/download/${p.tag}/`;
      const file = join(work, p.name);
      const bytes = await download(url + p.name);
      const sums = (await download(url + 'SHA256SUMS')).toString();
      assert.equal(verifyChecksum(p.name, bytes, sums), p.digest);
      writeFileSync(file, bytes, { flag: 'wx' });
      if (!p.legacy) run('gh', 'attestation', 'verify', file, '--repo', repo,
        '--signer-workflow', repo + '/.github/workflows/verify.yml', '--source-ref', 'refs/tags/' + p.tag);
      run(cli, 'connector', 'publish', file, '--feed', feed, '--url', base);
    }
    await verifyFeed(base, id, expected, async url => readFileSync(join(feed, url.slice(base.length))));
  } finally { rmSync(work, { recursive: true, force: true }); }
}

if (import.meta.main) {
  process.chdir(root);
  const repo = repository();
  const id = readFileSync('manifest.yaml', 'utf8').match(/^  id: ([\w.-]+)$/m)?.[1];
  assert(id, 'Missing package.id');
  const pages = output('gh', 'api', '--paginate', '--slurp', `repos/${repo}/releases?per_page=100`);
  const expected = packages(repo, id, JSON.parse(pages).flat());
  if (process.env.GITHUB_REF_TYPE === 'tag')
    assert(expected.some(p => p.tag === process.env.GITHUB_REF_NAME), 'New release missing from the feed');
  if (!expected.length) {
    console.log('This fork has no published versions yet.');
  } else if (process.argv[2] === 'build') {
    await build(repo, id, expected);
  } else if (process.argv[2] === 'verify') {
    // Allow the CDN time to converge after an atomic Pages deployment.
    for (let attempt = 1; ; attempt++) {
      try { await verifyFeed(site(repo), id, expected); break; }
      catch (error) {
        if (attempt >= 12) throw error;
        console.warn('Waiting for Pages:', String(error));
        await sleep(15_000);
      }
    }
  } else throw Error('Expected build or verify');
}

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { output, repository, run, sha256 } from './tools.ts';
import { singlePackage } from './package.ts';

export function releaseVersion(tag: string) {
  assert(/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[a-z0-9-]+(?:\.[a-z0-9-]+)*)?$/.test(tag),
    'Expected a normalized v<version> tag');
  return tag.slice(1);
}

export function verifyChecksum(file: string, data: Uint8Array, sums: string) {
  const digest = sha256(data);
  assert.equal(sums.trim().replace('  ./', '  '), digest + '  ' + file, 'Package checksum or filename mismatch');
  return digest;
}

export function releaseArgs(repo: string, tag: string, sha: string, tagSha: string, base: string, artifact: string) {
  const version = releaseVersion(tag);
  assert.match(sha, /^[a-f0-9]{40}$/);
  assert(sha === tagSha && base === sha, 'Tag moved or the tested commit is not on main');
  assert(basename(artifact).endsWith('.' + version + '.nupkg'), 'Tag and package disagree');
  return ['release', 'create', tag, artifact, 'dist/SHA256SUMS', '--repo', repo, '--verify-tag',
    '--generate-notes', ...(version.includes('-') ? ['--prerelease'] : [])];
}

if (import.meta.main) {
  const repo = repository();
  const tag = process.env.GITHUB_REF_NAME!;
  const sha = process.env.GITHUB_SHA!;
  releaseVersion(tag);
  const artifact = singlePackage('dist');
  verifyChecksum(basename(artifact), readFileSync(artifact), readFileSync('dist/SHA256SUMS', 'utf8'));
  const api = (endpoint: string, query: string) => output('gh', 'api', `repos/${repo}/${endpoint}`, '--jq', query);
  const args = releaseArgs(repo, tag, sha, api('commits/' + tag, '.sha'),
    api('compare/' + sha + '...main', '.merge_base_commit.sha'), artifact);
  // Only admins can read the repository setting. The feed checks the actual release's immutable flag.
  if (process.argv[2] === 'publish') run('gh', ...args);
}

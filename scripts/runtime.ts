// The feed writer works on 1.x. Running Recall needs the 2.x connector API.
import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sha256 } from './tools.ts';
import pin from './repoql.lock.json' with { type: 'json' };

export function capabilities(lock: typeof pin, tag: boolean) {
  if (!/^[1-9]\d*\.\d+\.\d+$/.test(lock.version) || !/^[0-9a-f]{64}$/.test(lock['linux-x64']))
    throw Error('Invalid RepoQL runtime pin');
  const compatible = Number(lock.version.split('.')[0]) >= 2;
  if (tag && !compatible) throw Error('A release requires a pinned RepoQL 2.0 or later');
  return compatible;
}

export async function install(lock: typeof pin, dir: string, request = fetch) {
  capabilities(lock, false);
  const response = await request(`https://downloads.repoql.ai/${lock.version}/linux-x64/rql`,
    { signal: AbortSignal.timeout(180_000) });
  if (!response.ok) throw Error(`RepoQL download failed (${response.status})`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (sha256(bytes) !== lock['linux-x64']) throw Error('RepoQL binary digest mismatch');
  const file = join(dir, 'rql');
  writeFileSync(file, bytes, { flag: 'wx', mode: 0o755 });
  return file;
}

if (import.meta.main) {
  const ready = capabilities(pin, process.env.GITHUB_REF_TYPE === 'tag');
  if (process.argv[2] === 'install') {
    const exe = await install(pin, process.env.RUNNER_TEMP!);
    appendFileSync(process.env.GITHUB_ENV!, `RQL=${exe}\n`);
  } else {
    appendFileSync(process.env.GITHUB_OUTPUT!, `ready=${ready}\n`);
    if (!ready) {
      const message = `RepoQL ${pin.version} can publish the feed. Package checks need a 2.x pin. Release tags are blocked.`;
      console.log('::warning::' + message);
      appendFileSync(process.env.GITHUB_STEP_SUMMARY!, message + '\n');
    }
  }
}

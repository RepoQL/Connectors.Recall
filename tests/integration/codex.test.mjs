// RQL=/path/to/rql node --test tests/integration/codex.test.mjs (Node with node:zlib Zstandard support)
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { zstdCompressSync } from 'node:zlib';

test('compacting and reopening a rollout keeps the thread, call numbers and sealed lookup', t => {
  const here = fileURLToPath(new URL('../../', import.meta.url));
  const suite = JSON.parse(readFileSync(join(here, 'suite.codex.json'), 'utf8'));
  const [plain] = suite.generations;
  const dir = mkdtempSync(join(tmpdir(), 'recall-codex-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const day = '2026/11/05';
  for (const folder of ['cold', 'open', 'compressed']) mkdirSync(join(dir, folder, day), { recursive: true });
  const source = join(here, plain.source.codex, day);
  for (const file of readdirSync(source)) {
    const input = readFileSync(join(source, file));
    writeFileSync(join(dir, 'cold', day, file + '.zst'), zstdCompressSync(input));
    // A later session event changes the file but never repeats the already published conversation.
    const resumed = input + JSON.stringify({ timestamp: '2026-11-05T13:59:40Z', type: 'event_msg', payload: { type: 'task_started' } }) + '\n';
    writeFileSync(join(dir, 'open', day, file), resumed);
    writeFileSync(join(dir, 'compressed', day, file + '.zst'), zstdCompressSync(resumed));
  }
  // A corrupt frame and a frame declaring four GiB must leave the other sessions readable.
  writeFileSync(join(dir, 'compressed', day, 'rollout-corrupt.jsonl.zst'), Buffer.from([40, 181, 47, 253]));
  writeFileSync(join(dir, 'compressed', day, 'rollout-large.jsonl.zst'), Buffer.from('28b52ffda0ffffffff', 'hex'));
  const pass = (name, codex) => ({ ...plain, name, source: { codex } });
  suite.generations = [pass('compressed on first read', 'cold'), pass('reopened', 'open'), pass('compressed again', 'compressed')];
  const fixture = join(dir, 'suite.json');
  writeFileSync(fixture, JSON.stringify(suite));
  execFileSync(process.env.RQL ?? 'rql', ['connector', 'test', process.env.RECALL_MODULE ?? join(here, 'connector.ts'), '--fixtures', fixture], { stdio: 'inherit' });
});

// Exercise the actual renderer across a byte split without checking in a multi-megabyte fixture.
// Run with a schema v2 CLI: RQL=/path/to/rql node --test tests/integration/multipart.test.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('passages on both sides of a split link to the file that owns each source', t => {
  const suite = JSON.parse(readFileSync(new URL('../../suite.json', import.meta.url), 'utf8'));
  const [seed] = suite.generations;
  const { rows } = seed;
  const session = Object.values(rows).find(row => row.value.transcript).value;
  const { transcript: id } = session;
  seed.clock = session.ended; // A live session skips summary inference.
  const reply = rows[`turns/${id}/t0002`];
  const text = reply.value.text.repeat(60).slice(0, 4000);
  session.turns = 480; // The turn text alone exceeds the 1,800,000-byte part limit.
  for (let i = 3; i <= session.turns; i++) {
    rows[`turns/${id}/t${String(i).padStart(4, '0')}`] =
      { time: reply.time, value: { ...reply.value, chars: text.length, text } };
  }
  const day = session.started.slice(0, 10);
  const path = `sessions/${day.slice(0, 7)}/${day}-${id.slice(0, 8)}`;
  const base = `${suite.import}/${path}`;
  const paths = {};
  for (const [key, part] of [['t0002', ''], [`t0${session.turns}`, '.part2']]) {
    const file = `passages/${id}/p${key}.md`;
    rows[file] = { time: reply.time, value: { kind: 'reply', at: reply.time, text: rows[`turns/${id}/${key}`].value.text } };
    paths[file] = { contains: [`session: "${base}.rqlobject"`, `[Session](${base}${part}.rqlobject#symbol=${key})`] };
    paths[`${path}${part}.rqlobject`] = { contains: [
      `"key":"${key}"`, `"from":"${key}","kind":"REFERS_TO","to":{"uri":"${suite.import}/${file}"`
    ] };
  }
  const dir = mkdtempSync(join(tmpdir(), 'recall-split-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const fixture = join(dir, 'suite.json');
  const generation = { ...seed, name: 'a reply on each side of a split', expect: { paths } };
  writeFileSync(fixture, JSON.stringify({ ...suite, generations: [generation] }));
  const connector = process.env.RECALL_MODULE ?? fileURLToPath(new URL('../../connector.ts', import.meta.url));
  execFileSync(process.env.RQL ?? 'rql', ['connector', 'test', connector, '--fixtures', fixture], { stdio: 'inherit' });
});

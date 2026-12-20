// Run with RQL=/path/to/rql node --test tests/integration/retention.test.mjs.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('first import past 90 days keeps the exchange and project files, without the tool log', t => {
  const here = fileURLToPath(new URL('../../', import.meta.url));
  const suite = JSON.parse(readFileSync(join(here, 'suite.codex.json')));
  const [plain, aged] = suite.generations;
  const id = '019a5f2e-7c1d-7000-8000-00000000000a';
  const dir = mkdtempSync(join(tmpdir(), 'recall-expiry-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const day = '2026/11/05';
  const source = join(here, plain.source.codex, day);
  const name = readdirSync(source).find(file => file.endsWith(id + '.jsonl'));
  const lines = readFileSync(join(source, name), 'utf8').trim().split('\n').map(JSON.parse);
  const call = lines.find(line => line.payload.name === 'exec_command');
  // The two files appeared together in the Codex investigation into how grep should read an indexed document.
  // They sit inside a JavaScript wrapper, beyond the preview. A later command mentions a worktree copy and an outsider.
  const wrapper = ' '.repeat(700) + 'text(await tools.exec_command({cmd:"sed -n \'1,99p\' src/DocxParser.cs; cat src/ParseResult.cs; cd src && cat Followup.cs; cd ../../other && cat Outside.cs"}))';
  call.payload = { type: 'custom_tool_call', name: 'exec', call_id: call.payload.call_id, input: wrapper };
  // RepoQL addresses start at the project root even when the turn is in a subdirectory.
  // The command's explicit workdir makes its relative shell operand ambiguous to Recall.
  const context = lines.find(line => line.type === 'turn_context');
  const read = 'text(await tools.mcp__repoql__read({uriGlob:"src/Parser.cs#symbol=Parse;file:///src/Reader.cs;!src/Skip.cs;src/*.cs;github://repo/Foreign.cs;../Outside.cs => structure"}))';
  const command = 'text(await tools.exec_command({cmd:"cat Ambiguous.cs",workdir:"src"}))';
  lines.splice(lines.indexOf(call) + 1, 0,
    { ...context, payload: { ...context.payload, cwd: context.payload.cwd + '/nested' } },
    { ...call, payload: { ...call.payload, call_id: 'wrapped-read', input: read + '\n' + command } });
  const direct = lines.find(line => line.payload.call_id === 'b');
  direct.payload.arguments = JSON.stringify({ uriGlob: 'file:///Retry.cs;src/Direct.cs' });
  lines.splice(lines.indexOf(direct) + 1, 0, context);
  // A patch can name an extensionless file without a ./ prefix.
  const patch = lines.find(line => line.payload.name === 'apply_patch');
  patch.payload.input = patch.payload.input.replace('*** End Patch', '*** Add File: Makefile\n+all:\n*** End Patch');
  const later = lines.find(line => line.payload.call_id === 'd');
  later.payload.arguments = JSON.stringify({ cmd: 'cat .claude/worktrees/topic/src/DocxParser.cs ./src/../src/Next.cs ./Dockerfile ../other/src/Outside.cs ./src/* ./ .claude/worktrees/topic/' });
  const target = join(dir, 'old', day);
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, name), lines.map(line => JSON.stringify(line)).join('\n') + '\n');
  const expect = {
    views: {
      recall_calls: { rows: 0 },
      "recall_sessions_touching('[src/Reader.cs,src/DocxParser.cs]')": {
        rows: 1, contains: [{ matched_count: 2, read_paths: [], edit_paths: [] }]
      },
      "recall_experience('', '[src/Parser.cs]')": { rows: 1 },
      "recall_experience('', '[src/Reader.cs]')": { rows: 1 },
      "recall_experience('', '[src/Direct.cs]')": { rows: 1 },
      "recall_experience('', '[Dockerfile,Makefile]')": {
        rows: 1, contains: [{ turn: 't0001', shared_paths: ['Dockerfile', 'Makefile'] }]
      },
      recall_turns: { contains: [
        { turn: 't0001', speaker: 'person', text: 'Which test is failing?', content: 'gone' },
        { turn: 't0002', speaker: 'agent', content: 'gone' }
      ] }
    },
    paths: {
      ['sessions/2026-11/2026-11-05-' + id + '.rqlobject']: {
        contains: ['"paths":["src/DocxParser.cs","src/ParseResult.cs","src/Followup.cs","src/Parser.cs","src/Reader.cs","Retry.cs","src/Direct.cs","Makefile","src/Next.cs","Dockerfile"]']
      },
      ['passages/' + id + '/pt0002.md']: { contains: ['The retry test passes now.', '#symbol=t0002'] },
      ['passages/' + id + '/pk0001.md']: { absent: true }
    },
    collections: { content: 0, calls: 0, attachments: 0 }
  };
  const fixture = join(dir, 'suite.json');
  const recent = {
    ...plain, name: 'wrapped calls before expiry', source: { codex: 'old' },
    expect: { views: {
      "recall_touching('**/DocxParser.cs')": { contains: [{ tool: 'exec', path: '/Users/alex/src/acme-api/src/DocxParser.cs' }] },
      "recall_sessions_touching('[src/Reader.cs,src/DocxParser.cs,Makefile]')": {
        rows: 1, contains: [{
          matched_count: 3, requested_count: 3,
          matched_paths: ['Makefile', 'src/DocxParser.cs', 'src/Reader.cs'],
          read_paths: ['src/Reader.cs'], edit_paths: ['Makefile']
        }]
      },
      "recall_sessions_touching('[Ambiguous.cs,src/Skip.cs,Outside.cs,Foreign.cs]')": { rows: 0 },
      "recall_sessions_touching('[]')": { rows: 0 }
    } }
  };
  const generation = { ...aged, name: 'old on first read', source: { codex: 'old' }, expect };
  writeFileSync(fixture, JSON.stringify({ ...suite, generations: [generation] }));
  const cli = process.env.RQL ?? 'rql';
  const module = process.env.RECALL_MODULE ?? join(here, 'connector.ts');
  execFileSync(cli, ['connector', 'test', module, '--fixtures', fixture], { stdio: 'inherit' });
  writeFileSync(fixture, JSON.stringify({ ...suite, generations: [recent] }));
  execFileSync(cli, ['connector', 'test', module, '--fixtures', fixture], { stdio: 'inherit' });
});

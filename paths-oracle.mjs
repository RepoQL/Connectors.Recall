// Checks the connector's reading of the files a shell command names against the real commands: grep, rg, sed, awk and jq.
// Usage: node paths-oracle.mjs [<connector.ts>]
// Each case runs in /bin/sh, in a scratch folder that holds exactly the files the reading should name. The reading is right
// when it names those files, the command reports no missing file with all of them there, and it reports one each time a
// named file is taken away. One case is made for every option listed below, in each form the option can be written, beside
// cases written by hand. The list is this file's own and not the connector's table, so an option taken out of the table
// still has its cases here. A case only GNU's command reads so is run where the command is GNU's, and a case only BSD's
// reads so where it is BSD's; on the other kind of machine its reading alone is checked, and it is counted apart. `git grep` is not run: it reports no missing path.
// jq takes an option's word only as the next word, so its options are run in that form alone.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const connector = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), 'connector.ts');
const text = readFileSync(connector, 'utf8').replace(/\r\n/g, '\n');
const cut = (from, to) => { const a = text.indexOf(from), b = text.indexOf(to, a); if (a < 0 || b < 0) throw new Error(`not found: ${from}`); return text.slice(a, b); };
const work = mkdtempSync(join(tmpdir(), 'paths-oracle-'));
writeFileSync(join(work, 'scan.ts'), [
  cut('const SEARCH = new Set', '/** Whether every absolute path a command names'), cut('// The most paths a call keeps', 'const sameRepo'),
  cut('/**\n * A shell command with each here-document', '/** A path made absolute from a folder'), cut('/** A path made absolute from a folder', 'class BranchMap'),
  cut("/** A command's steps after each `cd`", 'const slugOf'),
].join('\n') + '\nexport { shellPaths };\n');
const { shellPaths } = await import(pathToFileURL(join(work, 'scan.ts')).href);

// Every option that takes a word of its own, by what the word is. `gnu` holds the options only GNU's command has or takes a
// separate word for; BSD's grep reads `--context 2` as the option and then a pattern, and BSD's sed has no long option.
const list = names => names.split(' ').filter(Boolean);
const OPTIONS = {
  grep: { script: '-e --regexp', from: '-f --file', gnu: '--context',
    value: '-m --max-count -A --after-context -B --before-context -C --context -d --directories -D --devices --include --exclude --exclude-dir --label --binary-files' },
  rg: { script: '-e --regexp', from: '-f --file',
    value: '-m --max-count -A --after-context -B --before-context -C --context -g --glob --iglob -t --type -T --type-not --type-add --type-clear -r --replace -j --threads -M --max-columns -d --max-depth --max-filesize -E --encoding --color --colors --sort --sortr --pre --pre-glob --engine --context-separator --field-context-separator --field-match-separator --path-separator --dfa-size-limit --regex-size-limit' },
  sed: { script: '-e --expression', from: '-f --file', value: '-l --line-length', gnu: '--expression --file -l --line-length' },
  awk: { script: '', from: '-f --file', value: '-v --assign -F --field-separator', gnu: '--file --assign --field-separator' },
  jq: { script: '', from: '-f --from-file', value: '--indent -L', pair: '--arg --argjson', named: '--slurpfile --rawfile', rest: '--args --jsonargs' },
};
const isGnu = Object.fromEntries(['grep', 'sed', 'awk'].map(verb => [verb, /GNU/.test(spawnSync('/bin/sh', ['-c', `${verb} --version`], { encoding: 'utf8' }).stdout) && !/BSD/.test(spawnSync('/bin/sh', ['-c', `${verb} --version`], { encoding: 'utf8' }).stdout)]));

// A value each option accepts. Any other option is given `1`.
const VALUES = { '-d': { grep: 'read', rg: '1' }, '--directories': 'read', '-D': 'read', '--devices': 'read', '--include': '*.txt', '--exclude': '*.md', '--exclude-dir': 'none',
  '--label': 'in', '--binary-files': 'text', '-g': '*.txt', '--glob': '*.txt', '--iglob': '*.txt', '-t': 'txt', '--type': 'txt', '-T': 'md', '--type-not': 'md',
  '--type-add': 'zz:*.zz', '--type-clear': 'md', '-r': 'x', '--replace': 'x', '-E': 'utf-8', '--encoding': 'utf-8', '--color': 'never', '--colors': 'match:fg:red',
  '--sort': 'path', '--sortr': 'path', '--pre': 'cat', '--pre-glob': '*.zz', '--engine': 'default', '--context-separator': '--', '--field-context-separator': '-',
  '--field-match-separator': ':', '--path-separator': '/', '--dfa-size-limit': '1G', '--regex-size-limit': '1G', '--max-filesize': '1G', '-v': 'a=1', '--assign': 'a=1',
  '-F': ',', '--field-separator': ',', '-L': '.' };
const SCRIPT = { grep: "'Quill.Open'", rg: "'Quill.Open'", sed: "'/Quill.Open/p'", awk: "'/Quill.Open/'", jq: "'.'" };
const HELD = { sed: 'held.sed', awk: 'held.awk', jq: 'held.jq', grep: 'held.txt', rg: 'held.txt' };
const DATA = verb => verb === 'jq' ? 'data.json' : 'data.txt';
const valueOf = (verb, option) => { const value = VALUES[option]; return typeof value === 'object' ? value[verb] : value ?? '1'; };
/** An option with its word, as the next word and, for a long option, after `=`; a short one also with the word attached. */
const forms = (verb, option, word) => verb === 'jq' ? [`${option} ${word}`] : option.startsWith('--') ? [`${option} ${word}`, `${option}=${word}`] : [`${option} ${word}`, `${option}${word}`];

// Each case: the command, the files it reads, and the one dialect that reads it so, when only one does.
const cases = [];
for (const [verb, takes] of Object.entries(OPTIONS)) {
  const want = [DATA(verb)], gnu = option => list(takes.gnu ?? '').includes(option);
  // An option GNU reads with a separate word is written with one: attached to a long option, the word is read alike by both.
  const written = (option, word) => forms(verb, option, word).filter(form => !gnu(option) || !form.includes('=') || option !== '--context');
  for (const option of list(takes.script)) for (const form of written(option, SCRIPT[verb])) cases.push([`${verb} ${form} ${DATA(verb)}`, want, gnu(option) && 'gnu']);
  for (const option of list(takes.from)) for (const form of written(option, HELD[verb])) cases.push([`${verb} ${form} ${DATA(verb)}`, [HELD[verb], DATA(verb)], gnu(option) && 'gnu']);
  for (const option of list(takes.value)) for (const form of written(option, `'${valueOf(verb, option)}'`)) cases.push([`${verb} ${form} ${SCRIPT[verb]} ${DATA(verb)}`, want, gnu(option) && 'gnu']);
  for (const option of list(takes.pair ?? '')) cases.push([`${verb} ${option} name ${option === '--argjson' ? `'"value.x"'` : 'value.x'} ${SCRIPT[verb]} ${DATA(verb)}`, want, false]);
  for (const option of list(takes.named ?? '')) cases.push([`${verb} ${option} name side.json ${SCRIPT[verb]} ${DATA(verb)}`, ['side.json', DATA(verb)], false]);
  for (const option of list(takes.rest ?? '')) cases.push([`${verb} -n ${SCRIPT[verb]} ${option} value.x other.y`, [], false]);
}
cases.push(
  ["grep 'Quill.Open' data.txt", ['data.txt']], ["grep -rne 'Quill.Open' data.txt", ['data.txt']], ["grep --color 'Quill.Open' data.txt", ['data.txt']],
  ["grep --color=always 'Quill.Open' data.txt", ['data.txt']], ["grep -F -- '--x.y' data.txt", ['data.txt']], ["grep -e a.b -e c.d data.txt", ['data.txt']],
  ["grep -n -C2 'Quill.Open' data.txt other.txt", ['data.txt', 'other.txt']], ["cat data.txt | grep Quill.Open", ['data.txt']],
  ["rg Quill.Open data.txt", ['data.txt']], ["rg -tcs -n Quill.Open data.txt", ['data.txt']], ["rg --color never -A 3 -B2 Quill.Open data.txt", ['data.txt']],
  ["sed -n '/Quill.Open/p' data.txt", ['data.txt']], ["sed -ne '/Quill.Open/p' data.txt", ['data.txt']], ["sed -n 1,40p data.txt", ['data.txt']],
  ["sed -E -e 's/a.b/c.d/' -e '/x.y/d' data.txt", ['data.txt']],
  ["jq '.value.x' data.json", ['data.json']], ["jq -r --arg name hello.x '.' data.json", ['data.json']], ["jq -c . data.json other.json", ['data.json', 'other.json']],
  ["awk -F. '{print $1.x}' data.txt", ['data.txt']], ["awk '/a.b/ {print}' data.txt other.txt", ['data.txt', 'other.txt']],
  // BSD's readings of the options GNU reads otherwise: the option takes no word, so the next word is the pattern or script.
  ["grep --context 'Quill.Open' data.txt", ['data.txt'], 'bsd'], ["sed -l -n '/Quill.Open/p' data.txt", ['data.txt'], 'bsd'],
  // GNU's count option at the end of a cluster of letters takes the number after it.
  ["sed -nl 80 '/Quill.Open/p' data.txt", ['data.txt'], 'gnu'],
);

const UNKNOWN = /(?:illegal|unknown|unrecognized|invalid) option/i;
const MISSING = /No such file or directory|os error 2|Could not open|can't open|cannot open/i;
const BODY = { '.sed': 'p\n', '.awk': '/Quill.Open/\n', '.jq': '.\n', '.json': '"Quill.Open"\n' };
let wrong = 0, absent = 0, elsewhere = 0;
for (const [command, want, dialect] of cases) {
  const verb = command.split(' ')[0];
  const folder = mkdtempSync(join(work, 'case-'));
  const said = shellPaths(command, folder).map(path => path.startsWith(`${folder}/`) ? path.slice(folder.length + 1) : path);
  const faults = [];
  if (JSON.stringify(said) !== JSON.stringify(want)) faults.push(`read ${JSON.stringify(said)}, expected ${JSON.stringify(want)}`);
  const run = without => {
    const at = mkdtempSync(join(work, 'run-'));
    for (const path of want) if (path !== without) { mkdirSync(dirname(join(at, path)), { recursive: true }); writeFileSync(join(at, path), BODY[path.slice(path.lastIndexOf('.'))] ?? 'Quill.Open\n'); }
    return spawnSync('/bin/sh', ['-c', command], { cwd: at, encoding: 'utf8', timeout: 10_000, input: '"Quill.Open"\n' }).stderr;
  };
  // A reading only one dialect has is run only by that dialect's command.
  if (dialect && dialect !== (isGnu[verb] ? 'gnu' : 'bsd')) { elsewhere++; if (faults.length) { wrong++; console.log(`${command}\n  ${faults.join('\n  ')}`); } continue; }
  const whole = run(null);
  if (UNKNOWN.test(whole) && !faults.length) { absent++; continue; }
  if (MISSING.test(whole)) faults.push(`with every expected file there, the command still missed one: ${whole.trim().split('\n')[0]}`);
  for (const path of want) if (!MISSING.test(run(path))) faults.push(`the command did not miss ${path} when it was taken away`);
  if (faults.length) { wrong++; console.log(`${command}\n  ${faults.join('\n  ')}`); }
}
console.log(`${cases.length} commands: ${wrong} where the reading is wrong or differs from the real command, ${elsewhere} read but not run because they need the other dialect's command, ${absent} not run because this machine's command has no such option`);
rmSync(work, { recursive: true, force: true });
process.exitCode = wrong ? 1 : 0;

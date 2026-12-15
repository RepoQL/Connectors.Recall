// Compares the connector's shell scan with real shells: which `gh` commands does each say a command line runs?
// Usage: node shell-oracle.mjs [<connector.ts> ...]. With no argument it reads the connector beside it. Run it after any
// change to `withoutHeredocs`, `commandsOf` or `shellKind`: the suite states what recall expects, and this states what a shell does.
// A line where bash and zsh disagree is marked, and the first connector should then agree with one of them.
// Each case runs in /bin/bash and zsh with `gh` replaced by a stub that records its arguments. No case writes a file
// outside its own temporary folder, and no case names a real path.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, chmodSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const work = mkdtempSync(join(tmpdir(), 'oracle-'));
const bin = join(work, 'bin');
execFileSync('mkdir', ['-p', bin]);
const log = join(work, 'gh.log');
writeFileSync(join(bin, 'gh'), `#!/bin/sh\nprintf '%s\\n' "$*" >> "${log}"\n`);
chmodSync(join(bin, 'gh'), 0o755);

async function scanOf(connector, name) {
  const text = readFileSync(connector, 'utf8').replace(/\r\n/g, '\n');
  const from = text.indexOf('/**\n * A shell command with each here-document');
  const start = from >= 0 ? from : text.indexOf('/** A shell command\'s simple commands');
  const stop = text.indexOf('/** A path made absolute from a folder');
  if (start < 0 || stop < 0) throw new Error(`${connector}: the scan was not found`);
  const kinds = text.slice(text.indexOf('const SEARCH = new Set'), text.indexOf('/** Whether every absolute path a command names'));
  const file = join(work, `${name}.ts`);
  writeFileSync(file, `${kinds}\n${text.slice(start, stop)}\nexport { commandsOf, shellKind };\n`);
  return import(pathToFileURL(file).href);
}

function shellSays(shell, command) {
  if (existsSync(log)) rmSync(log);
  const run = spawnSync(shell, ['-c', command], { cwd: work, env: { PATH: `${bin}:/usr/bin:/bin`, HOME: work }, stdio: 'ignore', timeout: 10_000 });
  if (run.error) throw run.error;
  return existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean) : [];
}

const cases = [
  ["quoted word", "cat <<'EOF'\ngh pr merge 7\nEOF"],
  ["continuation between << and a quoted word", "cat <<\\\n'EOF'\ngh pr merge 177\nEOF"],
  ["continued body line ends in the word", "cat <<EOF\ncontinued\\\nEOF\ngh pr merge 178\nEOF"],
  ["backslash kept in a double-quoted word", "cat <<\"A\\B\"\nbody\nA\\B\ngh pr comment 79 --body ok"],
  ["quoted word: a body line's backslash joins nothing", "cat <<'EOF'\ncontinued\\\nEOF\ngh pr merge 1"],
  ["two backslashes at a body line's end join nothing", "cat <<EOF\na\\\\\nEOF\ngh pr merge 2"],
  ["three backslashes at a body line's end join", "cat <<EOF\na\\\\\\\nEOF\ngh pr merge 3\nEOF"],
  ["continuation inside the word", "cat <<E\\\nOF\nbody\nEOF\ngh pr merge 4"],
  ["backslash-quoted word", "cat <<\\EOF\ngh pr merge 92 \\\nEOF\ngh pr merge 5"],
  ["continuation between the two <", "cat <\\\n<EOF\ngh pr merge 6\nEOF"],
  ["continuation after <<-", "cat <<-\\\n\tEOF\n\tgh pr merge 60\n\tEOF\ngh pr merge 61"],
  ["the opening line continues", "cat <<EOF \\\n | cat\ngh pr merge 8\nEOF\ngh pr merge 9"],
  ["continuation in double quotes", "echo \"a \\\n b\" ; gh pr merge 10"],
  ["single quotes keep a backslash and <<", "echo 'a \\\n<<EOF' ; gh pr merge 11"],
  ["a shift in arithmetic", "echo $((1<<2)); gh pr merge 12"],
  ["escaped quote in a double-quoted word", "cat <<\"E\\\"F\"\nbody\nE\"F\ngh pr merge 13"],
  ["escaped dollar in a double-quoted word", "cat <<\"E\\$F\"\nbody\nE$F\ngh pr merge 14"],
  ["escaped backslash in a double-quoted word", "cat <<\"E\\\\F\"\nbody\nE\\F\ngh pr merge 15"],
  ["a body line that starts with a backslash", "cat <<EOF\n\\EOF\ngh pr merge 16\nEOF\ngh pr merge 17"],
  ["<<- with a continued line", "cat <<-EOF\n\tx\\\n\tEOF\n\tEOF\ngh pr merge 18"],
  ["a command after the word on its line", "cat <<EOF; gh pr merge 19\nbody\nEOF\ngh pr merge 20"],
  ["inside a substitution", "x=$(cat <<EOF\ninner\nEOF\n); gh pr merge 21"],
  ["piped", "cat <<'EOF' | grep -c x\ngh pr merge 22\nEOF"],
  ["space before the word", "cat << EOF\ngh pr merge 23\nEOF"],
  ["continuation after the word", "cat <<EOF\\\n\ngh pr merge 24\nEOF"],
  ["here-string", "cat <<< \"gh pr merge 25\"; gh pr merge 26"],
  ["a substitution in the body", "cat <<EOF\n$(echo hi)\nEOF\ngh pr merge 27"],
  ["<< in a comment", "# see <<EOF for the form\ngh pr merge 28"],
  ["a command after ; in a comment", "echo ok # then; gh pr merge 29\ngh pr merge 30"],
  ["# inside a word is no comment", "echo a#b; gh pr merge 31"],
  ["a comment's backslash joins nothing", "# note \\\ngh pr merge 32"],
  ["a comment on the opening line", "cat <<EOF # the body follows\ngh pr merge 33\nEOF\ngh pr merge 34"],
  ["# in a body is text", "cat <<EOF\n# EOF\ngh pr merge 35\nEOF\ngh pr merge 36"],
  ["two bodies on one line", "cat <<A; cat <<'B'\none\nA\ntwo\nB\ngh pr ready 5"],
  ["<<- with tabs", "cat <<-EOF\n\tIt's tabbed.\n\tEOF\ngh pr comment 4 --body ok"],
  ["in double quotes within a substitution", "echo \"$(cat <<'EOF'\nIt's \"quoted\n\nEOF\n)\" && gh pr merge 8 --squash"],
  ["word after a continuation and a space", "cat << \\\nEOF\ngh pr merge 37\nEOF\ngh pr merge 38"],
  ["an unterminated body", "cat <<EOF\ngh pr merge 39"],
  ["escaped # is no comment", "echo \\# ; gh pr merge 40"],
  ["$# is no comment", "echo $# ; gh pr merge 41"],
  ["a comment after a continuation", "echo a \\\n# c; gh pr merge 42\ngh pr merge 43"],
  ["# after a continuation inside a word", "echo a\\\n#b; gh pr merge 44"],
  ["an apostrophe in a comment", "# don't merge yet\ngh pr merge 45"],
  ["arithmetic command with a shift", "(( x = 1 << 2 )); gh pr merge 46"],
  ["# in a parameter expansion", "x=abc; echo ${x#a} ${#x}; gh pr merge 47"],
  ["an empty quoted word", "cat <<''\ngh pr merge 48\n\ngh pr merge 49"],
  ["ANSI-C quotes with an escaped quote", "echo $'it\\'s' ; gh pr merge 50"],
  ["a comment inside a substitution", "x=$(echo a # b; gh pr merge 51\n); gh pr merge 52"],
  ["a word that starts with a dollar", "cat <<$EOF\ngh pr merge 53\n$EOF\ngh pr merge 54"],
  ["a body after a multi-line quoted argument", "cat <<EOF \"a\nb\" 2>/dev/null\ngh pr merge 55\nEOF\ngh pr merge 56"],
  ["a continuation inside a double-quoted word", "cat <<\"E\\\nOF\"\ngh pr merge 57\nEOF\ngh pr merge 58"],
  ["a file descriptor before <<", "cat 0<<EOF\ngh pr merge 59\nEOF\ngh pr merge 62"],
  ["ANSI-C quotes then a body", "echo $'don\\'t' <<EOF\ngh pr merge 65\nEOF\ngh pr merge 66"],
  ["ANSI-C quotes holding a double quote", "echo $'a\"b' ; gh pr merge 67"],
  ["a dollar in double quotes before a single quote", "echo \"$'x\\'y'\" 'z' ; gh pr merge 68"],
  ["# after a quoted space is no comment", "echo \\ #x; gh pr merge 69"],
  ["a quoted dollar before a single quote", "echo \\$'a\\' ; gh pr merge 70"],
  ["a double-quoted dollar before a single quote", "echo \"$\"'a\\' ; gh pr merge 71"],
  ["a quoted dollar then a word with a string", "echo \\$ $'b\\'c' ; gh pr merge 72"],
  ["a CRLF here-document", "cat <<EOF\r\nhello\r\nEOF\r\ngh pr comment 8 --body ok"],
  ["a $'…' word", "cat <<$'EOF'\ngh pr merge 91\nEOF\ngh pr comment 8 --body ok"],
  ["a printed merge before a tab delimiter", "cat <<$'END\\tHERE'\nENDtHERE\ngh pr merge 177\nEND\tHERE"],
  ["a comment after a tab delimiter", "cat <<$'END\\tHERE'\nhello\nEND\tHERE\ngh pr comment 8 --body ok"],
  ["multiline output filename", "cat <<OUTER > \"$(\n  printf %s out.txt\n)\"\ntext\nOUTER\ngh pr comment 8 --body ok"],
  ["a body opened inside a multiline substitution", "x=$(cat <<IN\ngh pr merge 80\nIN\necho y\n); cat <<OUT\ngh pr merge 81\nOUT\ngh pr merge 82"],
  ["an outer body after an inner one", "cat <<OUT > \"$(cat <<IN\nf.txt\nIN\n)\"\ngh pr merge 83\nOUT\ngh pr merge 84"],
  ["an octal and a hex escape in the word", "cat <<$'A\\x42\\103'\ngh pr merge 85\nABC\ngh pr merge 86"],
  ["a pipeline into a subshell", "cat <<'EOF' | (\ngh pr merge 177\nEOF\ncat\n)\ngh pr comment 8 --body ok"],
  ["uppercase Unicode escape", "cat <<$'END\\U00000041'\nhello\nENDA\ngh pr comment 8 --body ok"],
  ["line count inside arithmetic", "n=$((1 + $(wc -l <<'EOF'\ngh pr merge 178\nEOF\n)))\nprintf '%s\\n' \"$n\"\ngh pr comment 8 --body ok"],
  ["a body opened inside a group", "(cat <<EOF\ngh pr merge 87\nEOF\n); gh pr merge 88"],
  ["a group inside a substitution", "x=$( (cat <<EOF\ngh pr merge 89\nEOF\n) ); gh pr merge 90"],
  ["out-of-range Unicode delimiter", "cat <<$'END\\U00110000'\nhello"],
  ["multiline arithmetic filename", "cat <<'EOF' > \"out$((\n  1 + 2\n))\"\nhello\nEOF\ngh pr comment 8 --body ok"],
  ["literal default value", "unset value; printf '%s\\n' ${value:-<<EOF}\ngh pr comment 8 --body ok"],
  ["a substitution inside a default value", "printf '%s\\n' ${value:-$(cat <<EOF\ngh pr merge 93\nEOF\n)}\ngh pr merge 94"],
  ["literal parenthesis in replacement text", "url='a%28b'; url=${url//%28/(}\ncat <<'BODY'\ngh pr merge 177\nBODY\ngh pr comment 8 --body ok"],
  ["a closing parenthesis in replacement text", "url='a%29b'; url=${url//%29/)}\ncat <<'BODY'\ngh pr merge 95\nBODY\ngh pr merge 96"],
  ["a heredoc in a loop body", "for i in 1; do cat <<EOF\ngh pr merge 63\nEOF\ndone; gh pr merge 64"],
];

const connectors = process.argv.slice(2);
if (!connectors.length) connectors.push(join(dirname(fileURLToPath(import.meta.url)), 'connector.ts'));
const scans = [];
for (const [index, path] of connectors.entries()) scans.push({ path, ...(await scanOf(path, `scan${index}`)) });
let wrong = 0;
for (const [name, command] of cases) {
  const bash = shellSays('/bin/bash', command), zsh = shellSays('/bin/zsh', command);
  const line = [`${bash.join(' | ') === zsh.join(' | ') ? '' : `SHELLS DIFFER zsh=[${zsh.join(' | ')}] `}bash=[${bash.join(' | ')}]`];
  for (const [index, scan] of scans.entries()) {
    let said;
    try { said = scan.commandsOf(command).filter(words => words[0] === 'gh').map(words => words.slice(1).join(' ')); }
    catch (error) { said = [`threw ${error.message}`]; }
    const same = said.join(' | ') === bash.join(' | ');
    if (!same && index === 0) wrong++;
    line.push(`scan${index}=${same ? 'same' : `[${said.join(' | ')}] DIFFERS`}`);
  }
  console.log(`${name}: ${line.join(' ')}`);
}
console.log(`${cases.length} cases, ${wrong} where the first connector differs from bash`);
if (scans[0]?.shellKind) {
  for (const command of ["rg -F 'use << here' README.md", "cat README.md\ncat <<EOF\nx\nEOF", "cat > notes.md <<'EOF'\nSee.\nEOF", "wc -c <<< \"x\"", "cd /x && cat f", "cd /x; git log -1", "(cat f)", "cat <<EOF\nx\nEOF", "cat f # <<EOF", "grep -F -f - README.md <<'P'\nneedle\nP", "cat README.md <<EOF\nx\nEOF", "head -n 5 <<EOF\nx\nEOF", "grep needle <<EOF\nx\nEOF", "grep -e needle README.md <<< x", "cat 2>&1 <<EOF\nx\nEOF", "grep --file=- README.md <<'P'\nneedle\nP", "grep -Ff- README.md <<'P'\nneedle\nP", "sed 's/notes/doc/' <<'EOF'\nSee the notes.\nEOF", "git log -1 --stdin <<'R'\nHEAD\nR", "grep -F -- '--file=-' <<'EOF'\nx\nEOF", "grep -F -f - -- README.md <<'P'\nx\nP", "grep -F -- ${pattern:-<<MARK} README.md", "cat $((1<<2)).txt"])
    console.log(`shellKind ${JSON.stringify(command)} -> ${scans.map(scan => JSON.stringify(scan.shellKind(command))).join(' / ')}`);
}
rmSync(work, { recursive: true, force: true });

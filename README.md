# Recall for RepoQL

You open a file and see two ways to represent the same data. Removing one looks easy. Someone else tried it six months ago. What made them put it back?

Recall lets your agent find the conversation by the file in front of you. Read the proposal, the objection and what happened next, even if the original conversation was in a different coding agent. Recall imports **Claude Code, Codex and pi** sessions into [RepoQL](https://github.com/RepoQL/RepoQL).

```sql
SELECT situation, text, uri, context_uris
FROM recall_experience('Why keep two representations?', ['src/Parser.cs'])
LIMIT 3;
```

Try a path from your own project. Use `''` for the question if the path is all you have. Follow `context_uris` in order and check whether the reason still holds. [More ways to ask](help/asking.md) include tracing a pull request and finding the fix for a recurring error.

## Install the preview

**Requires a RepoQL 2.0 build with connector Parquet support.** The 1.7.27 CLI rejects the lookup queries. This preview is for people with a compatible build.

**Before granting access**, choose just the session folders you need. Recall reads unredacted conversations. A folder can cover several projects even though the import selects one. Raw tool details expire after 90 days. Quoted secrets can remain in replies indefinitely. RepoQL can send selected text to model services for inference and indexing under your configuration. [See what stays](#what-it-keeps) and [review the permissions](#what-it-asks-for).

Download [RepoQL.Connectors.Recall.1.0.0-preview.1.nupkg](https://github.com/RepoQL/Connectors.Recall/releases/download/v1.0.0-preview.1/RepoQL.Connectors.Recall.1.0.0-preview.1.nupkg) and run the following from the download directory.

```sh
rql connector install ./RepoQL.Connectors.Recall.1.0.0-preview.1.nupkg
```

Review the [session startup text](help/recall.concept.md) alongside the folder grants. Then open your project directory and run the matching [import command](#importing-it). For example, in a macOS or Linux shell at your project root, import Codex sessions with `rql import "recall://codex$PWD"`.

## What it reads

An import reads one harness, named by its URI: `recall://claude/<path>`, `recall://codex/<path>` or `recall://pi/<path>`. The `recall_` views cover every import.

- **Claude Code.** The transcripts it writes under its projects folder, `~/.claude/projects` by default: the folder of the project an import names, and the folder of each of that project's worktrees under `.claude/worktrees/`. Each session's transcript and each subagent's transcript is read. A Windows project is named from its drive, so `recall://claude/C:/src/acme` reads the folder Claude Code names `C--src-acme`.
- **Codex.** Grant the sessions directory, normally `~/.codex/sessions`. Recall checks the opening `session_meta.cwd` of each `YYYY/MM/DD/rollout-*.jsonl` or `.jsonl.zst` file. It keeps threads opened in the project or its subdirectories. Set the root to the sessions directory under your own Codex home if it differs. A worktree outside the project needs its own import. The separate archive directory and cloud-only chats are outside this source.
- **pi.** The session files it writes under `~/.pi/agent/sessions` by default: each `.jsonl` file in a folder named for the project or starting with its name, whose header's `cwd` is the project or a folder under it. Every branch of a file is kept, in the order it was written. A Windows project is named from its drive, so `recall://pi/C:/src/acme` reads the sessions of `C:\src\acme`. The drive letter may be written in either case, in the import and in the folder pi wrote. A fork keeps none of the entries it copied from its parent, and names its parent, whichever of the two files is read first. Two files that hold the same session id are two sessions: the first file read keeps the id as its key, and each later one takes the id with `@2`, `@3` and on, for good. Two ids that differ only in letter case, such as `Daily` and `daily`, would name one file, so the later one takes a number too. A pi session's files are named by that whole key, with each `.` written `~`.

Recall reads these folders without writing to them.

### Codex threads

Codex repeats messages in UI events. Recall reads the exchange from response items, pairs tool outputs by call ID and keeps the final reply and any plaintext compaction handoff searchable. When a fork inherits history, the first message addressed to the child starts its work. Child assignments are briefs. Automatic approval reviews, injected setup, developer instructions, encrypted reasoning and copies of history in compaction records stay out of the conversation.

A Codex thread uses its full UUID because several threads can start with the same eight characters. A second rollout file with that UUID gets a separate key ending in `@2`, then `@3` and so on. Compression or reopening at the same path preserves the key. The connector decodes a single dictionary-free Zstandard frame with a declared size up to 128 MiB. It reports files it cannot decode in `overview.md`.

## What it keeps

**Long term**, Recall keeps the following material.

- Both speakers' turns, up to 4,000 characters each, and the final text block of a reply as searchable Markdown under `passages/`, up to 16,000 characters. Longer text keeps both ends.
- Project paths mentioned by tools, up to 24 paths or 2,048 bytes per turn. A mention alone tells you little about whether the agent read or changed a file.
- Session facts, summaries, decisions, work and pull request history, concept hints and any questions generated under `situations/`.

**For 90 days**, Recall also keeps the raw detail the harness made available. Messages, tool inputs and outputs, attachment bodies and images go into Zstandard-compressed Parquet files under `lookups/sessions/` and `lookups/attachments/`. Calls, reports, compaction notes and their searchable files expire with the detail. The daily pass removes expired parts and releases an attachment body when its last reference goes away.

**The retained conversation is unredacted.** Code, secrets and tool results quoted in a reply can survive the raw data. Treat the import as sensitive for its entire lifetime.

An upgrade rereads available transcripts once to recover older exchanges and paths. It reuses existing raw rows and summaries. A reply already removed from both Recall and its original transcript cannot be recovered.

## What it leaves out

- API request lines, which restate messages already kept.
- Thinking signatures, which are not text.
- An exact repeat of a state line, such as a title written again.

Recall redacts nothing. A lookup holds what the session held, so a credential a session typed or printed is in the import. Recall leaves tool output, thinking and attachments out of the summary prompt. RepoQL indexes the Parquet files as binary, so their rows stay out of the embedding input. A session read by an earlier version keeps the text it was first kept with until its transcript is read again.

## What it asks for

| Grant | Why |
|-------|-----|
| The source roots `claude`, `codex` and `pi` | The folder each harness writes its sessions to. Each is optional, so grant only the harnesses you use |
| Session startup | Show agents [when to look for an earlier exchange](help/recall.concept.md) in workspaces that have imported Recall |
| 1,024 MiB of memory | One transcript can be over 100 MB, and a file is read whole |
| 10,240 MiB of disk for each import | The import holds working rows and published files. Compression applies to the raw lookup files |
| Inference | A model labels what each typed message is for, and summarizes a main session after an hour of quiet. A later exchange or a new subagent report can refresh that summary. Without a model, sessions are still kept and found, with headlines from the person's own words |

The connector has no direct network access. RepoQL handles inference and indexing.

## Importing it

In the project workspace, replace `/Users/alex/src/acme-api` with your project’s absolute path. Run one command for each harness you granted.

```bash
rql import recall://claude/Users/alex/src/acme-api
rql import recall://codex/Users/alex/src/acme-api
rql import recall://pi/Users/alex/src/acme-api
```

An import names the harness and the project's absolute path without its leading slash. An import of a harness whose root was given no folder is refused, with the command that gives it one. Recall reads the folder every five minutes, so a session that ended a few minutes ago is already findable. A transcript past 32 MB, `LARGE_TRANSCRIPT_BYTES`, is read at most every 30 minutes while it grows, and once it goes quiet.

A transcript that shrinks, or whose kept lines change, such as a pi file written again whole, keeps every row recall holds, adds nothing more, and is named in status and `overview.md`.

## Removing something

Only age removes detail, and nothing removes a session. Recall keeps a session after its harness deletes its transcript.

## Reading it

### Learning from an earlier decision

Try `SELECT * FROM recall_experience('Where should a search hit point?', ['src/Parser.cs']) LIMIT 5`. Pass `''` or `[]` to omit either cue. Search `situations/**` by meaning or `passages/**` for the original words. Follow the link to the source and read what happened next. To trace a decision across sessions with `explain`, see [Learning from an earlier decision](help/asking.md#learning-from-an-earlier-decision).

### Search and summaries

Fetch publishes authored passages without waiting for inference. A Markdown passage holds up to 16,000 characters, keeping both ends of longer replies, with frontmatter, a heading when the passage has none, and a link back to its session. If a structured report exceeds 120,000 bytes as a serialized string, its file contains a marked JSON projection. Use `recall_content` for the full original while the lookup is available.

A generated summary under `summaries/` explains the purpose, what the session established, how the understanding changed and which questions remain for each quiet main session. Bracketed IDs identify the evidence, such as `[t0003]` for a turn or `[agent-check#c0002]` for a subagent's report. Recall drops lines citing unknown IDs. It shows observed commit IDs, pull request actions and run verdicts separately while the call rows remain. Subagent sessions are not given generated summaries; their delivered reports speak for them.

A summary can also offer up to two questions that someone could have asked before the outcome was known. Each saved question links to an exchange in that session. These are search aids written by a model. The original words and file matches work without inference. Existing summaries do not need a new model call to adopt the format.

The writer gets up to 24,000 characters of chronological evidence, including source labels. It sees the person's messages, final reply blocks, recaps, report excerpts and compact observations. Compaction text stays out of the prompt. A long session gets one additional decision over at most 12 excerpts. Recall reserves space for the objective and final reply and keeps corrections and short answers with the preceding proposal where possible. A subagent's own report takes the place of a separate writing request.

Once detail has expired, Recall keeps any existing summary and skips generation from partial evidence. A summary describes the session as far as it was written. Once a session goes on past its summary, what the summary left open and its next step are no longer shown, and `summary_behind` in `recall_sessions` is true, until the session has been quiet for an hour and is summarized again.

A live session's headline names its latest typed request, and its structure names the last thing the agent said.

A pull request has landed when a `git log` of the default branch shows its commit title, a `gh pr merge` that was not `--auto` succeeded, or a `gh pr view` or `gh pr list` of the project, or the desktop app's `get_status`, printed its state as merged beside its number. A merge no session saw keeps its work listed as unfinished, which is the safe direction. `lookups/landed.csv` lists every one.

A failure is resolved only by a later answer in the same agent turn aimed at the same thing. `resolved_by` is empty otherwise, `next_try` holds the next answer from the same tool as a candidate, and `fix` holds the edits before the call that resolved it. `recall_work` says why each session joined in `joined`.

A lookup is written once its session has been quiet for an hour, and never changes after that. The attachment bodies a lookup names are published with it. `content` in `recall_sessions`, `recall_turns` and `recall_calls` says `published`, `pending` until then, `expired` once it has left, or `gone` when none was ever kept. `recall_content(address)` reads a session, turn or call in full, by a `uri` from those views or a short address. A short address is a Claude Code session's first eight characters, as `d32f4756#c0148`, or a pi session's id, its key, such as `incident@2#t0001`, or eight or more of its id's leading characters, which reach every pi session whose id starts with them and goes on past them without a dot. An address of eight hex characters or more also reaches each pi session whose id starts with them. It never reaches a pi session whose id only ends with them, such as `deploy-deadbeef` for `deadbeef`. A longer name that merely begins with eight hex characters, such as `feedface-deadbeef`, is a pi address and reaches no Claude Code session. `recall_address(address)` lists every session's lookup an address reaches, and `recall_content` reads exactly those lookups. An id is matched with its letter case, so `daily` never reads the session `Daily`. For Codex, use the full thread UUID, its key or the URI from `recall_turns`. A bare eight-character prefix can reach several threads across harnesses. `now.md` prints a Codex or pi session or turn by its file's URI. An attachment row holds a hash, which `recall_attachment(body)` reads whole, from one import when two hold the same body. `recall_all_content(month)` is every row of a month as a table, or of every month with `'*'`.

## Reading more than one harness

The views read every recall import at once, and give each harness's rows the same columns. `harness` in `recall_sessions`, `recall_turns`, `recall_calls`, `recall_decisions` and `recall_work` says which harness a row came from, and `root` in `recall_sessions`, `recall_turns`, `recall_calls`, `recall_work` and `recall_content` names its import. `session_id` is the id the person knows, and `session_key` in `recall_sessions`, `recall_turns`, `recall_calls` and `recall_work` is the key recall gave the session: they differ only for a Codex or pi file whose id an earlier file had, such as `incident@2`. A subagent's turns and calls carry their session's key.

`models` in `recall_sessions` lists each model that answered in the session, in the order it first answered. What a summary, a compaction or a tool spent counts in the token totals and names no model. A session whose transcript was gone before it was read again has none.

`family` in `recall_calls` is `shell`, `read`, `edit` or `search` for a harness's own shell, file and search tools, and empty for every other tool. An MCP server's tool takes no family, whatever it is named. The rules about shell, file and search calls read a call's family, so a Claude Code `Bash`, a Codex `exec_command` and a pi `bash` are judged alike, and `tool` keeps the name each harness wrote.

Two imports never read as one. A call is resolved within its own import, `recall_content` returns each import's rows apart, and `recall_work` and `recall_decisions` follow a session by its import and its key, never by its id alone. A piece of work never spans imports: `recall_work('#665')` returns the sessions that opened or pushed to it in one import, and in another the sessions that only named it, when no session there opened it.

## Asking more

`recall_decisions(start)` lists a piece of work's decisions oldest first, and never says which still holds. `recall_seen(pattern)` finds earlier failed calls by their error text, with the addresses of what resolved them. `recall_concept_hints` lists the concepts hooks put in front of each session, and `recall_concept_origin(name)` the sessions that captured a concept, with the piece of work around them.

`now.md` says what is unfinished, `overview.md` what recall holds and every way to search it, each session has one or more files under `sessions/<month>/`, and each decision one file under `decisions/<month>/`. The other `recall_` views answer counting questions: `recall_calls`, `recall_missteps`, `recall_detours`, `recall_errors`, `recall_landed`, `recall_in_flight(days)`, `recall_work(start)`, `recall_timeline(from_time, to_time)`, `recall_tool_health(from_time, to_time)` and `recall_touching(pattern)`.

## Build and test

Use a compatible `rql` and a recent Node.js with built-in TypeScript and Zstandard support. The tests use example transcripts and recorded answers. They need no grants to your sessions or model credentials.

```sh
rql connector test connector.ts --fixtures suite.json
rql connector test connector.ts --fixtures suite.codex.json
rql connector test connector.ts --fixtures suite.pi.json
node --test *.test.mjs
rql connector pack connector.ts --out dist
```

Start with the [design](docs/design.md) or [how to add a reader](docs/harnesses.md). To publish a fork, give it your own package ID in `manifest.yaml` and raise the version on each release. Please use synthetic transcripts for bug reports and test cases.

## Licence

[MIT](LICENSE). The decoder below retains its original notice.

<details>
<summary>RepoQL MIT licence</summary>

    MIT License

    Copyright (c) 2026 RepoQL

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.

</details>

## Third-party notice

The connector includes the Zstandard block decoder from [fzstd 0.1.1](https://github.com/101arrowz/fzstd/tree/4527daeb1fd8e5c3cff89262fc0d779593e5f2fd), adapted for Codex session files.

    MIT License

    Copyright (c) 2020 Arjun Barrett

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.

---
description: What Recall reads on each platform, how to interpret results, and how session identity and raw lookups work.
---
# Reading the record

## What it reads

An import reads one harness, named by its URI: `recall://claude/<path>`, `recall://codex/<path>`, `recall://pi/<path>`, `recall://antigravity/<path>` or `recall://hermes/<path>`. The `recall_` views cover every import. The path is part of a URI, so a space is written `%20`, as in `recall://claude/C:/My%20projects/shop`. An import that finds no session says in `overview.md` which folder it looked for.

- **Claude Code.** The transcripts it writes under its projects folder, `~/.claude/projects` by default: the folder of the project an import names, and the folder of each of that project's worktrees under `.claude/worktrees/`. Each session's transcript and each subagent's transcript is read. A Windows project is named from its drive, so `recall://claude/C:/src/acme` reads the folder Claude Code names `C--src-acme`.
- **Codex.** Grant the sessions directory, normally `~/.codex/sessions`. Recall checks the opening `session_meta.cwd` of each `YYYY/MM/DD/rollout-*.jsonl` or `.jsonl.zst` file. It keeps threads opened in the project or its subdirectories. Set the root to the sessions directory under your own Codex home if it differs. A worktree outside the project needs its own import. The separate archive directory and cloud-only chats are outside this source.
- **pi.** The session files it writes under `~/.pi/agent/sessions` by default: each `.jsonl` file in a folder named for the project or starting with its name, whose header's `cwd` is the project or a folder under it. Every branch of a file is kept, in the order it was written. A Windows project is named from its drive, so `recall://pi/C:/src/acme` reads the sessions of `C:\src\acme`. The drive letter may be written in either case, in the import and in the folder pi wrote. A fork keeps none of the entries it copied from its parent, and names its parent, whichever of the two files is read first. Two files that hold the same session id are two sessions: the first file read keeps the id as its key, and each later one takes the id with `@2`, `@3` and on, for good. Two ids that differ only in letter case, such as `Daily` and `daily`, would name one file, so the later one takes a number too. A pi session's files are named by that whole key, with each `.` written `~`.
- **Antigravity.** Grant `~/.gemini/antigravity` read-only. Recall reads conversation workspace bindings, titles and parent links from `agyhub_summaries_proto.pb`, `annotations/*.pbtxt` and `brain/<id>/.system_generated/subagents/*.json`, then reads `brain/<id>/.system_generated/logs/transcript_full.jsonl` (or `transcript.jsonl` if absent) for conversations whose workspace is the project or a folder under it and for their subagents. Conversations without an active workspace (`outside-of-project`) stay out of project imports. Subagents in Antigravity worktrees keep their worktree name and map touched files back to project-relative paths. Antigravity sessions use their full UUID in file names.
- **Hermes Agent.** Grant the Hermes home, normally `~/.hermes`, read-only. On Windows it is `%LOCALAPPDATA%/hermes`, so set the root to it. Recall opens `state.db` and each named agent's `profiles/<name>/state.db`, and no other file there. It keeps sessions whose folder is the project or lies under it, and their subagents. A chat with no folder, such as one from Telegram, stays out.

Recall reads these folders without writing to them.

### Hermes sessions

Hermes changes rows after it writes them. It shortens old tool results, replaces earlier messages with a summary, and hides an exchange the person undoes. Recall keeps each message once, in full where Hermes still holds the original. An undone exchange stays in the record, and the next message is shown answering what still stands.

A `/branch`, or a session compacted into a new one, opens with copies of its parent's messages. Recall leaves the copies out and names the parent in `forked_from`. Prompts from a schedule, a board, a webhook or another agent are briefs. Notices Hermes writes in the person's place are attachments, and `/skill` turns keep the words the person added.

Hermes keeps only a session's current folder. A session recall has already read is read on if it moves to another project. One that moved before its first read belongs to the project it moved to.

Recall needs a database that names its messages, which Hermes adds when an updated version first opens it. `overview.md` counts the databases that are still waiting.

### Codex threads

Codex repeats messages in UI events. Recall reads the exchange from response items, pairs tool outputs by call ID and keeps the final reply and any plaintext compaction handoff searchable. When a fork inherits history, the first message addressed to the child starts its work. Child assignments are briefs. Automatic approval reviews, injected setup, developer instructions, encrypted reasoning and copies of history in compaction records stay out of the conversation.

A Codex thread uses its full UUID because several threads can start with the same eight characters. A second rollout file with that UUID gets a separate key ending in `@2`, then `@3` and so on. Compression or reopening at the same path preserves the key. The connector decodes a single dictionary-free Zstandard frame with a declared size up to 128 MiB. It reports files it cannot decode in `overview.md`.

## Refresh and recovery

Recall polls every five minutes. While a transcript larger than `LARGE_TRANSCRIPT_BYTES` (32 MB by default) grows, Recall reads it at most every 30 minutes, then again once it settles. If a transcript shrinks or rewrites earlier entries, Recall keeps its saved rows, stops appending and identifies the source in `overview.md`. Check this file if a conversation looks incomplete.

An upgrade that changes the reader version rereads available transcripts. It reuses existing raw rows and summaries where possible. It cannot restore a reply that has disappeared from both the source and the import.

## Search and summaries

The first render publishes authored passages without waiting for inference. A Markdown passage holds up to 16,000 characters, keeping both ends of longer replies, with frontmatter, a heading when the passage has none, and a link back to its session. If a structured report exceeds 120,000 bytes as a serialized string, its file contains a marked JSON projection. Use `recall_content` for the full original while the lookup is available.

A generated summary under `summaries/` explains the purpose, what the session established, how the understanding changed and which questions remain for each quiet main session. Bracketed IDs identify the evidence, such as `[t0003]` for a turn or `[agent-check#c0002]` for a subagent's report. Recall drops lines citing unknown IDs. It shows observed commit IDs, pull request actions and run verdicts separately while the call rows remain. Subagent sessions are not given generated summaries; their delivered reports speak for them.

A summary can also offer up to two questions that someone could have asked before the outcome was known. Each saved question links to an exchange in that session. These are search aids written by a model. The original words and file matches work without inference. Existing summaries do not need a new model call to adopt the format.

The writer gets up to 24,000 characters of chronological evidence, including source labels. It sees the person's messages, final reply blocks, recaps, report excerpts and compact observations. Compaction text stays out of the prompt. A long session gets one additional decision over at most 12 excerpts. Recall reserves space for the objective and final reply and keeps corrections and short answers with the preceding proposal where possible. A subagent's own report takes the place of a separate writing request.

Once detail has expired, Recall keeps any existing summary and skips generation from partial evidence. A summary describes the session as far as it was written. Once a session goes on past its summary, what the summary left open and its next step are no longer shown, and `summary_behind` in `recall_sessions` is true, until the session has been quiet for an hour and is summarized again.

A live session's headline names its latest typed request, and its structure names the last thing the agent said.

## Interpreting outcomes

A pull request has landed when a `git log` of the default branch shows its commit title, a `gh pr merge` that was not `--auto` succeeded, or a `gh pr view` or `gh pr list` of the project, or the desktop app's `get_status`, printed its state as merged beside its number. A merge no session saw keeps its work listed as unfinished, which is the safe direction. `lookups/landed.csv` lists every one.

A failure is resolved only by a later answer in the same agent turn aimed at the same thing. `resolved_by` is empty otherwise, `next_try` holds the next answer from the same tool as a candidate, and `fix` holds the edits before the call that resolved it. `recall_work` says why each session joined in `joined`.

## Looking up the full record

A lookup is written once its session has been quiet for an hour, and never changes after that. The attachment bodies a lookup names are published with it. `content` in `recall_sessions`, `recall_turns` and `recall_calls` says `published`, `pending` until then, `expired` once it has left, or `gone` when none was ever kept. `recall_content(address)` reads a session, turn or call in full, by a `uri` from those views or a short address. A short address is a Claude Code session's first eight characters, as `d32f4756#c0148`, or a pi or Hermes session's id, its key, such as `incident@2#t0001`, or eight or more of its id's leading characters, which reach every pi session whose id starts with them and goes on past them without a dot. An address of eight hex characters or more also reaches each pi session whose id starts with them. It never reaches a pi session whose id only ends with them, such as `deploy-deadbeef` for `deadbeef`. A longer name that merely begins with eight hex characters, such as `feedface-deadbeef`, is a pi address and reaches no Claude Code session. `recall_address(address)` lists every session's lookup an address reaches, and `recall_content` reads exactly those lookups. An id is matched with its letter case, so `daily` never reads the session `Daily`. For Codex, use the full thread UUID, its key or the URI from `recall_turns`. A bare eight-character prefix can reach several threads across harnesses. `now.md` prints a Codex or pi session or turn by its file's URI. An attachment row holds a hash, which `recall_attachment(body)` reads whole, from one import when two hold the same body. `recall_all_content(month)` is every row of a month as a table, or of every month with `'*'`.

## Reading more than one harness

The views read every recall import at once, and give each harness's rows the same columns. `harness` in `recall_sessions`, `recall_turns`, `recall_calls`, `recall_decisions` and `recall_work` says which harness a row came from, and `root` in `recall_sessions`, `recall_turns`, `recall_calls`, `recall_work` and `recall_content` names its import. `session_id` is the id the person knows, and `session_key` in `recall_sessions`, `recall_turns`, `recall_calls` and `recall_work` is the key recall gave the session: they differ only for a Codex or pi file whose id an earlier file had, such as `incident@2`. A subagent's turns and calls carry their session's key.

`models` in `recall_sessions` lists each model that answered in the session, in the order it first answered. What a summary, a compaction or a tool spent counts in the token totals and names no model. A session whose transcript was gone before it was read again has none.

`family` in `recall_calls` is `shell`, `read`, `edit` or `search` for a harness's own shell, file and search tools, and empty for every other tool. An MCP server's tool takes no family, whatever it is named. The rules about shell, file and search calls read a call's family, so a Claude Code `Bash`, a Codex `exec_command`, a pi `bash`, an Antigravity `run_command` and a Hermes `terminal` are judged alike, and `tool` keeps the name each harness wrote.

Two imports never read as one. A call is resolved within its own import, `recall_content` returns each import's rows apart, and `recall_work` and `recall_decisions` follow a session by its import and its key, never by its id alone. A piece of work never spans imports: `recall_work('#665')` returns the sessions that opened or pushed to it in one import, and in another the sessions that only named it, when no session there opened it.

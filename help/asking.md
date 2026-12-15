---
description: How to ask a recall import of Claude Code, Codex or pi sessions what is unfinished, what landed, how a decision changed, what an earlier session really ran and printed, what resolved a failure and whether a test run passed, with the file to read or the view to query for each, and what recall keeps and for how long.
tags: [recall, judgement, experience, recall_experience, situations, explain, passages, recall_turns, claude code, codex, pi, harness, family, models, session_key, root, session, history, in flight, unfinished, landed, pull request, piece of work, recall_work, recall_landed, recall_in_flight, recall_missteps, resolved_by, next_try, fix, printed, signature, recall_timeline, recall_tool_health, decisions, recall_decisions, lookups, recall_content, recall_attachment, recall_all_content, recall_seen, recall_concept_hints, recall_concept_origin, tool output, full content, expired, pending]
---

# Asking a recall import

Each import holds one project's sessions from one harness. Choose `recall://claude/<project path>`, `recall://codex/<project path>` or `recall://pi/<project path>`. The views read every import at once, and `harness` and `root` say where each row came from. Everything in it was said or done in a past session. Quote it with its date, and check the code before acting on it.

| Question | Read | Or query |
|----------|------|----------|
| What is unfinished? | `now.md` | `SELECT * FROM recall_in_flight(7)` |
| What has landed? | `lookups/landed.csv` | `SELECT * FROM recall_landed` |
| Which sessions made up this work, and why? | | `SELECT * FROM recall_work('#665')`, or a branch, a session id or a file path |
| What happened between two moments? | | `SELECT * FROM recall_timeline(now() - INTERVAL 7 DAY, now())` |
| How did someone reach a decision? | [Follow the exchange](#learning-from-an-earlier-decision) from `situations/` or `passages/` | `recall_experience(question, project_files)` and `recall_turns` |
| What did the person decide? | `decisions/<month>/`, found by search | `SELECT * FROM recall_decisions('#665')`, oldest first, or a session, branch or file |
| What did this call really ask and return? | | `SELECT * FROM recall_content('d32f4756#c0148')`, or any `uri` from `recall_calls` |
| What did this turn or session hold in full? | | `SELECT * FROM recall_content('d32f4756#t0031')`, `recall_content('<a session's uri>')` |
| What was this attachment? | | `SELECT * FROM recall_attachment('<the hash in its row>')` |
| Has this error been met before? | | `SELECT * FROM recall_seen('stretch of the error')`, then `recall_content` on each address |
| What resolved this failure? | | `SELECT * FROM recall_missteps`, `recall_errors`, `recall_redone` |
| Did this test run pass? | | The `printed` column of `recall_calls` |
| How healthy is a tool? | | `SELECT * FROM recall_tool_health(from_time, to_time)` |
| Who touched this file? | | `SELECT * FROM recall_touching('**/Foo.cs')` |
| Which concepts reached a session? | `lookups/hints/<month>.csv` | `SELECT * FROM recall_concept_hints` |
| Where did this concept come from? | | `SELECT * FROM recall_concept_origin('ConceptName')` |
| Every call's full input and output as a table | | `SELECT * FROM recall_all_content('2026-10')`, or `'*'` for every month, at about 16 seconds for an `ILIKE` |
| One session | `sessions/<month>/` with the date and the first eight characters for Claude Code, the full thread key for Codex, or the pi key with `.` written as `~` | `recall_sessions`, `recall_turns`, `recall_calls` |
| Which models answered? | | The `models` column of `recall_sessions` |

Check the row's `content` column before `recall_content`. It fails when no lookup is published for the address, and `recall_address(address)` shows which lookups an address reaches without reading one.

| `content` | Means |
|-----------|-------|
| `published` | In a lookup. `recall_content` reads it |
| `pending` | The session is running or was quiet for less than an hour, so its newest rows have no file yet |
| `expired` | Raw detail has aged out. Both speakers' turns and authored reply passages stay |
| `gone` | None was ever kept, because the harness deleted the transcript first |

## Learning from an earlier decision

Every review finds a real bug. Five rounds in, should you keep fixing them?

What would someone in your position have said **before** they knew what was wrong? Try those words with `explore` over `situations/**` for a model's reconstruction of the question, or `passages/**` for the agent's words. A reply that sounds familiar might be the idea the person challenged next.

If you know where you are working, use the files as a second clue. Two investigations might both visit a document parser and the type it returns. One could be about missing text and the other about where a search hit should point.

```sql
SELECT shared_paths, matched_terms, text, situation, uri, context_uris
FROM recall_experience('Where should a search hit point?',
  ['src/L1/formats/RepoQL.Formats.Docx/DocxParser.cs',
   'src/L1/engine/RepoQL.Engine.Contracts/Parsing/ParseResult.cs'])
LIMIT 5
```

Use `''` for files alone or `[]` for a question alone. The query matches project-relative paths exactly and looks for shared words in the first 300 characters of typed messages and in optional generated questions. A file mention can be an argument to a command that failed. Look at `shared_paths` and `matched_terms` to see why a turn came up. Open `uri` and the neighbouring turns in `context_uris`. They are in time order and can cross branches.

Read the exchange around it. What made the first attempt reasonable? Where would you have changed your mind? If another session began the same way and ended differently, what mattered in one that was absent in the other?

For a long exchange, start `explain` at the passage files and session parts you found. Join their URIs with `;` in `uriGlob` and use the names or error messages you found as `keywords`. Here is a question for the review example.

> What did each review turn up? Tell the story in order. Keep the person's question that changed the direction, the evidence they had then and what they actually did next. Cite the turns and flag any gaps.

If the story jumps from `t0038` to `t0041` at the turning point, read `t0039` and `t0040` too. One reply can remove the constraint that made the first idea reasonable. Read on until you see what happened to the proposal. If the detail has expired, say what the surviving record leaves open.

**If the earlier solution disappeared, what would you arrive at again from the needs in front of you?**

### Following a conversation across files

The Markdown `Session` link opens the source in the part that holds it. The frontmatter names the whole session. Neighbouring turns can be in different files. Use each row's `uri` with `read`, including the `.partN` when present. The `text` column is a preview. When `content` is `published`, `recall_content` accepts the same URI for the full message.

Take the import root and transcript from a path like `<root>passages/<transcript>/pt0002.md`. Keep the full transcript, including any `/agent-…` suffix. This example looks around `t0002`. Substitute your root, transcript and turn range.

A pi transcript can contain several branches. The next turn might answer an earlier proposal on another branch. For a recorded decision, check `agent_had_said` in `recall_decisions`. If the evidence leaves the reply ambiguous, say so.

```sql
SELECT turn, speaker, text, content, uri
FROM recall_turns
WHERE root = 'recall://claude/Users/alex/src/acme-api/'
  AND transcript = '0d221deb-1111-4222-8333-944455556666'
  AND CAST(substr(turn, 2) AS INTEGER) BETWEEN 1 AND 4
ORDER BY CAST(substr(turn, 2) AS INTEGER)
```

## How the facts are decided

- **Unfinished.** A session is live, a pull request has not landed or closed, or the work has no pull request and its latest session left something open.
- **Landed.** A commit title in a `git log` of the default branch, a `gh pr merge` that succeeded and was not `--auto`, or a merged state that `gh pr view`, `gh pr list` or the desktop app's `get_status` printed for that pull request. A merge no session saw stays unfinished.
- **Joined.** A brief, a working branch, or a pull request the session opened or pushed to. `HEAD`, the default branch and any name more than ten sessions hold join nothing, and a coordinator session that sends more than three briefs or works across more than three branches or pull requests does not glue its children together on briefs alone. `joined` holds each reason.
- **Resolved.** `resolved_by` is a later answer in the same agent turn aimed at the same thing. `next_try` is the next answer from the same tool, a candidate that is never a fix. `fix` holds the edits before the resolving call.
- **Family.** `shell`, `read`, `edit` or `search` for a harness's own shell, file and search tools, such as Claude Code's `Bash`, Codex's `exec_command` and pi's `bash`, and empty for any other tool, an MCP server's included. The rules about shell, file and search calls read the family, never the tool's name.
- **Apart.** A call is resolved within its own import, and `recall_content` returns each import's rows apart with their `root`. `session_key` is the key recall gave a session, which differs from `session_id` only for a Codex or pi file whose id an earlier file had, such as `incident@2`. `recall_work` and `recall_decisions` follow a session by its import and its key.
- **Addresses.** Use a row's URI for one exact match. A bare address can reach a Claude Code session by its first eight characters, a Codex thread by its UUID, key or eight-character prefix, and a pi session by its id, key or leading characters. `recall_address` lists each match.
- **Printed.** `failed`, `passed` or `unknown`, read from a test or build run and from a later read of its output file. Any failed line wins. It is empty for any other command.

A session read by an earlier version keeps the shape it was written in, so these columns can be empty for a session whose transcript is gone.

## What recall keeps

After 90 days both speakers' turns (up to 4,000 characters), authored reply passages (up to 16,000 characters), file mentions, summaries, decisions and session facts remain. This text is unredacted. Anything quoted there can outlive the original tool result. The daily pass removes old raw parts, calls, reports and compaction notes. Attachment bodies stay while a kept part refers to them.

Use `passages/**/*.md` for authored replies and, while available, recaps and compaction summaries. Structured reports live in `passages/**/*.json`. Search `summaries/**/*.md` for the account of the session and `situations/**` for the question that makes an earlier exchange worth revisiting. A reference like `[agent-check#c0002]` names call `c0002` in that session's `agent-check` transcript.

The raw session and attachment files are Parquet. Read a published exchange with `recall_content(address)`. To find a literal error across sessions, use `SELECT transcript, item, text FROM recall_all_content('2026-10') WHERE contains(text, 'CS0002')`. This searches individual slices. Open the matching item to see the entire log.

# Recall for RepoQL

[![Verify Recall](https://github.com/RepoQL/Connectors.Recall/actions/workflows/verify.yml/badge.svg)](https://github.com/RepoQL/Connectors.Recall/actions/workflows/verify.yml) · [Releases](https://github.com/RepoQL/Connectors.Recall/releases) · [MIT](LICENSE)

You open `Order.cs`. It stores the order number twice, as an integer and as the original string. Deleting one looks easy. Someone else had the same idea last winter. What made them reconsider?

Recall makes both sides of your **Claude Code, Codex, pi and Antigravity** conversations searchable in [RepoQL](https://github.com/RepoQL/RepoQL). Start with a file, even if you have no idea what to ask.

```sql
SELECT text, uri, context_uris
FROM recall_experience('', ['src/Order.cs'])
LIMIT 3;
```

In the [example](example/suite.json), the match is the first turn. Open the neighbouring turns in `context_uris`.

> **Person** — Can we drop the original order number? We already store it as an integer.
>
> **Agent** — Yes. We can format the integer when we print the invoice.
>
> **Person** — The warehouse sent both 0017 and 17 yesterday. They are different orders.

Now you know which two orders to put in a regression test. The next reply promises to write it. Check the code to find out whether anyone did.

## Try it without sharing a conversation

Clone this repository and run the [seven-line example transcript](example/sessions/2026/11/05/rollout-2026-11-05T12-00-00-019a5f2e-7c1d-7000-8000-000000000001.jsonl) through a **RepoQL 2.0 build with connector Parquet support**. Version 1.7.27 rejects the lookup queries.

```sh
rql connector test connector.ts --fixtures example/suite.json
```

The test starts months after the exchange. It checks that the tool log is empty and the file still leads to the objection. It uses synthetic data and recorded model responses. No session grants, credentials or network access are needed. [Run the reader alone with Node.js](CONTRIBUTING.md#start-with-one-exchange) if you don't have a compatible CLI.

## Before you install

**Recall keeps unredacted conversations.** A folder grant can cover many projects. Each import selects one project and one harness. Grant only the folders you need and consider who can search the workspace.

| What you grant or keep | What that means |
| --- | --- |
| Read-only session folders | Claude Code uses `~/.claude/projects`, Codex uses `~/.codex/sessions`, pi uses `~/.pi/agent/sessions` and Antigravity uses `~/.gemini/antigravity`. Each is optional. |
| Long-term history | Both speakers' turns (up to 4,000 characters each), authored reply passages (up to 16,000), file mentions, summaries and decisions can outlive the original transcript. Quoted secrets can survive too. |
| Raw detail | Messages, calls, results and attachments live in compressed Parquet parts. The daily pass retires a part once its newest item is over 90 days old. Shared attachment bodies remain while referenced. |
| Model use | Recall has no direct network access. RepoQL may send selected text for inference and indexing under your configuration. File and word matches work without a model. [What reaches the summary](help/reference.md#search-and-summaries) |
| Session startup | Review the [exact introduction](help/recall.concept.md) agents receive in workspaces with a Recall import. |
| Resources | The [manifest](manifest.yaml) requests 1 GiB of memory and a 10 GiB workspace per import. Large transcripts are read whole. |

## Install and import

With RepoQL 2.0 or later, install from the [public NuGet feed](https://repoql.github.io/Connectors.Recall/index.json). No GitHub account or token is needed. Name the preview explicitly so a stable install never opts you into a prerelease.

```sh
rql connector install RepoQL.Connectors.Recall --source https://repoql.github.io/Connectors.Recall/index.json --version 1.0.0-preview.1
```

Review the permissions when prompted. Prefer to inspect the files first? The [original release](https://github.com/RepoQL/Connectors.Recall/releases/tag/v1.0.0-preview.1) contains the same `.nupkg` and its `SHA256SUMS`. [See how the feed is verified](CONTRIBUTING.md#how-the-feed-works).

In a macOS or Linux shell at the project root, run the line for the harness you use. Repeat for another harness if you want both histories.

```sh
rql import "recall://codex$PWD"
rql import "recall://claude$PWD"
rql import "recall://pi$PWD"
rql import "recall://antigravity$PWD"
```

On Windows use the absolute path with forward slashes, for example `rql import recall://codex/C:/src/shop`. Codex selects threads by their **starting directory**. A worktree outside the project needs a separate import. See [how each harness is scoped](help/reference.md#what-it-reads).

## Find your first exchange

Ask your agent to find a time someone reconsidered a change to a file you know. Give it a project-relative path. Ask for the objection in the person's own words and a link to the exchange.

| When you want to… | Start with |
| --- | --- |
| Resume unfinished work | `now.md` under the import root |
| Find sessions by overlap with changed files | `SELECT headline, matched_paths, edit_paths, evidence_uris FROM recall_sessions_touching(['src/Order.cs', 'tests/Order.cs'])` |
| Trace a proposal across sessions | `SELECT * FROM recall_work('#42')` |
| Check why a conversation is missing | `overview.md` under the import root, then [refresh and recovery](help/reference.md#refresh-and-recovery) |
| Read a command's exact output | Find its `uri` in `recall_calls`. Use `recall_content(uri)` while the content is published. |

[The agent guide](help/asking.md) shows how to follow branches, check a claim and recognise a gap in the record.

## Stop importing

Deleting a source transcript leaves its imported history intact. Use `rql import list` to check the exact source, then `rql import remove recall://codex/work/shop` with your own URI to remove that import from the workspace. This leaves the harness's original session files alone.

## Build your own connector

Start with [the design decisions](docs/design.md). Follow one record from a folder grant to a SQL result, then try the same questions on a ticket tracker. [Add a reader](docs/harnesses.md) or [run the checks and build a package](CONTRIBUTING.md).

[MIT licence](LICENSE) · [Third-party attribution](help/licences.md)

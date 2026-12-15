# Reading a new harness

Start with a synthetic session. Have a person ask a question, let an agent propose a change, then have the person correct one detail. Reopen the session and change the answer. Can a reader tell who changed their mind, which proposal they were answering and where the work resumed?

In [connector.ts](../connector.ts), each reader translates its format into `SessionEvent` values for the shared `Recorder`. Keep format-specific facts in the reader. The recorder can then apply the same rules for authorship, file mentions, evidence and retention across harnesses.

- **Claude Code** stores worktrees and subagents separately. Distinguish a brief written by another agent from a request typed by the person.
- **Codex** can repeat a response in a UI event. Read the response item once, match results by call ID and check the opening working directory. Test compressed rollouts as well as plain ones.
- **pi** can keep several branches in one file. Follow parent links to pair a reply with the prompt on its branch. A fork can carry entries its parent already recorded.

## Verify the boundary

Declare the optional read-only root in [manifest.yaml](../manifest.yaml). Include a sibling project with a similar name and assert it contributes nothing. Add cases for a replayed message, a partial last line and a session older than the raw retention period. Check both the published files and the SQL a caller will use.

[The Codex suite](../suite.codex.json) shows a first import followed by expiry. The [reopening test](../codex.test.mjs) also changes the on-disk encoding. Use `node fixtures.gen.mjs` to regenerate the generated Claude Code and pi cases. The Codex, report and ruling fixtures are maintained by hand.

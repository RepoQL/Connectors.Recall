# Add a session reader

Begin with a person correcting one detail of a proposal. Give the proposal a tool call and the correction a reply. Save a synthetic example in the harness's own format. The [Codex example](../example/suite.json) shows what a reader should be able to recover months later.

## Find the boundary in the data

A folder full of JSON lines tells you little about who actually said something. Before writing a parser, compare a new session with a reopened one and a fork of the same conversation.

| Question | A trap from an existing reader | Where to look in [connector.ts](../connector.ts) |
| --- | --- | --- |
| Which project owns this conversation? | A Codex sessions folder spans many projects. A later command can change directories. | `Recall.parse`, `codexHeader`, `readCodexFile` |
| Which record is the message? | Codex can emit the same message as a response item and a UI event. | `readCodex` |
| Who asked for the work? | A Claude Code subagent can begin with a brief composed by another agent. | `readClaudeCode`, `briefsOf` |
| Which reply did the person answer? | A pi file can contain several branches. The preceding line may be on a sibling branch. | `readPi`, `Recorder.finish` |
| Can a stored message change? | Hermes shortens a tool result in place, then stores rows it kept a second time. Reading rows by ID gives duplicates and loses the original. | `readHermes`, `hermesRows` |
| Has this exchange been seen before? | A compressed rollout can reopen in plain text. A different file can carry the same ID. | `readCodexFile`, `fileKey`, `readInto` |

## Make one small change at a time

1. Add the optional read-only root to [the manifest](../manifest.yaml). Extend `Harness`, URI validation and source discovery. Test a sibling with a similar name, a file outside scope and a missing grant before accepting a message.
2. Translate source records into `SessionEvent` values. Follow the reader closest to your format. Preserve source order, timestamps, call IDs, branch links and the source line used to detect rewrites. Let `Recorder` decide what belongs to a turn.
3. Exercise the restart path. Import a partial file, append the rest and repeat unchanged. Verify that the same turn still has the same address. If a rewritten line can change authorship, decide how the reader will detect that before appending.
4. Query the result. Check the published files and SQL together. If a field needs a new meaning for one harness, give it an explicit representation and test the older rows that lack it.
5. Update [the reference](../help/reference.md), grant descriptions and examples. Change `READ_FORM` only if existing imports must reread unchanged transcripts.

## Prove it to a reader

Run the [checks](../CONTRIBUTING.md). Add a `suite.<harness>.json` at the root. Package verification discovers those suites automatically. Keep inputs small enough to review by eye and use synthetic names, identifiers, credentials and paths throughout.

Can someone following the returned link distinguish the agent's suggestion, the person's correction and the eventual action? If the answer depends on reading the parser, the public record still needs work.

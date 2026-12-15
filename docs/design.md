# Designing a connector around a question

*Can we remove `OriginalNumber` from `Order.cs`?*

The person asking today has a file. The person who answered months ago knew something about the warehouse. The job of the connector is to get the first person close enough to hear the second.

The [example transcript](../example/sessions/2026/11/05/rollout-2026-11-05T12-00-00-019a5f2e-7c1d-7000-8000-000000000001.jsonl) is seven lines. The file name appears once, inside a tool call. The decisive fact appears three lines later, in a human reply. By the time the [test](../example/suite.json) begins, the tool detail is too old to keep.

## Follow one exchange

| Where to look in [connector.ts](../connector.ts) | What crosses the boundary | What would go wrong |
| --- | --- | --- |
| `Recall.parse` and `codexHeader` | A folder grant covers sessions across projects. The import selects the opening directory `/work/shop` and its descendants. | A string prefix would admit `/work/shop-old`. |
| `readCodex` and `Recorder.take` | The reader identifies the speaker and pairs a tool result with its call. The recorder assigns the call's file mention to the question it served. | Index only messages and searching by file misses the whole exchange. Count UI echoes and the same reply can appear twice. |
| `projectFile` and `Recorder.call` | A relative RepoQL address starts at the project root. A relative shell operand starts in the shell's working directory. | A guessed working directory can attach the history of a different file. When ambiguous, omit that operand. |
| `readInto` and `expire` | The turn keeps a bounded list of file hints. Old raw items can be skipped on first import or retired later in sealed parts. | A query that joins through the raw call table works on a demo from yesterday and fails on the day someone needs it. |
| `writeSession` and [experience.sql](../sql/experience.sql) | The result points at the question and its neighbours. The path is a lead. The objection is evidence. | Returning just the matching turn leaves the reader with the same question they started with. |

Try a small change. In a disposable copy, change only the tool argument from `src/Order.cs` to `src/Invoice.cs`. The file assertion should fail while the conversation stays intact. Replace the old path in the query and its `shared_paths` expectation. The new path should now find the original question. If both paths work, the connector is inventing a relationship. [Run the example](../CONTRIBUTING.md#start-with-one-exchange).

## Choose what deserves a permanent address

Give a record the identity it needs before choosing a filename. Two harnesses can hold the same session ID. A thread can reopen as a compressed file. A pi fork can share half a conversation with its parent. A new revision of the importer must still find yesterday's records.

Recall scopes keys to an import and remembers the key assigned to a source. It keeps the full Codex thread ID and reserves suffixes for collisions. An agent following a link uses the `uri` returned by the view. A large session can split across several files, so constructing a path from the date and the session ID would break at precisely the long conversations we care about. [See the split test](../tests/integration/multipart.test.mjs).

For a ticket tracker, ask whether a project move changes the visible issue key. If so, persist the provider's stable ID, retain the readable key for search and test a move. What would a link in last month's incident report open today?

## Spend the model budget where it changes the search

Suppose the new engineer searches for “warehouse collision”. Nobody used that phrase. A generated question can give the exchange another way to be found. It can also mislead. Store its links back to the authored turns and keep the source searchable when inference is unavailable.

`Recall.analyze` waits for a quiet session before requesting a summary. `selectEvidence` budgets the complete evidence block, including labels, and favours turning points. A person's “yes” needs the proposal immediately before it. Losing that proposal can reverse the meaning of the answer. [The selection tests](../tests/summary.test.mjs) exercise a correction in the middle of a long investigation and short replies at the budget boundary.

Keep observations separate. “I will add a test” tells you what the agent intended. A tool result can tell you what ran. A later commit can tell you what landed. Each of those claims deserves a different check.

For a ticket tracker, keep the author, timestamp, status transition and quoted objection directly. Ask a model which question a future engineer might bring to the discussion. Can a reader still verify the answer if that inference was wrong?

## Plan for the second import

| Change | Decision | Cost to consider |
| --- | --- | --- |
| A transcript grows | `fetch` detects a size or timestamp change. `readInto` replays the transcript, checks the saved prefix and appends new items within a bounded call. | Some reading repeats. Large growing files are polled less often. |
| A transcript shrinks or rewrites its history | `hold` preserves existing rows and reports the mismatch in `overview.md`. | The user needs to investigate. Silent merging could attribute an answer to the wrong question. |
| A session goes quiet | `sealQuiet` closes a part. `writeLookups` publishes compressed Parquet. Later activity can add another part. | Exact output becomes available after sealing. Bulk tool output stays out of the searchable passages. |
| The model request or reader changes | A new `SUMMARY_FORM` can cause fresh inference. A new `READ_FORM` triggers a reread. Prefer optional fields when existing records remain valid. | An import with years of history makes a small version change expensive. |

A different source may need a different policy. A mutable support ticket might require replacing the current record on edit and deleting it on revocation. Decide what a deletion means to the person granting access **before** you choose an append-only model.

## Make the promise testable

The [manifest](../manifest.yaml) declares the reach of the connector. The [startup concept](../help/recall.concept.md) tells an agent when the history may matter. A past instruction belongs to its original conversation. The [query guide](../help/asking.md) teaches how to check the result.

If you copy one thing, copy the test that asks the reader's question at the worst plausible time. For Recall that is a file-only search after the raw call has disappeared. For a ticket tracker it might be an issue moved across projects the day its old project became private.

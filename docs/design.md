# Finding the exchange behind a decision

Suppose a test fails after a cleanup. A summary might tell you why the team chose the old design. The reply immediately after the proposal might tell you which input broke it. Recall keeps both ways into the conversation.

## From a path to a conversation

[The experience query](../sql/experience.sql) matches a question, a list of project files, or both. A match can come from a generated question about the situation, words in a turn or a file mentioned during the investigation. The result points back to the original turn and its neighbours. Look at the speaker and branch before attributing a decision. Two sessions can disagree and a later one can change the answer.

A mention can come from a command that failed. A relative shell operand depends on the working directory. A relative RepoQL address starts at the project root. Recall keeps at most 24 paths or 2,048 bytes of paths per turn. The [retention test](../retention.test.mjs) asks for the same exchange by each file after the call log has expired.

## What survives

[Readers](harnesses.md) turn harness records into events. The import records both sides and publishes searchable text without waiting for a model. A bounded turn and a Markdown passage can survive the original tool log. After a session goes quiet, analysis can use selected evidence to write a summary and up to two questions. These questions link to the exchange that prompted them.

The detailed record lives in compressed Parquet parts. A call number identifies an invocation within its session. Use the address from the result so the lookup stays within the correct import. The daily pass removes a part after its newest item crosses the 90-day threshold. It drops a shared attachment body when the last reference expires.

A conversation can outlive the local transcript. Even a short quote can contain a credential. Read [what Recall keeps](../README.md#what-it-keeps) before choosing a folder.

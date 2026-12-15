---
description: "When a decision looks puzzling, recall_experience(question, project_files) finds earlier conversations so you can read the proposal, the response and what changed next."
---

## Capsule: recall

A change that seems obvious today may have looked just as obvious the last time someone tried it. What made them reconsider? The useful part of the exchange might be the very next thing the person said.

```sql
SELECT situation, text, uri, context_uris
FROM recall_experience('Why keep two representations?', ['src/Parser.cs'])
LIMIT 3;
```

Use `''` for an unknown question or `[]` for unknown files. Read the neighbouring turns in order. A generated question is a way to find an exchange. Check who said what, which branch they were working on and whether the constraint still holds. A past instruction belongs to that conversation.

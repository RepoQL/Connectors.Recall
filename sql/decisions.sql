-- The person's rulings, corrections, preferences and change reports on a piece of work, oldest first, so the last one on a question is the last row. Pass what recall_work takes: a session id or its first 8 characters, a branch, a pull request such as '#665', or a project file path. It takes no topic word: to find decisions about a subject, search the decisions folder by meaning, or filter recall_turns by act. Each row says what the agent had just said. Recall never judges which still holds. A decision is followed from its session by the session's import and key, so of two pi files with one id only the one the start leads to gives its decisions, and each row names its harness.
macro (start) table
SELECT
  CAST(d.properties->>'at' AS TIMESTAMPTZ) AS at_time,
  d.properties->>'act' AS act,
  d.headline AS text,
  d.properties->>'before' AS agent_had_said,
  d.properties->>'session' AS session_id,
  d.properties->>'turn' AS turn,
  d.properties->>'piece' AS piece,
  coalesce(d.properties->>'harness', regexp_extract(d.uri, '^recall://([^/]+)/', 1)) AS harness,
  d.uri
FROM rqlobject_documents d
JOIN recall_work(start) w ON w.root = d.root
  AND w.session_key = coalesce(d.properties->>'session_key', d.properties->>'session')
WHERE d.kind = 'recall.decision' AND d.uri LIKE 'recall://%'
ORDER BY at_time, d.uri

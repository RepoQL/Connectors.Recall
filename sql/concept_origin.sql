-- Where a concept came from: the sessions that captured it by name, with the piece of work around them, oldest first. Pass the concept's name. A session's detail expires, and the names of what it captured do not.
macro (name) table
WITH capture AS (
  SELECT DISTINCT d.root,
    coalesce(d.properties->>'session_key', d.properties->>'parent', d.properties->>'transcript') AS session_key
  FROM rqlobject_documents d
  WHERE d.kind IN ('recall.session', 'recall.subagent') AND d.uri LIKE 'recall://%'
    AND list_contains(CAST(d.properties->'captured' AS VARCHAR[]), name)
),
work AS (
  SELECT DISTINCT s.root, coalesce(s.piece, s.session_key) AS work
  FROM recall_sessions s JOIN capture c ON c.root = s.root AND c.session_key = s.session_key
)
SELECT s.session_id, EXISTS (SELECT 1 FROM capture c WHERE c.root = s.root AND c.session_key = s.session_key) AS captured_it, s.started, s.ended, s.headline, s.joined, s.content, s.uri
FROM recall_sessions s JOIN work w ON w.root = s.root AND coalesce(s.piece, s.session_key) = w.work
ORDER BY s.started

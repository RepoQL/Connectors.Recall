-- What happened between two instants, oldest first: sessions started, compactions, pull requests acted on, pull requests landed or closed, the person's rulings and corrections, and interruptions, each with its session and address. Pass timestamps, such as now() - INTERVAL 7 DAY and now(); a null is open-ended.
macro (from_time, to_time) table
WITH events AS (
  SELECT started AS at_time, 'session started' AS what, session_id, headline AS text, uri FROM recall_sessions
  UNION ALL
  SELECT CAST(n.properties->>'at' AS TIMESTAMPTZ), 'compaction', d.properties->>'session', NULL, n.uri
  FROM rqlobject_nodes n JOIN rqlobject_documents d ON d.id = n.document_id AND d.uri = n.document_uri
  WHERE n.kind = 'recall.compaction' AND d.uri LIKE 'recall://%' AND n.document_kind IN ('recall.session', 'recall.subagent', 'recall.part')
  UNION ALL
  SELECT at_time, 'pull request ' || replace(a.action, '_', ' '), session_id, '#' || CAST(a.pull AS VARCHAR) || ' · ' || input, uri
  FROM (
    SELECT CAST(n.properties->>'at' AS TIMESTAMPTZ) AS at_time, d.properties->>'session' AS session_id, n.properties->>'input' AS input, n.uri,
      unnest(CAST(n.properties->'pr_actions' AS STRUCT(pull INTEGER, action VARCHAR)[])) AS a
    FROM rqlobject_nodes n JOIN rqlobject_documents d ON d.id = n.document_id AND d.uri = n.document_uri
    WHERE n.kind = 'recall.call' AND d.uri LIKE 'recall://%' AND n.document_kind IN ('recall.session', 'recall.subagent', 'recall.part')
      AND (n.properties->'pr_actions') IS NOT NULL
  )
  WHERE a.action IS NOT NULL AND a.action NOT IN ('merged', 'closed')
  UNION ALL
  SELECT CAST(n.properties->>'at' AS TIMESTAMPTZ), 'pull request ' || replace(n.properties->>'pr_action', '_', ' '), d.properties->>'session', '#' || CAST(CAST(n.properties->'pulls' AS INTEGER[])[1] AS VARCHAR) || ' · ' || (n.properties->>'input'), n.uri
  FROM rqlobject_nodes n JOIN rqlobject_documents d ON d.id = n.document_id AND d.uri = n.document_uri
  WHERE n.kind = 'recall.call' AND d.uri LIKE 'recall://%' AND n.document_kind IN ('recall.session', 'recall.subagent', 'recall.part')
    AND (n.properties->'pr_actions') IS NULL
    AND (n.properties->>'pr_action') IS NOT NULL AND (n.properties->>'pr_action') NOT IN ('merged', 'closed')
  UNION ALL
  SELECT at_time, 'pull request ' || state, session_id, repo || '#' || CAST(pull AS VARCHAR), uri FROM recall_landed
  UNION ALL
  SELECT at_time, act, session_id, text, uri FROM recall_turns WHERE act IN ('ruling', 'correction')
  UNION ALL
  SELECT at_time, 'interruption', session_id, text, uri FROM recall_turns WHERE kind = 'interrupt'
)
SELECT at_time, what, session_id, text, uri
FROM events
WHERE (from_time IS NULL OR at_time >= from_time) AND (to_time IS NULL OR at_time < to_time)
ORDER BY at_time

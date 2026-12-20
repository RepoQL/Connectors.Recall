-- Which sessions touched these project files? Pass a list of exact relative paths. Each session includes its subagents and ranks by distinct overlap, then recency. Filter matched_count = requested_count for all files. Open evidence_uris in matched_paths order. Read and edit paths describe requests, including failed calls and literal Codex exec arguments. After call expiry only bounded turn mentions remain.
macro (project_files) table
WITH wanted AS (
  SELECT DISTINCT regexp_replace(replace(p, chr(92), '/'), '^(file:///|\./)', '') AS path
  FROM (SELECT unnest(CAST(project_files AS VARCHAR[])) AS p)
  WHERE p IS NOT NULL AND trim(p) <> ''
),
events AS (
  SELECT root, session_key, at_time, uri, unnest(files) AS hint FROM recall_calls
  UNION ALL
  SELECT root, session_key, at_time, uri, {'path': unnest(paths), 'access': 'turn'} FROM recall_turns
),
matches AS (
  SELECT root, session_key, w.path,
         bool_or(hint.access = 'read') AS was_read, bool_or(hint.access = 'edit') AS was_edit,
         max(at_time) AS last_at,
         first(uri ORDER BY hint.access = 'turn', at_time DESC, uri) AS evidence
  FROM events JOIN wanted w ON hint.path = w.path
  GROUP BY root, session_key, w.path
),
ranked AS (
  SELECT root, session_key, count(*) AS matched_count, (SELECT count(*) FROM wanted) AS requested_count,
         list(path ORDER BY path) AS matched_paths,
         coalesce(list(path ORDER BY path) FILTER (WHERE was_read), []) AS read_paths,
         coalesce(list(path ORDER BY path) FILTER (WHERE was_edit), []) AS edit_paths,
         list(evidence ORDER BY path) AS evidence_uris, max(last_at) AS last_at
  FROM matches GROUP BY root, session_key
)
SELECT r.*, s.harness, s.session_id, s.headline, s.uri
FROM ranked r JOIN recall_sessions s USING (root, session_key)
ORDER BY matched_count DESC, last_at DESC, r.root, r.session_key

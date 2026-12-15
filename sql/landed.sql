-- Every pull request a session showed merged or closed, newest first: its number and repository, its state, the first instant shown, and the session and call that showed it. A merge counts from a commit title in a log of the default branch, a gh pr merge that succeeded and was not --auto, or a merged state that gh pr view, gh pr list or the desktop app's get_status printed for that pull request. A merge no session saw is not here.
view
SELECT
  CAST(n.properties->>'pull' AS INTEGER) AS pull,
  n.properties->>'repo' AS repo,
  n.properties->>'state' AS state,
  CAST(n.properties->>'at' AS TIMESTAMPTZ) AS at_time,
  n.properties->>'session' AS session_id,
  n.properties->>'transcript' AS transcript,
  n.properties->>'call' AS call,
  n.root,
  n.uri
FROM rqlobject_nodes n
WHERE n.kind = 'recall.landed' AND n.document_uri LIKE 'recall://%' AND n.document_kind = 'recall.landed-month'
ORDER BY at_time DESC, pull

-- Each kind of tool error recall has seen, most frequent first: its signature and tool, how often and in how many sessions, each session counted by its import and its key, with a subagent counted as its session, when it was first and last seen, an example, how often something aimed at the same thing resolved it, and the tool that usually did.
view
SELECT
  c.error_signature, c.tool,
  count(*) AS times,
  count(DISTINCT [c.root, c.session_key]) AS sessions,
  min(c.at_time) AS first_seen,
  max(c.at_time) AS last_seen,
  arg_max(c.error, c.at_time) AS example,
  count(*) FILTER (WHERE c.resolved_by IS NOT NULL) AS resolved,
  mode(r.tool) AS usually_resolved_with
FROM recall_calls c
LEFT JOIN recall_calls r ON r.root = c.root AND r.transcript = c.transcript AND r.call = c.resolved_by
WHERE c.outcome = 'error' AND c.error_signature IS NOT NULL
GROUP BY c.error_signature, c.tool
ORDER BY times DESC, c.tool, c.error_signature

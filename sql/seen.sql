-- Earlier failed calls whose error matches a pattern, newest first: pass a stretch of the error, with % and _ as ILIKE reads them, and leave out what varies. Each row has the addresses of what failed, what resolved it, the edits that were its fix, and what was tried next when nothing did: read each one with recall_content. Up to 600 characters of each error are searched (for long shell output, the exit status and trailing diagnostic excerpt rather than leading stdout), and calls past 90 days have expired.
macro (pattern) table
SELECT
  c.at_time, c.session_id, c.tool, c.error, c.error_signature, c.content,
  c.uri AS failed,
  r.uri AS resolved,
  r.tool AS resolved_with,
  list_transform(c.fix, f -> regexp_replace(c.uri, 'c[0-9]+$', f)) AS fixes,
  n.uri AS tried_next
FROM recall_calls c
LEFT JOIN recall_calls r ON r.root = c.root AND r.transcript = c.transcript AND r.call = c.resolved_by
LEFT JOIN recall_calls n ON n.root = c.root AND n.transcript = c.transcript AND n.call = c.next_try
WHERE c.outcome = 'error' AND c.error ILIKE '%' || pattern || '%'
ORDER BY c.at_time DESC

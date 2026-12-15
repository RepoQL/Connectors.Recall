-- Each first attempt with a tool that failed, found nothing, came back weak or was declined, newest first, beside what resolved it: a later answer in the same agent turn aimed at the same thing, with the edits before it as its fix. When nothing did, next_try is the next answer from the same tool, a candidate that is never a fix.
view
SELECT
  c.at_time, c.session_id, c.tool, c.outcome, c.input AS attempt, c.error, c.error_signature,
  c.resolved_by IS NOT NULL AS resolved, c.resolved_by, r.tool AS resolved_with, r.input AS resolved_input,
  c.fix, c.next_try, n.input AS next_input,
  c.uri, r.uri AS resolved_uri, n.uri AS next_uri
FROM recall_calls c
LEFT JOIN recall_calls r ON r.root = c.root AND r.transcript = c.transcript AND r.call = c.resolved_by
LEFT JOIN recall_calls n ON n.root = c.root AND n.transcript = c.transcript AND n.call = c.next_try
WHERE c.first_attempt AND c.outcome IN ('error', 'empty', 'weak', 'rejected')
ORDER BY c.at_time DESC

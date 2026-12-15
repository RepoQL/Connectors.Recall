-- Error signatures that were met and resolved in two or more separate pieces of work, most pieces first: the same failure worked through again. A question asked again is found by searching turns, not by this view.
view
SELECT error_signature, tool, count(DISTINCT root || piece) AS pieces, count(*) AS times, arg_max(error, at_time) AS example, max(at_time) AS last_seen
FROM recall_calls
WHERE outcome = 'error' AND error_signature IS NOT NULL AND resolved_by IS NOT NULL AND piece IS NOT NULL
GROUP BY error_signature, tool
HAVING count(DISTINCT root || piece) >= 2
ORDER BY pieces DESC, times DESC, tool, error_signature

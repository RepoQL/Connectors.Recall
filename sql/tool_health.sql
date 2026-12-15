-- For each tool, between two instants: its calls, how many were first attempts and how often a first attempt worked, its errors, empty, weak and declined results, and how many of its failed calls something aimed at the same thing resolved, and did not. Pass timestamps, such as now() - INTERVAL 7 DAY and now(); a null is open-ended. Run it for two periods to compare before and after a change.
macro (from_time, to_time) table
SELECT
  tool,
  count(*) AS calls,
  count(*) FILTER (WHERE first_attempt) AS first_attempts,
  round(avg(CASE WHEN first_attempt THEN CAST(outcome = 'answer' AS INTEGER) END), 3) AS first_attempt_success,
  count(*) FILTER (WHERE outcome = 'error') AS errors,
  count(*) FILTER (WHERE outcome = 'empty') AS empty,
  count(*) FILTER (WHERE outcome = 'weak') AS weak,
  count(*) FILTER (WHERE outcome = 'rejected') AS declined,
  count(*) FILTER (WHERE outcome IN ('error', 'empty', 'weak', 'rejected') AND resolved_by IS NOT NULL) AS resolved,
  count(*) FILTER (WHERE outcome IN ('error', 'empty', 'weak', 'rejected') AND resolved_by IS NULL) AS unresolved
FROM recall_calls
WHERE (from_time IS NULL OR at_time >= from_time) AND (to_time IS NULL OR at_time < to_time)
GROUP BY tool
ORDER BY calls DESC, tool

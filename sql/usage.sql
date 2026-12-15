-- Each tool call that read recall, newest first, with the tools of the next three calls the session made in the same agent turn: how often sessions drew on recall, and what they did next.
view
WITH ordered AS (
  SELECT c.*,
    lead(c.tool, 1) OVER w AS next_1, lead(c.tool, 2) OVER w AS next_2, lead(c.tool, 3) OVER w AS next_3,
    lead(c.turn, 1) OVER w AS turn_1, lead(c.turn, 2) OVER w AS turn_2, lead(c.turn, 3) OVER w AS turn_3
  FROM recall_calls c
  WINDOW w AS (PARTITION BY c.root, c.transcript ORDER BY c.call)
)
SELECT at_time, session_id, tool, input,
  CASE WHEN turn_1 IS NOT DISTINCT FROM turn THEN next_1 END AS next_1,
  CASE WHEN turn_2 IS NOT DISTINCT FROM turn THEN next_2 END AS next_2,
  CASE WHEN turn_3 IS NOT DISTINCT FROM turn THEN next_3 END AS next_3,
  uri
FROM ordered
WHERE input LIKE '%recall://%' OR input LIKE '%recall\_%' ESCAPE '\'
ORDER BY at_time DESC

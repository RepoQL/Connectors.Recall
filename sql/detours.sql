-- Each shell search, read or history call aimed inside the project, newest first, and whether a tool call that failed or found nothing came just before it in the same agent turn: a detour after a failure is a tool that let the agent down, and one without is the agent's habit.
view
SELECT at_time, session_id, shell_class, target, after_failure, input AS command, uri
FROM recall_calls
WHERE detour
ORDER BY at_time DESC

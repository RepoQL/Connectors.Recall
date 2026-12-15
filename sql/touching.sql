-- The tool calls that named files matching a glob, newest first, with the first matching path, the session and the call's address. A glob tests up to eight paths per call from file tools, shell commands or RepoQL addresses. For a Codex patch you can search for either name of a moved file. Try '**/RqlObjectParser.cs' or '*/src/L1/*'. A shell path is read by rule from the command's words, so a command that reached a file through a variable or a glob is not listed.
macro (pattern) table
SELECT at_time, session_id, tool, matched[1] AS path, outcome, uri
FROM (
  SELECT c.*, list_filter(c.paths, p -> p GLOB pattern OR p GLOB ('*/' || pattern)) AS matched
  FROM recall_calls c
)
WHERE len(matched) > 0
ORDER BY at_time DESC

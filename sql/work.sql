-- The piece of work through a starting point, its sessions oldest first, each with why it joined, its headline, open items and next step. Pass a session id or its first 8 characters, a branch, a pull request number such as '#665', or a project file path such as 'src/Foo.cs'. A pull request leads to the sessions that opened or pushed to it, and to one that only named it when none in its import did. Each import is judged on its own, and each row names its harness, its root and its session's key. A file leads to sessions whose calls list it in recall_calls.paths, including subagent calls. Each call lists up to eight paths.
macro (start) table
WITH pull AS (
  SELECT TRY_CAST(substr(start, 2) AS INTEGER) AS number WHERE starts_with(start, '#')
),
touched AS (
  SELECT DISTINCT c.root, c.session_key FROM recall_calls c WHERE len(list_filter(c.paths, p -> p LIKE '%' || start)) > 0
),
anchor AS (
  SELECT DISTINCT s.root, coalesce(s.piece, s.session_key) AS work
  FROM recall_sessions s
  WHERE starts_with(s.session_id, start)
     OR s.session_key = start
     OR list_contains(s.branches, start)
     OR list_contains(s.work_pulls, (SELECT number FROM pull))
     OR (list_contains(s.pulls, (SELECT number FROM pull))
         AND NOT EXISTS (SELECT 1 FROM recall_sessions o WHERE o.root = s.root AND list_contains(o.work_pulls, (SELECT number FROM pull))))
     OR EXISTS (SELECT 1 FROM touched t WHERE t.root = s.root AND t.session_key = s.session_key)
)
SELECT s.session_id, s.started, s.ended, s.state, s.joined, s.headline, s.structure, s.open_items, s.next_step, s.branches, s.pulls, s.merged,
  s.harness, s.root, s.session_key, s.uri
FROM recall_sessions s JOIN anchor a ON a.root = s.root AND coalesce(s.piece, s.session_key) = a.work
ORDER BY s.started

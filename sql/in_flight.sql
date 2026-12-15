-- The pieces of work unfinished and active in the last `days` days (7 when null): a session is live, a pull request has not landed or closed, or the piece has no pull request and its latest session left something open. Each row has the latest session's headline, open items and next step, when the work last moved, how many sessions it took, its branches and pull requests, and those not landed. A merge no session has printed keeps a piece listed.
macro (days) table
WITH pieces AS (
  SELECT s.*, coalesce(s.piece, s.session_key) AS work FROM recall_sessions s
),
rollup AS (
  SELECT work, root,
    max(ended) AS last_moved,
    count(*) AS sessions,
    bool_or(state = 'live') AS live,
    list_distinct(flatten(list(branches))) AS branches,
    list_distinct(flatten(list(pulls))) AS pulls,
    arg_max(session_key, ended) AS latest_key
  FROM pieces
  GROUP BY work, root
),
unlanded AS (
  SELECT p.work, p.root, list_sort(list(p.pull)) AS pulls
  FROM (SELECT work, root, unnest(pulls) AS pull FROM rollup) p
  LEFT JOIN recall_landed l ON l.root = p.root AND l.pull = p.pull
  WHERE l.pull IS NULL
  GROUP BY p.work, p.root
)
SELECT r.work AS piece, s.session_id AS latest_session, s.started, r.last_moved, s.state, s.headline, s.open_items, s.next_step,
  r.sessions, r.branches, r.pulls, coalesce(u.pulls, CAST([] AS INTEGER[])) AS unlanded, s.uri
FROM rollup r
JOIN pieces s ON s.root = r.root AND s.session_key = r.latest_key AND s.work = r.work
LEFT JOIN unlanded u ON u.work = r.work AND u.root = r.root
WHERE r.last_moved >= now() - to_days(CAST(coalesce(days, 7) AS INTEGER))
  AND (r.live OR len(u.pulls) > 0 OR (len(r.pulls) = 0 AND len(s.open_items) > 0))
ORDER BY r.last_moved DESC

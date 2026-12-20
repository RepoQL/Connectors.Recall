-- Every tool call of every recall session and subagent: its session, turn and time, the tool and its server, what it was asked (input: its first 600 characters), its outcome (answer, empty, weak, error, rejected or pending), the error and its signature, whether it was a first attempt, what resolved it (a later answer in the same agent turn aimed at the same thing), what was tried next when nothing did, the edits that were its fix, what a test or build run printed (failed, passed or unknown), a shell call's class and target, whether it was a detour, the files it named (a file tool's paths, a shell command's path words, or a RepoQL address without its fragment and modifier, eight at most) and the pull requests it named, whether its full content is published, pending, expired or gone (content holds that one word and no text), and its address, with its import's root, its harness, its session's key, which a subagent's calls share with their session, and its family: shell, read, edit or search for a harness's own shell, file and search tools, and empty for any other, an MCP server's tool included. For a Codex patch, the input column names the first file. The paths column lists the first eight distinct paths in patch order, counting the source and destination of a move separately. recall_content reads what the call was asked and what it returned. A subagent's calls are rows here beside its session's, each with agent- in its transcript, so a count of a session's own calls leaves those out. The files list pairs exact project paths with read, edit or mention intent, including static Codex exec arguments. Inspect the outcome and content before inferring an effect. Call rows leave after 90 days.
view
SELECT
  d.properties->>'session' AS session_id,
  d.properties->>'transcript' AS transcript,
  d.properties->>'piece' AS piece,
  n.key AS call,
  n.properties->>'turn' AS turn,
  CAST(n.properties->>'at' AS TIMESTAMPTZ) AS at_time,
  n.properties->>'tool' AS tool,
  n.properties->>'server' AS server,
  n.properties->>'input' AS input,
  n.properties->>'outcome' AS outcome,
  n.properties->>'error' AS error,
  n.properties->>'signature' AS error_signature,
  CAST(n.properties->>'result_chars' AS BIGINT) AS result_chars,
  CAST(n.properties->>'first_attempt' AS BOOLEAN) AS first_attempt,
  n.properties->>'resolved_by' AS resolved_by,
  n.properties->>'next_try' AS next_try,
  CAST(n.properties->'fix' AS VARCHAR[]) AS fix,
  n.properties->>'printed' AS printed,
  n.properties->>'shell_class' AS shell_class,
  n.properties->>'target' AS target,
  CAST(n.properties->>'detour' AS BOOLEAN) AS detour,
  CAST(n.properties->>'after_failure' AS BOOLEAN) AS after_failure,
  CAST(n.properties->'paths' AS VARCHAR[]) AS paths,
  CAST(n.properties->'pulls' AS INTEGER[]) AS pulls,
  n.properties->>'pr_action' AS pr_action,
  n.properties->>'content_state' AS content,
  n.root,
  coalesce(d.properties->>'harness', regexp_extract(d.uri, '^recall://([^/]+)/', 1)) AS harness,
  coalesce(d.properties->>'session_key', d.properties->>'parent', d.properties->>'transcript') AS session_key,
  nullif(n.properties->>'family', '') AS family,
  n.uri,
  coalesce(CAST(n.properties->'files' AS STRUCT(path VARCHAR, access VARCHAR)[]), []) AS files
FROM rqlobject_nodes n JOIN rqlobject_documents d ON d.id = n.document_id AND d.uri = n.document_uri
WHERE n.kind = 'recall.call' AND d.uri LIKE 'recall://%' AND n.document_kind IN ('recall.session', 'recall.subagent', 'recall.part')
ORDER BY d.uri, n.key

-- Every turn of every recall session and subagent, oldest first within each: its session, time, speaker (person or agent), kind (typed, command, interrupt, brief or reply), what a typed message was for when a model judged it (act: ruling, correction, preference, instruction, question, change_report or other, and empty for a turn not typed, the message that opens a session another session started, and one the model has not read yet), its text (a 300-character preview, with up to 4,000 characters at the turn URI and full raw text in recall_content while published), its full length, whether its full content is published, pending, expired or gone, and its address, with its import's root, its harness and its session's key, which a subagent's turns share with their session. A brief is the first message of a subagent, or of a session another session started with its background: an agent wrote it, and it is the person's turn only in that it opens the conversation. A subagent's transcript holds agent- and numbers its turns from t0001 again, so a turn is one row only by transcript and turn together. Both speakers' turns survive expiry. Paths are project-relative mentions from the investigation. Confirm any edit separately.
view
SELECT
  d.properties->>'session' AS session_id,
  d.properties->>'transcript' AS transcript,
  n.key AS turn,
  CAST(n.properties->>'at' AS TIMESTAMPTZ) AS at_time,
  n.properties->>'speaker' AS speaker,
  n.properties->>'turn_kind' AS kind,
  n.properties->>'act' AS act,
  n.properties->>'text' AS text,
  CAST(n.properties->>'chars' AS INTEGER) AS chars,
  n.properties->>'content_state' AS content,
  n.root,
  coalesce(d.properties->>'harness', regexp_extract(d.uri, '^recall://([^/]+)/', 1)) AS harness,
  coalesce(d.properties->>'session_key', d.properties->>'parent', d.properties->>'transcript') AS session_key,
  n.uri,
  coalesce(TRY_CAST(n.properties->'paths' AS VARCHAR[]), []::VARCHAR[]) AS paths
FROM rqlobject_nodes n JOIN rqlobject_documents d ON d.id = n.document_id AND d.uri = n.document_uri
WHERE n.kind = 'recall.turn' AND d.uri LIKE 'recall://%' AND n.document_kind IN ('recall.session', 'recall.subagent', 'recall.part')
ORDER BY d.uri, n.key

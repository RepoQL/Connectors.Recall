-- Each concept a hook put in front of a session or subagent, one row per concept: how many times and when first, so what reached a session can be set against what it did. Each survives the session's detail. lookups/hints/<month>.csv lists every hint with its instant.
view
SELECT session_id, transcript, json_extract_string(hint, '$.concept') AS concept,
  CAST(json_extract_string(hint, '$.times') AS INTEGER) AS times,
  CAST(json_extract_string(hint, '$.first_at') AS TIMESTAMPTZ) AS first_at,
  uri
FROM (
  SELECT d.properties->>'session' AS session_id, d.properties->>'transcript' AS transcript, d.uri,
    unnest(CAST(d.properties->'concept_hints' AS JSON[])) AS hint
  FROM rqlobject_documents d
  WHERE d.kind IN ('recall.session', 'recall.subagent') AND d.uri LIKE 'recall://%'
)
ORDER BY first_at, concept

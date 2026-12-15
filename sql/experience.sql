-- What happened when someone faced a similar problem? Pass a question and an array of project-relative file paths, e.g. recall_experience('Where does a search hit point?', ['src/Parser.cs']). Use '' or [] to omit one. Exact file overlaps and shared words are leads only. A situation is a model's question from before the answer. Without one, words in the person's 300-character turn preview still match. Read the turn at uri, the linked exchange at situation_uri and surrounding turns in context_uris (chronological neighbours, which can be on different branches). Check what differs now. For semantic search, explore situations/**.
macro (question, project_files) table
WITH cues AS (
  SELECT list_filter(list_distinct(regexp_extract_all(lower(coalesce(CAST(question AS VARCHAR), '')), '[[:alnum:]_]{3,}')),
           word -> word NOT IN ('the','and','but','are','was','for','from','with','what','when','where','which','how','should','would','could','can','our','this','that','does','have','into','why','will','they','there','about','not','you','its','has','use','using')) AS terms,
         list_transform(coalesce(CAST(project_files AS VARCHAR[]), []::VARCHAR[]), p -> regexp_replace(replace(p, chr(92), '/'), '^(file:///|\./)', '')) AS files
),
situations AS (
  SELECT root, properties->>'transcript' AS transcript, properties->>'turn' AS turn, headline, uri
  FROM rqlobject_documents
  WHERE kind = 'recall.situation' AND uri LIKE 'recall://%/situations/%'
),
exchanges AS (
  SELECT *, list(uri) OVER (PARTITION BY root, transcript ORDER BY CAST(substr(turn, 2) AS BIGINT)
    ROWS BETWEEN 2 PRECEDING AND 2 FOLLOWING) AS context_uris
  FROM recall_turns
),
matches AS (
  SELECT t.root, t.harness, t.session_key, t.transcript, t.turn, t.at_time, t.act,
         s.headline AS situation, t.text, list_sort(list_intersect(t.paths, c.files)) AS shared_paths,
         list_sort(list_intersect(c.terms, regexp_extract_all(lower(concat_ws(' ', s.headline, t.text)), '[[:alnum:]_]{3,}'))) AS matched_terms,
         t.uri, s.uri AS situation_uri, t.context_uris, len(c.terms) AS word_count
  FROM exchanges t CROSS JOIN cues c
  LEFT JOIN situations s ON s.root = t.root AND s.transcript = t.transcript AND s.turn = t.turn
  WHERE t.kind = 'typed'
)
SELECT * EXCLUDE (word_count)
FROM matches
WHERE len(shared_paths) > 0 OR (word_count > 0 AND len(matched_terms) >= least(2, word_count))
ORDER BY len(shared_paths) DESC, len(matched_terms) DESC, act = 'correction' DESC, situation_uri IS NOT NULL DESC, at_time DESC, uri

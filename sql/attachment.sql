-- One attachment body by its SHA-256, the text of an attachment row of recall_content: instructions, hook output or a prompt, stored once however many sessions held it. Two imports can each hold the same body, and it is read whole from one of them: the one whose lookups hold the most of its slices, and of those the first by root. It reads the attachment parts and fails before the first one is published.
macro (sha) table
WITH held AS (
  SELECT f.root, slice, any_value(chars) AS chars, any_value(coalesce(text, '')) AS text
  FROM parquet_data('recall://**/lookups/attachments/' || left(sha, 0) || '*/*.parquet') data
  JOIN Files f ON f.uri = data._source_file
  WHERE body = sha
  GROUP BY 1, 2
),
chosen AS (
  SELECT root FROM held GROUP BY root ORDER BY count(*) DESC, root LIMIT 1
)
SELECT sha AS body, any_value(h.chars) AS chars, string_agg(h.text, '' ORDER BY h.slice) AS text
FROM held h JOIN chosen c ON c.root = h.root
GROUP BY h.root

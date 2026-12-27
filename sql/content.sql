-- The full content of a session, a turn or a call, in order, each item whole and exactly as the transcript held it: messages, thinking, tool input, tool output, and for an attachment the hash recall_attachment reads. Pass a uri from recall_sessions, recall_turns or recall_calls, or a short address such as d32f4756#t0031. A turn's rows are its message and the thinking and calls under it. Call it when the row's content column says published: it fails when no lookup is published for the address, and rows still pending are not in it. Each row names the root of the import its lookup is in, and an address that reaches sessions of two imports returns each import's rows apart. It reads exactly the lookups recall_address lists for the address: an id is matched with its letter case, so daily never reads the lookups of Daily.
macro (address) table
SELECT
  f.root,
  transcript,
  item,
  TRY_CAST(any_value(at_time) AS TIMESTAMPTZ) AS at_time,
  any_value(turn) AS turn,
  any_value(call_key) AS call_key,
  any_value(kind) AS kind,
  any_value(detail) AS detail,
  any_value(chars) AS chars,
  string_agg(coalesce(text, ''), '' ORDER BY slice) AS text
FROM parquet_data(recall_lookup_glob(recall_plain_address(address))) data
JOIN Files f ON f.uri = data._source_file
WHERE (_source_file GLOB split_part(recall_lookup_glob(recall_plain_address(address)), ';', 1)
    OR _source_file GLOB split_part(recall_lookup_glob(recall_plain_address(address)), ';', 2)
    OR _source_file GLOB split_part(recall_lookup_glob(recall_plain_address(address)), ';', 3)
    OR _source_file GLOB split_part(recall_lookup_glob(recall_plain_address(address)), ';', 4)
    OR _source_file GLOB split_part(recall_lookup_glob(recall_plain_address(address)), ';', 5))
  AND (recall_lookup_key(address) = '' OR turn = recall_lookup_key(address) OR call_key = recall_lookup_key(address))
GROUP BY f.root, transcript, item
ORDER BY root, transcript, item

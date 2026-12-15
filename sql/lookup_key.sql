-- The turn or call an address names, such as t0031 or c0148, or an empty text when it names a whole session. A fragment names it, and so does the end of a decision's file name, such as -t0031.rqlobject; a session's file name never does, because a pi id may itself end -t0031.
macro (address)
coalesce(nullif(regexp_extract(address, '#(?:symbol=)?([tc][0-9]+)$', 1), ''), CASE WHEN regexp_matches(regexp_replace(address, '#.*$', ''), '/decisions/[0-9]{4}-[0-9]{2}/[^/]+$') THEN regexp_extract(regexp_replace(address, '#.*$', ''), '-([tc][0-9]+)\.rqlobject$', 1) ELSE '' END)

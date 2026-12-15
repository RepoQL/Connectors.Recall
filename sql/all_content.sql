-- Every row of every session lookup of one month, such as '2026-10', or of every month with '*': one row per item, or per slice of a long one, in no set order, so join a long item's slices by transcript, item and slice. Each row names the root of the import its lookup is in. Filter this as a table, for a maintainer's own SQL. Prefer one month and project only the columns you need from Parquet. A macro with no argument cannot be registered, because a URI that is fixed in its body is resolved when the macro is created.
macro (month) table
SELECT f.root, transcript, item, slice, TRY_CAST(at_time AS TIMESTAMPTZ) AS at_time, turn, call_key, kind, detail, chars, text, _source_file AS lookup
FROM parquet_data('recall://**/lookups/sessions/' || month || '/*.parquet') data
JOIN Files f ON f.uri = data._source_file

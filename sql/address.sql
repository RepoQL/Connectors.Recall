-- Where an address leads without reading a lookup: the lookup glob, the turn or call it names, and each published lookup that glob reaches, in any import and harness, one row for each session's part, so an address that could mean several sessions lists each. An address with no row here has no published lookup, and recall_content would fail on it.
macro (address) table
SELECT address, recall_lookup_glob(recall_plain_address(address)) AS lookup, recall_lookup_key(address) AS key, f.uri AS file
FROM Files f
WHERE f.uri GLOB split_part(recall_lookup_glob(recall_plain_address(address)), ';', 1)
   OR f.uri GLOB split_part(recall_lookup_glob(recall_plain_address(address)), ';', 2)
   OR f.uri GLOB split_part(recall_lookup_glob(recall_plain_address(address)), ';', 3)
   OR f.uri GLOB split_part(recall_lookup_glob(recall_plain_address(address)), ';', 4)
   OR f.uri GLOB split_part(recall_lookup_glob(recall_plain_address(address)), ';', 5)
ORDER BY f.uri

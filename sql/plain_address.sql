-- An address as the index holds it. Recall prints a URI with its path percent-encoded, as My%20projects, and a view's uri column gives the folder's own name, as My projects. Both reach the same files. A short address or an id is left as it is.
macro (address)
CASE WHEN starts_with(address, 'recall://') THEN url_decode(address) ELSE address END

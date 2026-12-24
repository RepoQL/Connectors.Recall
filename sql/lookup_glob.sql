-- The URI glob of the session lookups an address reaches: the address of a session, turn, call or decision as a view's uri column gives it, a session id or transcript id in full, or a short one such as d32f4756#t0031 or d32f4756.agent-ab12cd34#c0002. A session and each of its subagents have lookups of their own. A pi session's files hold its whole key, with each dot written as a tilde: its key, such as incident@2, reaches that session, its id, such as incident or incident.part2, reaches every session with that id, and eight or more of its leading characters reach every session whose id starts with them and goes on past them without a dot. Codex and Antigravity files use the full UUID. A bare UUID or eight-character prefix can match Claude Code, pi, Codex and Antigravity, so their globs are joined by semicolons. A Hermes id has many forms, so every bare address also reaches the Hermes sessions it names, by the same rules as a pi id. A session URI always stays in its own import.
macro (address)
CASE WHEN starts_with(address, 'recall://pi/') OR starts_with(address, 'recall://codex/') OR starts_with(address, 'recall://antigravity/') OR starts_with(address, 'recall://hermes/')
       OR (NOT starts_with(address, 'recall://') AND NOT regexp_full_match(split_part(address, '#', 1), '[0-9a-f]{8}(-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?([/.]agent-[A-Za-z0-9_-]+)?'))
THEN CASE WHEN regexp_matches(regexp_replace(address, '#.*$', ''), '^recall://.*/(?:sessions|decisions)/[0-9]{4}-[0-9]{2}/[^/]+$')
  THEN regexp_extract(regexp_replace(address, '#.*$', ''), '^(recall://.*/)(?:sessions|decisions)/[0-9]{4}-[0-9]{2}/[^/]+$', 1)
    || 'lookups/sessions/*/????-??-??-'
    || CASE WHEN regexp_matches(regexp_replace(address, '#.*$', ''), '/decisions/[0-9]{4}-[0-9]{2}/[^/]+$')
         THEN regexp_extract(regexp_replace(address, '#.*$', ''), '/decisions/[0-9]{4}-[0-9]{2}/[0-9]{4}-[0-9]{2}-[0-9]{2}-([^./]+)-[tc][0-9]+\.rqlobject$', 1)
         ELSE regexp_extract(regexp_replace(address, '#.*$', ''), '/sessions/[0-9]{4}-[0-9]{2}/[0-9]{4}-[0-9]{2}-[0-9]{2}-([^./]+)[^/]*$', 1) END
    || '.p*.parquet'
  ELSE 'recall://pi/**/lookups/sessions/*/????-??-??-'
    || regexp_replace(regexp_replace(address, '#.*$', ''), '\.', '~', 'g')
    || CASE WHEN contains(address, '@') THEN '.p*.parquet'
         WHEN length(regexp_replace(address, '#.*$', '')) >= 8 THEN '[!~]*.parquet'
         ELSE '[.@]*.parquet' END
  END
ELSE coalesce(nullif(regexp_extract(regexp_replace(address, '#.*$', ''), '^(recall://.*/)(?:sessions|decisions)/[0-9]{4}-[0-9]{2}/[^/]+$', 1), ''), 'recall://claude/**/')
  || 'lookups/sessions/*/*-'
  || regexp_extract(
       regexp_replace(regexp_replace(regexp_replace(address, '#.*$', ''),
         '([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '\1'),
         '[/.]agent-([A-Za-z0-9_-]{1,8})[A-Za-z0-9_-]*', '.agent-\1'),
       '([0-9a-f]{8}(?:\.agent-[A-Za-z0-9_-]+?)?)(?:-[tc][0-9]+)?(?:\.part[0-9]+)?(?:\.rqlobject)?$', 1)
  || '.p*.parquet'
  || CASE WHEN starts_with(address, 'recall://') THEN ''
       ELSE ';recall://pi/**/lookups/sessions/*/????-??-??-' || regexp_replace(regexp_replace(address, '#.*$', ''), '\.', '~', 'g') || '[!~]*.parquet' END
END
|| CASE WHEN regexp_full_match(split_part(address, '#', 1), '[0-9a-f]{8}(?:-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?(?:[/.]agent-[0-9a-f-]{8,36})?(?:@[0-9]+)?')
        THEN ';recall://codex/**/lookups/sessions/*/????-??-??-' || regexp_replace(split_part(address, '#', 1), '^.*[/.]agent-', '')
          || CASE WHEN contains(address, '@') THEN '.p*.parquet' ELSE '*.p*.parquet' END
          || ';recall://antigravity/**/lookups/sessions/*/????-??-??-' || regexp_replace(split_part(address, '#', 1), '^.*[/.]agent-', '')
          || CASE WHEN contains(address, '@') THEN '.p*.parquet' ELSE '*.p*.parquet' END
        ELSE '' END
|| CASE WHEN starts_with(address, 'recall://') THEN ''
        ELSE ';recall://hermes/**/lookups/sessions/*/????-??-??-' || regexp_replace(regexp_replace(split_part(address, '#', 1), '^.*[/.]agent-', ''), '\.', '~', 'g')
          || CASE WHEN contains(address, '@') THEN '.p*.parquet'
               WHEN length(split_part(address, '#', 1)) >= 8 THEN '[!~]*.parquet'
               ELSE '[.@]*.parquet' END END

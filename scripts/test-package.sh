#!/usr/bin/env bash
# Verify the bytes users install, including tests that synthesize large or compressed inputs.
set -euo pipefail
cd "$(dirname "$0")/.."
export RECALL_MODULE="${1:?Pass the .nupkg to verify}"
[[ -f "$RECALL_MODULE" && "$RECALL_MODULE" == *.nupkg ]] || { echo "Missing package $RECALL_MODULE" >&2; exit 1; }
export RQL="${RQL:-rql}"
for suite in example/suite.json suite*.json; do
  echo "Testing $suite"
  "$RQL" connector test "$RECALL_MODULE" --fixtures "$suite"
done
node --test --test-concurrency=1 tests/integration/*.test.mjs

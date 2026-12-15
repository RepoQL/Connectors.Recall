#!/usr/bin/env bash
# The same fast checks run on a laptop and on a clean public runner.
set -euo pipefail
cd "$(dirname "$0")/.."
node --test tests/*.test.mjs

# Generate into a fresh directory. Never rewrite someone's working copy to check it.
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp fixtures.gen.mjs "$work"
node "$work/fixtures.gen.mjs"
for folder in fixtures/*; do
  case "$folder" in fixtures/codex|fixtures/reports|fixtures/reports-late|fixtures/ruled) continue ;; esac
  diff -ru "$folder" "$work/$folder"
done
for folder in "$work"/fixtures/*; do
  [[ -d "fixtures/$(basename "$folder")" ]] || { echo "Missing generated fixture folder $folder" >&2; exit 1; }
done

for tool in bash zsh rg jq grep awk sed; do
  command -v "$tool" >/dev/null || { echo "Install $tool for the command comparisons" >&2; exit 1; }
done
node tests/shell-oracle.mjs
node tests/paths-oracle.mjs

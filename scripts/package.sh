#!/usr/bin/env bash
# Build once. Only copy the verified package and its checksum into dist.
set -euo pipefail
cd "$(dirname "$0")/.."
commit=$(git rev-parse HEAD)
# Stamp a fork with its own source. Never copy credentials from a remote URL into public metadata.
slug=${GITHUB_REPOSITORY:-}
if [[ -z "$slug" ]]; then
  origin=$(git config --get remote.origin.url || true)
  case "$origin" in
    git@github.com:*) slug=${origin#git@github.com:} ;;
    https://github.com/*) slug=${origin#https://github.com/} ;;
  esac
  slug=${slug%.git}
fi
[[ "$slug" =~ ^[a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+$ ]] ||
  { echo 'Set GITHUB_REPOSITORY to owner/repository for the source URL.' >&2; exit 1; }
repo="https://github.com/$slug"
git diff --quiet HEAD -- connector.ts manifest.yaml README.md help sql ||
  { echo 'Commit the connector files before stamping a source commit into the package.' >&2; exit 1; }
if [[ -n $(git ls-files --others -- 'sql/*.sql' 'help/*.md') ]]; then
  echo 'Commit new SQL and help files before building a release.' >&2
  exit 1
fi
mkdir -p dist
work=$(mktemp -d "$PWD/dist/build.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
"${RQL:-rql}" connector pack connector.ts --out "$work" --repository "$repo" --commit "$commit"
packages=("$work"/*.nupkg)
[[ ${#packages[@]} == 1 && -f "${packages[0]}" ]] || { echo 'Expected one connector package' >&2; exit 1; }
package=${packages[0]}
python3 scripts/inspect-package.py "$package" "$repo" "$commit" "${1:-}"
bash scripts/test-package.sh "$package"
(cd "$work" && shasum -a 256 ./*.nupkg > SHA256SUMS)
cp "$package" "$work/SHA256SUMS" dist/
echo "Verified dist/$(basename "$package")"

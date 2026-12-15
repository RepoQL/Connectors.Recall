# Working on Recall

## Start with one exchange

Clone the repository and use Node.js 24 or newer. There are no npm dependencies. This command runs the reader on the [same conversation as the README](example/suite.json) and checks who said what. It also tries a sibling directory and an automatic review replay.

```sh
node --test tests/example.test.mjs
```

With a RepoQL 2.0 build that supports Parquet, follow the same conversation through the database, renderer and public query.

```sh
rql connector test connector.ts --fixtures example/suite.json
```

If someone has to read private database rows to answer your example, improve the connector's output first. [Designing around a question](docs/design.md) explains the trade-offs. [Adding a reader](docs/harnesses.md) covers new session formats.

## Check a change

Run these commands from the repository root. The scripts support macOS and Linux. Use Bash, Zsh, ripgrep, jq, grep, sed and awk for the command comparisons. On Ubuntu install missing tools with `sudo apt-get install zsh ripgrep jq`.

```sh
bash scripts/check.sh
```

The fast checks run Node tests, check links, regenerate fixtures in a temporary directory and compare command parsing with real programs. The shell tests replace `gh` with a local recorder. Differences between Bash and Zsh are reported. A scan that agrees with neither fails the check.

| Change | Check it first with |
| --- | --- |
| Who said what, or which paths a call names | `node --test tests/example.test.mjs` |
| Picking evidence, pairing replies or joining sessions | `node --test tests/summary.test.mjs` |
| Claude Code, Codex or pi imports | `rql connector test connector.ts --fixtures suite.json`, `suite.codex.json` or `suite.pi.json` |
| Parser options and shell quoting | `node tests/paths-oracle.mjs` and `node tests/shell-oracle.mjs` |

Use synthetic transcripts only. Never attach your session folder, a real lookup, a token or a customer's data to a pull request or issue. To change a generated case, edit `fixtures.gen.mjs` and run `node fixtures.gen.mjs`. The Codex, report and ruling directories are hand-written.

## Test what ships

Commit your changes first so the package can name its source. The package uses the GitHub origin of your clone. If you use a different remote, set `GITHUB_REPOSITORY=owner/repository`. Use Python 3, `shasum` and a compatible `rql` on PATH, or set `RQL` to its absolute path.

```sh
bash scripts/package.sh
```

The script packs once, checks the metadata, every bundled page and SQL file, then tests the actual `.nupkg`. It runs the example, every root `suite*.json` and the synthetic compression, expiry and multipart cases. Find the verified package and checksum in `dist/`. To replay someone else's build, run `bash scripts/test-package.sh /path/to/package.nupkg`.

The [workflow](.github/workflows/verify.yml) runs on pull requests and main. It resolves the public CLI version once per run. While the public release is 1.x the package job is explicitly skipped and tags fail. The first public 2.x release enables package verification on the next run. Maintainers can pin a public version with the `RQL_VERSION` repository variable and start a manual run. A manual run never publishes.

## Release a version

1. Change the package version in [manifest.yaml](manifest.yaml). A fork should use its own package ID. Keep permissions, retention and [startup guidance](help/recall.concept.md) in sync with what people approve at installation.
2. Wait for both the source and package jobs to pass on main. Check the commit and download the artifact if you want to inspect it.
3. Push an annotated `v<version>` tag on that commit. The tag pipeline rebuilds from that commit and checks the tag against the package. Only the tested bytes from that run go to GitHub Releases. A version containing a hyphen becomes a prerelease. Use a new version for corrections.

Installation and import always remain separate user decisions.

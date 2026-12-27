# Working on Recall

## Start with one exchange

Clone the repository and use the [Node.js version CI runs](.node-version) or a newer 24.x build. There are no npm dependencies. This command runs the reader on the [same conversation as the README](example/suite.json) and checks who said what. It also tries a sibling directory and an automatic review replay.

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
node scripts/check.ts
```

The fast checks run Node tests, check links, regenerate fixtures in a temporary directory and compare command parsing with real programs. The shell tests replace `gh` with a local recorder. Differences between Bash and Zsh are reported. A scan that agrees with neither fails the check.

| Change | Check it first with |
| --- | --- |
| Who said what, or which paths a call names | `node --test tests/example.test.mjs` |
| Picking evidence, pairing replies or joining sessions | `node --test tests/summary.test.mjs` |
| Claude Code, Codex, pi, Antigravity or Hermes imports | `rql connector test connector.ts --fixtures suite.json`, `suite.codex.json`, `suite.pi.json`, `suite.antigravity.json` or `suite.hermes.json` |
| Parser options and shell quoting | `node tests/paths-oracle.mjs` and `node tests/shell-oracle.mjs` |

Use synthetic transcripts only. Never attach your session folder, a real lookup, a token or a customer's data to a pull request or issue. To change a generated case, edit `fixtures.gen.mjs` and run `node fixtures.gen.mjs`. The Codex, report and ruling directories are hand-written.

## Test what ships

Commit your changes first. The package names the source commit and the GitHub origin of your clone. For a different remote, set `GITHUB_REPOSITORY=owner/repository`. Put `unzip` and a compatible `rql` on PATH, or set `RQL` to its absolute path.

```sh
node scripts/package.ts
```

[The package step](scripts/package.ts) checks metadata and compares the contents of every bundled page and SQL file with the checkout. The example, each root `suite*.json` and the compression, expiry and multipart cases all exercise the same package. Look in `dist/` for the verified package and checksum. To replay an existing build, run `node scripts/package.ts /path/to/package.nupkg`.

## How the feed works

[GitHub Releases](https://github.com/RepoQL/Connectors.Recall/releases) holds the packages. GitHub Pages serves a NuGet v3 index and flat container. Every pull request rebuilds that feed in a disposable directory. A merge to main checks it the same way. Only a workflow run started on main by a release, or by hand, deploys it. The final check downloads the index, version list and each package without credentials and checks the bytes against the releases.

The first preview predates release attestations. Its SHA-256 is pinned in [feed.ts](scripts/feed.ts). Later releases must be immutable and have a GitHub attestation from this repository's tag workflow. A deleted or modified original preview stops publication. To check a later download locally, run `gh attestation verify <package.nupkg> --repo RepoQL/Connectors.Recall`.

An install without `--version` picks the highest stable version. If every version is a preview, specify one explicitly. Feed checks do not replace the permission review at install time.

## Update CI dependencies

- [Actions lockfile](.github/workflows/actions.lock) holds the verified commits for direct and nested actions. After an action change, regenerate it with `gh actions-lock` and check it with `gh actions-lock --no-fix`. Review both files together. Dependabot groups routine updates.
- [Node](.node-version) and [RepoQL](scripts/repoql.lock.json) are pinned in the checkout. Review the Linux x64 digest against the release before changing the CLI pin. The runner verifies the binary before executing it.
- The package tests require RepoQL 2.0 or later for Parquet lookups. The [pipeline tests](tests/pipeline.test.ts) also cover incompatible CLI pins.

## Release a version

1. Change the package version in [manifest.yaml](manifest.yaml). Keep the grants, retention policy and [startup guidance](help/recall.concept.md) in sync. Forks need their own package ID, immutable releases and GitHub Pages configured for Actions.
2. Wait for the source, package and feed checks to pass on main. A skipped package job means that the release is blocked.
3. Push an annotated `v<version>` tag on that commit. The [workflow](.github/workflows/verify.yml) checks that the tag and package agree, verifies main ancestry, attests the tested package and publishes those bytes. A hyphenated version becomes a prerelease.
4. The tag's run then starts a second run on main, which deploys the feed. Wait for **Verify anonymous download** in that run. If it failed or never started, run the workflow manually on main to rebuild the feed from the existing releases. Never replace a published version.

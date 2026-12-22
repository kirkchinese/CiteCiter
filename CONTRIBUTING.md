# Contributing to CiteCiter

Citer is an external DeepSeek Harness (DSH) plugin. Start with the [architecture](docs/architecture.md), [design rules](CLAUDE.md) and [product rules](docs/product.zh.md). Check host APIs against the installed DSH release, since upstream development can target a different SDK.

## Setup and checks

Use Node.js 24 and pnpm 11.21.0, as in [CI](.github/workflows/ci.yml). Run from the repository root:

```sh
pnpm install --frozen-lockfile
pnpm peers check
pnpm typecheck
pnpm test
pnpm build
```

The build runs `pnpm check:git-entry` and `pnpm check:readme` before bundling. Commit the rebuilt `packages/citeciter/lib/`, including assets and the offline PDF.js files, because Git installs run without a build step.

CI then checks the committed tree on Ubuntu and Windows. In a local Bash shell, set `RUNNER_TEMP` to a writable temporary directory first.

```sh
git status --porcelain -- packages/citeciter/lib
git diff --exit-code -- packages/citeciter/lib
test -z "$(git status --porcelain -- packages/citeciter/lib)"
pnpm --dir packages/citeciter pack --pack-destination "$RUNNER_TEMP/pack"
git diff --check
```

## Repository layout

| Package | Responsibility |
| --- | --- |
| [citeciter](packages/citeciter/) | Published plugin: `src/host`, `src/client`, `src/shared`, tests and build scripts. |
| [lecture-engine](packages/lecture-engine/) | Lecture protocol, layout, timing, rendering and playback. |
| [reader](packages/reader/) | Document extraction, anchors, search and viewers. |
| [lab](packages/lab/) | Private Windows harness for browser and real-model checks. |

Use `pnpm --dir packages/citeciter` for package commands because the root Git entry has the same package name.

## Verify in DSH

Use Windows, Edge and an isolated DSH Web profile. Set `CITER_LAB_DIR` to a dedicated directory and `CITER_LAB_DSH` to the installed CLI. The lab uses `<CITER_LAB_DIR>/home`, not your normal DSH home. See [lab settings](packages/lab/src/env.ts).

Check ownership before starting: two hosts sharing one home can corrupt session data. Install only with the lab stopped.

```sh
pnpm lab status
pnpm lab install --build
pnpm lab start
```

Use the address printed by `pnpm lab url` to open the Web UI. Keep it private because it contains an access token. Leave a disposable source conversation with an assistant reply open in the lab browser profile.

- `pnpm lab smoke --idle 60000` checks activation, the home tab and one minute of idle traffic.
- `pnpm lab topics` exercises a real turn, restarts the host and deletes its test Topic. `pnpm lab board --count 1` exercises one lecture. Configure a model and get permission first, since both scenarios spend tokens.
- Exercise the changed flow. Compare `pnpm lab snapshot before` and `pnpm lab snapshot after` around it to check file ownership. Finish with `pnpm lab stop`.

## Prepare a release

1. Set `version` in [the plugin manifest](packages/citeciter/package.json) only. Check `engines.dsh` and the DSH peers against the tested SDK. Use the next line's `-0` floor as the upper bound to exclude its prereleases.
2. Run `pnpm sync:git-entry` to regenerate the root installation metadata. Refresh the lockfile with `pnpm install` if dependencies changed.
3. Update the [Chinese](README.md) and [English](README.en.md) pages together. Confirm the install tag matches the intended npm channel. Run `pnpm sync:readme` after every version or README change.
4. Check the package READMEs: English becomes `README.md` on npm and Chinese becomes `README.zh.md`. The [generator](packages/citeciter/scripts/sync-readme.mjs) points repository links and images at `v<version>`.
5. Keep prerelease notes under [Unreleased](CHANGELOG.md#unreleased). For a stable release, move those notes under the version and date, then start a new Unreleased section.
6. Run the checks above. Verify the packed plugin in the lab and retain the verified tarball outside Git. Keep credentials, session data and lab artifacts private.
7. With owner approval, merge to `main`, push the release commit and tag `v<version>`. Publish the verified tarball with `npm publish <tarball> --registry=https://registry.npmjs.org --tag <tag>`. Attach that tarball to the GitHub release.

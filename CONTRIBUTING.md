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

## DSH versions

Only the newest DSH is maintained, because nobody was found on older ones. The repository's dev packages are that version, so `pnpm typecheck` and `pnpm test` check it. `engines.dsh` may admit older versions as long as they keep working by themselves; host differences are probed at run time, never read from a version number. `pnpm test:compat` runs the type check and the tests against the version npm calls `latest`, or against the versions and dist-tags you name, such as `pnpm test:compat 0.3.0-rc.5 alpha`, and prints one table. Each run uses a private copy outside the repository, so the shared `node_modules` stays untouched. [DSH next](.github/workflows/dsh-next.yml) does that daily for `latest` and `alpha`.

When DSH publishes a version, run `pnpm test:compat`, fix what breaks, and move the dev packages to it. For a new minor line, raise the upper bound of `engines.dsh` to the next minor's `-0` floor. When keeping an old version alive costs code, raise the lower bound and delete that code. The `@deepseek-ai/dsh-*` peers stay `*`, because DSH reads only `engines.dsh` and one range is easier to keep right.

## Repository layout

| Package | Responsibility |
| --- | --- |
| [citeciter](packages/citeciter/) | Published plugin: `src/host`, `src/client`, `src/shared`, tests and build scripts. |
| [lecture-engine](packages/lecture-engine/) | Lecture protocol, layout, timing, rendering and playback. |
| [reader](packages/reader/) | Document extraction, anchors, search and viewers. |
| [lab](packages/lab/) | Private Windows harness: `pnpm lab walk`, its scripted model and fixture. |

Use `pnpm --dir packages/citeciter` for package commands because the root Git entry has the same package name.

## Verify in DSH

`pnpm lab walk` uses Citer the way a person does and costs no tokens. Run it before a release, on the newest DSH, with the tarball you will publish; a change in between needs it only when you want to see a flow end to end, because a walk takes a few minutes. Without `--package` it runs `pnpm run build` in `packages/citeciter` and packs the result, so it rewrites the tracked `lib/`. It makes a throw-away DSH home below `CITER_LAB_DIR` (default `E:\dsh-citer-lab`) on its own port in 56481–56489, installs the plugin and a [scripted model](packages/lab/script-model/), and drives headless Edge through a local proxy that can cut the page's sockets or delay what the page sends. Computer use is off in that home, and its default workspace and DSH's `TEMP` lie inside its folder, so DSH writes nothing outside it. Keep manual lab hosts off 56481–56489: a walk refuses a taken port, and it stops only the host it started itself. When it ends, it stops that host and deletes the home; a walk that died without cleaning up (a closed terminal, a killed process) is cleaned up by the next walk.

```sh
pnpm lab walk
pnpm lab walk --only quote,tidy --keep
pnpm lab walk --dsh <path to dsh.cmd> --package <plugin.tgz>
```

- The [steps](packages/lab/src/steps.ts) cover a first visit on a slow connection, before DSH has made its first session, asking, a PDF with page links, marks, code comparison, a lecture, quotes from the conversation and from Citer, sending back, dropping pictures on either side, branching, a lecture from one click in a conversation and in the reader, a code lecture, a long message, typing after a model switch in a Topic open in two places, a lost connection, a host restart, renaming to deleting, a Topic reading a very long conversation in full, and 30 idle seconds. `--only` runs the named steps and the steps they build on.
- The report is `packages/lab/.artifacts/walk/<time>/index.html`: one line per step with a picture, then page errors, host warnings and idle traffic. The same list prints in the terminal, and the exit code is 1 when a step failed.
- `--dsh` walks on another DSH, such as a 0.4 CLI installed with npm; the default is `CITER_LAB_DSH`, else the Desktop app's CLI. The steps accept both versions' words and markup, with no version check. `--package` installs a ready tarball instead of building; the tarball's `engines.dsh` must admit that DSH.
- `--keep` leaves the host running and prints its folder; its address with the token is in the folder's `web.log`, and the host's process id in `walk.json`. Later walks leave a kept folder alone, so delete it yourself. `--dark` walks in the dark scheme.
- Install the tarball under test nowhere else while a walk runs: pnpm shares its files between homes, so DSH takes that for a new build, reloads the plugin and the idle step fails.
- From DSH 0.4.1 on, `CITER_LAB_DIR` must be a folder your Windows account has full control of, because the default preset runs every tool of a conversation in DSH's sandbox, which sets permissions there.

The walk does not judge what a real model writes, how lectures and marks read, voice, other window widths and seats, the English interface, conversion of older data, or system dialogs such as adding a workspace. Look at those yourself in an isolated home after changing them, with a model you are allowed to spend on.

## Prepare a release

1. Set `version` in [the plugin manifest](packages/citeciter/package.json) only. Check that `pnpm test:compat` passes.
2. Run `pnpm sync:git-entry` to regenerate the root installation metadata. Refresh the lockfile with `pnpm install` if dependencies changed.
3. Update the [Chinese](README.md) and [English](README.en.md) pages together. Run `pnpm sync:readme` after every version or README change.
4. Check the package READMEs: English becomes `README.md` on npm and Chinese becomes `README.zh.md`. The [generator](packages/citeciter/scripts/sync-readme.mjs) points repository links and images at `v<version>`.
5. Keep prerelease notes under [Unreleased](CHANGELOG.md#unreleased). For a stable release, move those notes under the version and date, then start a new Unreleased section.
6. Run the checks above. Verify the packed plugin in the lab and retain the verified tarball outside Git. Keep credentials, session data and lab artifacts private.
7. With owner approval, merge to `main`, push the release commit and tag `v<version>`. Publish the verified tarball with `npm publish <tarball> --registry=https://registry.npmjs.org --tag latest`. Attach that tarball to the GitHub release.
8. Announce a release at least one day after publishing it. pnpm, with which DSH installs plugins, passes over versions younger than a day, so until then people still get the version before.

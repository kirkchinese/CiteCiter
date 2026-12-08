# Contributing to CiteCiter

[简体中文](CONTRIBUTING.zh.md)

CiteCiter is an external [DSH](https://github.com/deepseek-ai/deepseek-harness) plugin. It follows the DSH [architecture](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md) and [plugin conventions](https://github.com/deepseek-ai/deepseek-harness/blob/master/AGENTS.md); check them against the DSH version you build for. The product rules are in [docs/product.zh.md](docs/product.zh.md).

## Setup and checks

Use Node.js `^22.19.0 || >=24.0.0` and pnpm `11.21.0`.

```sh
pnpm install --frozen-lockfile
pnpm check:git-entry     # root Git-install manifest matches the package manifest
pnpm check:readme        # package READMEs match the repository READMEs
pnpm peers check
pnpm typecheck           # Host and Client against the main SDK
pnpm typecheck:desktop   # the same sources against the official Desktop SDK
pnpm test                # unit tests (compiles first)
pnpm build               # rebuilds the committed lib/
```

CI runs the same commands on Ubuntu and Windows. `pnpm --dir packages/citeciter dev` rebuilds on change; it does not start DSH.

## Repository layout

| Path | Contents |
| --- | --- |
| `packages/citeciter/` | The plugin: `src/` (Host files at the top level, browser code in `client/`), `tests/`, `scripts/`, and the committed build output `lib/` |
| `packages/citeciter-compat-desktop/` | A private, compile-only manifest pinning the official Desktop SDK for `typecheck:desktop` |
| `package.json` (root) | The Git-install entry; generated from the package manifest |
| `docs/product.zh.md` | Product rules |

## Two SDK baselines

The package's `devDependencies` pin the main SDK (currently DSH `0.2.2-rc.5`). `citeciter-compat-desktop` pins the oldest supported SDK (`0.2.0-rc.2`, the first official Desktop), and `scripts/check-desktop.mjs` compiles the same Host and Client sources against it. Host and Client are separate TypeScript programs (`tsconfig.host.json`, `tsconfig.client.json`) because both faces declare services with the same names.

## Declared DSH support

DSH refuses to load a plugin whose declared requirements do not include the running version. From `0.2.1-alpha.4` it reads `engines.dsh` alone; earlier hosts read every `@deepseek-ai/dsh*` peer. Both are evaluated as semver ranges with prereleases included. The manifest therefore declares one range, `>=0.2.0-rc.2 <0.2.3-0`, in `engines.dsh` and in every DSH peer. The lower bound stays at the oldest host Citer is built against. The upper bound is the first DSH line Citer has not been verified on, written with the `-0` prerelease floor: with prereleases included, `<0.2.3` still admits `0.2.3-alpha.*`. Releases from `0.9.0-beta.9` to `0.9.0-beta.13` declared no upper bound, so new lines never refused Citer, and the DSH `0.2.3` prereleases, which moved the session store Citer builds on, loaded those releases and broke them instead of refusing them. A refused plugin is clearer to users than one that loads and fails, so the range now ends at the last verified line, and the daily compatibility check below warns as soon as the next line appears. Citer still reads host data defensively, because the range is only as good as that check.

Where releases in the range declare the same logged data in different packages (`0.2.2` moved the `run_code` dispatch events to `dsh-tool-executor-ptc` and the user-question projection types to `dsh-session-projection`), Citer reads the logged shape field by field (`tool-events.ts`, `projectedQuestions` in `topic-questions.ts`) instead of importing a type map that only one release has. Client signatures that changed (`readAttachment`, `createDrafts`) accept both forms at the call site.

The scheduled workflow `DSH compatibility` builds and tests against DSH's `latest`, `next` and `alpha` tags every day (`scripts/use-sdk.mjs` swaps the SDK for the probe). A failure on a version inside the range opens an issue: users of that version already load Citer, and the fix is an adapted release, not a narrower range. A version outside the range only reports its result in the run summary, as an early warning for the next line.

To extend support to a new line: run `node packages/citeciter/scripts/use-sdk.mjs <version>`, `pnpm sync:git-entry` and an unfrozen `pnpm install`, fix the breaks, keep the change as the new main SDK, raise the upper bound in `engines.dsh` and the DSH peers to the next line's `-0` floor, then run all checks and verify in a real host. `@deepseek-ai/cordis`, `@deepseek-ai/schemastery` and the `cordis-plugin-*` packages have their own version lines; extend those peers and pins when a release moves them. Remove a peer only when nothing in `src/` imports it.

## Committed build output and Git installs

`lib/*.js` and `lib/types/**/*.d.ts` are released files and are committed, because Git installs use them without building. Rebuild before committing a source change. The intermediate `lib/types/**/*.js` that `tsc` emits for the bundler is ignored.

pnpm's Git fetcher reads the repository root and ignores `publishConfig.directory`, so the root `package.json` mirrors the package manifest with paths into `packages/citeciter/`. Edit only `packages/citeciter/package.json` and run `pnpm sync:git-entry`. Root scripts use `pnpm --dir packages/citeciter`; both manifests share one name, so do not select the package with `--filter`.

Edit only the repository READMEs. `pnpm sync:readme` generates `packages/citeciter/README.md` (English, shown on npm) and `README.zh.md`, rewriting relative links and images, in Markdown and in HTML tags, to the release tag. README images live in `assets/`: WebP screenshots taken from a real DSH at device scale 2, one per language (`*.zh.webp`, `*.en.webp`).

## Architecture

Behavior lives in plugin contributions and documented DSH services; the host Agent Loop is never patched. Each Topic is a native DSH Session stored under its source session's `citeciter/` directory and never appears in the host's session list.

| Area | Modules |
| --- | --- |
| Host entry and Remote API | `index.ts`, `service.ts`, `typert.*.ts`, `host-settings-adapter.ts` |
| Topic use cases | `topic-runtime.ts` (creation, admission queue, questions, deletion, model routing) |
| Native sessions | `host-session-adapter.ts`, `citer-session-world.ts`, `citer-session-store.ts`, `citer-agent-registry.ts`, `host-agent-modules.ts` |
| Storage | `source-storage.ts`, `topic-index.ts`, `topic-deletion-receipts.ts`, `owned-session-cleanup.ts`, `legacy-migration.ts`, `session-migration.ts`, `session-format-guard.ts` |
| Log projections | `topic-log.ts`, `tool-events.ts`, `tool-approval-projection.ts`, `message-projection.ts`, `topic-stream.ts` |
| Evidence and sources | `observer.ts`, `citation-mapping.ts`, `evidence-text.ts`, `source-session.ts`, `source-read-tool.ts`, `documents.ts`, `document-tools.ts`, `document-access.ts` |
| Drafts and questions | `draft-*.ts`, `question-draft-*.ts`, `topic-questions.ts`, `topic-question-bridge.ts`, `blocking-question-recovery.ts`, `question-reply.ts` |
| Board and learning | `board.ts`, `blackboard-tool.ts`, `board-capture*.ts`, `learning*.ts` |
| Client | `client/index.ts` assembles controllers; `client/components/` holds React views that receive snapshots and callbacks and never look up Cordis services |

Three host adaptations are deliberate and isolated; do not spread them:

- `citer-session-access.ts` wraps the host's `sessions.flush` for the plugin's lifetime so Citer-owned sessions are flushed to their own store, and checkpoints them before each model request through the public `llm/stream` event. It also wraps `sessions.get`: inside a Topic Agent's own `agent/request` waterfall (marked with `AsyncLocalStorage` by a prepended, Agent-scoped listener) the host store answers for that Topic, because plugins such as dsh-codex-connect check there that a live Agent's Session is the host store's. Everywhere else, including the model call itself, `get` and `list` answer as before, so Topics never reach the session list, the host title service or session-log upload. Both originals are restored on teardown.
- `host-agent-modules.ts` loads the host's AgentLoop, SessionStore, title service, first-prompt title provider and scope factory through the profile resolver, so Desktop and symlinked CLIs share one module instance. Each Topic world mounts the title provider with the same policy `dsh-base` uses for host sessions.
- `client/host-dock.ts` and its CSS reserve layout space for the panel and restore the host's styles on close.

Startup must not grow with the user's Session count. The Host service has no init step, so DSH never waits for Citer before it opens; the Topic runtime starts in the background and every request waits for it. `SourceStorage.discover()` lists the JSONL root once and probes each Session directory for `citeciter/owner.json`; it never calls the backend's per-Session `resolveCurrentLog`, which scans every project directory for each id. A source that fails its checks is skipped with a warning.

Other rules: registrations are effects (`ctx.effect()`, `ctx.on()`) released with their owner; waterfall listeners call `next()` unless they deliberately claim the request; validate data at file, wire and configuration boundaries and trust typed same-process calls; model-visible input must be reconstructable from the Topic log; read persisted settings field by field so keys from other versions are ignored.

## Testing

Unit tests in `packages/citeciter/tests/` use `node:test` against the compiled `lib/types/` output; `pnpm test` compiles first. Test pure logic (citation mapping, log projections, draft merging, settings and metadata parsing) and keep tests free of fake model providers.

Static checks and unit tests do not establish that a feature works. Verify user-visible changes in a real DSH with a real model: install the packed or Git build into a profile, exercise the flow in the actual UI, and check the Topic files it writes. Never run two host processes on the same DSH home.

## Releasing

1. Update `version` in `packages/citeciter/package.json`, then run `pnpm sync:git-entry` and `pnpm sync:readme`.
2. Move the `Unreleased` notes in `CHANGELOG.md` under the version and date.
3. Run all checks, `pnpm build`, and `pnpm --dir packages/citeciter pack`.
4. Verify the packed build in a real DSH.
5. Publish with an explicit registry and tag: `npm publish <tarball> --registry=https://registry.npmjs.org --tag <tag>`.
6. Merge to `main`, tag `v<version>`, and create the GitHub Release with the same tarball.

Do not commit credentials, `.env`, `.npmrc`, sessions, screenshots or tarballs.

MIT License.

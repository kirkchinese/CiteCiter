# CiteCiter

CiteCiter is an external DSH plugin (npm `@kirkchinese/dsh-citeciter`, UI name Citer), not the DSH monorepo. Only the newest DSH is maintained. `engines.dsh` in the plugin manifest is the one place that says which DSH versions may install it; differences between them are probed at run time, never read from a version number. [CONTRIBUTING.md](CONTRIBUTING.md) owns commands, layout and release steps; [docs/product.zh.md](docs/product.zh.md) owns product rules. For DSH design rules read the installed DSH's `docs/architecture.md` and the dsh-doc skill references, and check APIs against the installed DSH version rather than `master`.

## Packages

- `packages/citeciter`: the plugin (Host in `src/host`, browser in `src/client`, wire contracts in `src/shared`).
- `packages/lecture-engine`: the blackboard lecture engine. It must never import DSH or Cordis, because a standalone teaching app will reuse it.
- `packages/reader`: the document reading core (PDF.js extraction, anchors, search, viewers). It must never import DSH or Cordis, for the same reason.
- `packages/lab`: private harness for an isolated DSH home, browser automation and traffic budgets.

## Design rules

- Behavior lives in plugin contributions and documented DSH services. Never patch the Agent Loop or replace host service methods, because other plugins and DSH upgrades depend on them. Host adaptations (`TopicSessionData`, the isolated JSONL persistence mount) stay in their own modules with a real-host test each.
- Topics are hidden DSH sessions on the host runtime whose bytes live in Citer's own root. The host renders them natively; Citer never re-implements the transcript, composer or tool cards.
- Registrations are effects (`ctx.effect()`, `ctx.on()`) released with their owner; disposal waits for Agents and requests to settle. Waterfall listeners call `next()` unless they deliberately claim the request.
- Model-visible input must be reconstructable from the Topic log. Never write to source sessions.
- The model runs only on an explicit user action (product rules 1–3).
- No polling, timers or animation frames while idle; data reaches the browser through host session follow, projections or Citer streams, because polling froze the old Citer. Host work per request is O(delta), never a rescan of whole logs or libraries.
- Citer owns `$DSH_HOME/citeciter/v1/`. Old data is converted by copying; originals are never modified or deleted.
- Validate at file, wire and configuration boundaries; trust typed same-process calls. Read persisted settings field by field.
- React components receive snapshots and callbacks and never look up Cordis services. No DOM access outside Citer's own components; no `document`-level listeners outside them.
- The UI matches DSH: `--dsw-*` tokens, `--dsh-content-font-size*` for message text, host spacing and control sizes, no decorative colors; circles also set `corner-shape: round`. The dark canvas is only for the blackboard.
- ESM, strict TypeScript, erasable syntax, `.ts` local imports, package names across packages. Exports carry concise JSDoc for non-obvious contracts; an empty `catch` names the error it swallows.

## Checks

- Before committing run `pnpm typecheck`, `pnpm test`, `pnpm build` and `git diff --check`, and commit the rebuilt `packages/citeciter/lib/`.
- Static checks and unit tests do not prove behavior. Verify user-visible changes in the isolated lab DSH home with a real model (`packages/lab`). Never run two hosts on one DSH home, and never touch the user's main DSH home or sessions.

## Documentation

- Document current state, one home per fact: README for users, CONTRIBUTING for developers, the product doc for rules, CHANGELOG for history. No commit hashes, validation logs, per-change agent notes or status annotations.
- Keep `README.md` (Chinese) and `README.en.md` aligned. Add a CHANGELOG line under `Unreleased` for every user-visible change.
- One idea per sentence, every rule with its reason, one physical line per paragraph, one trailing newline per file.

## Working with the user

- The user writes Chinese; reply in Chinese. Code, comments and commit messages are English.
- Ask before publishing to npm, pushing, creating GitHub releases or comments, deleting remote branches, or touching anything outside the repository (`.refs/` belongs to the user).
- Never commit credentials, `.env`, `.npmrc`, sessions, ad hoc screenshots or tarballs.

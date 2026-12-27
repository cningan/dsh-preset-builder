# dsh-preset-builder (Preset Workshop)

A DSH profile plugin that adds a left-sidebar workspace for building custom Agent presets — without writing YAML by hand.

## Why

DSH's Web UI can show a preset's configuration (read-only YAML) and make one the default for new tasks, but it cannot create or edit a preset. Today the only way to add one is a Creator-mode session where an Agent writes the YAML, or hand-editing the profile patch layer. The built-in presets (shipped with the host under `presets/*.patch.yml`; currently Standard, Chat, PTC, Minimal, Creator) can only be viewed and set as default in the settings page.

## What it does

- A roughly 60px top bar with the DSH-style three-item segmented navigation: **Quick settings**, **Standard**, **Compare**. Standard is the three-column workbench; Quick settings is a calm, centred form for common fields; Compare puts any two presets side by side.
- **View memory**: switching to another sidebar panel or reloading the page reopens the workshop on the page, preset, structure/package view, composition/YAML tab, collapsed groups, collection target and scroll offsets you left it on; Compare keeps its A/B pair and the "only differences" filter, and Simple keeps its base and the preset it was editing. Only the position is remembered — every open still reloads state from the Host. Unsaved drafts survive a panel switch (a full page reload still drops them, so save to keep the work).
- Simple page: pick any preset as the base, then change its name, ID, description and persona prompt and save; a built-in or plugin-declared preset is saved as an override row, and only a runtime-registered preset is copied first. A preset without a persona row (a blank preset) gets an empty editable prompt — typing adds the persona row. ID is editable before the first save and shows an "auto" placeholder when empty. Rows, groups, packages and YAML stay out of the way; a locked preset is read-only.
- Left-sidebar entry **预设工坊 / Preset Workshop** with a three-column workspace: preset list, composition area, package drawer.
- **One management model for every preset**: built-in presets, presets declared by other bundles, and your own presets sit in one list with a source badge (built-in / plugin-declared / created / overridden). Editing a built-in or plugin-declared preset needs no "adopt" step: the first edit enters the draft and saving writes an override row by the original Loader row id (this profile only, the original plugin untouched). Built-in presets can be restored to default at any time. The built-in roster is **discovered from the installation** (`presets/*.patch.y[a]ml`), so a preset a DSH release adds appears automatically.
- **ID conflicts are visible and repairable**: if a DSH release ships a built-in preset whose id you already used for your own preset, the workshop marks "ID conflict" and offers a one-click rename instead of letting your preset silently fail activation (this is exactly why a "chat" preset broke on the 0.3.0 upgrade).
- **Copying an official preset is ready to save**: a `!!js` value that depends on the shipped file (Creator's `customSkillDirs`, for example) is evaluated against that file while copying, so the copy holds a concrete value. If an expression cannot run from the profile patch, saving names the row, the expression and what to do instead of reporting `expected string but got [object Object]`.
- Presets with pending changes show a "unsaved" badge; untouched presets stay quiet.
- Presets declared by other bundles are editable like your own; any preset can be **locked** to opt out of management.
- Deleting takes effect immediately and follows where the declaration lives: a created preset drops its insert row; an override drops the override row and restores the original declaration; a built-in or plugin declaration itself gets a disabled tombstone (enable it again at any time).
- **Clean up old presets (explicit cleanup, no compatibility layer or auto-generation)**: a "清理旧预设" (Clean up old presets) button appears in the top bar only when candidates exist. The panel lists old presets that reference plugins no longer present in the current DSH version (the health check's `missing` / `not-a-plugin` issues); after selecting them you can run "清理所选失效行" (prune selected stale rows) — recursively removing rows whose module is gone, dropping groups that become empty and keeping every other row unchanged — or "删除所选预设" (delete selected presets): created presets drop their insert row, overrides revert to the current declaration, declarations from other layers get a disabled tombstone; deletion needs two-step confirmation. Locked presets are skipped and disabled in the panel; unsaved drafts must be saved or discarded first. Nothing is auto-migrated, auto-generated or rewritten, and no replacement package is substituted or guessed.
- **The managed module is located by content; comments are documentation**: deleting the `# >>> dsh-preset-builder managed block …` opening comment does not affect reads or writes — the Workshop still recognises the module from its `preset-studio-<id>` rows and agent-preset declarations, and offers a non-blocking **Restore comment** action. **The module has no closing comment**: when another tool (the official settings page, for example) appends config to the end of the file, the row lands after the module and is never swallowed by the next save. Legacy `dsh-preset-studio` comments and `# <<< …` closing markers are migrated on the next save.
- Collect packages and their rows into the preset, with automatic package groups for multi-row packages.
- The package drawer only offers **statically disabled** rows (`disabled: true`, i.e. preset-only rows); rows active in the Host or decided by a condition stay uncollectable (conditional rows are decided by the Host at mount time, so the Workshop only tags and explains them rather than guessing). **A package whose rows are all active is not shown at all** (official and third-party alike; see Design notes); official rows active in the Host remain folded under "Host-managed". Rows already declared in the current preset are filtered out too.
- An inactive bundle gets its own "Community · bundle off" or "Official · bundle off" group and can be collected early; rows are tagged "on/off in bundle", and the editor plus the group header note that enabling the bundle will also make these rows appear on the Host side — the Host and a preset are independent scopes, so they normally coexist (the preset uses the nearest scope); a service provider needs `isolate`, otherwise the pre-mount check refuses the save. Enabling the bundle first and checking row state is the recommended path.
- **No conflict across scopes; only multiple root tool registries inside one preset are flagged**: the Host and a preset are independent scopes in DSH; Agents use the nearest root tool registry and each scope allows one. `@deepseek-ai/dsh-tool-registry-native` lets the model call tools directly (`config.allow` can restrict tool names); `@deepseek-ai/dsh-tool-registry-ptc` lets the model call tools through a `run_code` program. The built-in `chat` preset declares `tool-registry-native` in its own preset scope and coexists with the Host's same-id same-module row without being flagged. Only when one preset enables several root tool registries (native + PTC) does the editor show a red box listing those rows with their modules (conservatively skipping static `disabled: true` and conditional `disabled` rows, together with their group subtrees); a service provider that leaks into the Host root realm without `isolate` is refused by the pre-mount check before saving. Off-bundle rows stay yellow. 0.11.1 removed the old "Host conflict" red box/edge/badge.
- Compare page: pick any two presets (official, custom, or an unsaved draft) and put them side by side, aligned by **Loader row id**, with every row shown by default. A Git-style gutter marks only-left, only-right, state, field-level config and group-path changes; identical rows stay uncoloured with a green match mark. Each side previews its config values under the module name, and a full-width field-difference bar expands into leaf fields (object keys, array indexes) showing both values. Custom presets are read from the live draft, so a comparison works before saving.
- Package cards show the official Chinese title and description from each package's `locale/zh.json`; non-official packages sort first and official ones last.
- Explanations appear on demand: section headers, order, preset id and save validation use `?` popovers (hover to peek, click to pin); the top-bar "Design notes" explains the Host/preset split and why a third-party package may be absent.
- Only Tool, Skill and Persona keywords are highlighted (including their Chinese labels), so row/package purpose is quick to spot; no full-page colouring.
- The visual language follows DSH design: semantic classes and host `--dsw-alias-*` tokens, spacing and dividers instead of stacked boxes; see **UI design language** below.
- Titles and descriptions follow the interface language (the in-app language setting or the system language); third-party packages with `locale/*.json` work the same way.
- Preset-only packages (persona, tool presentation, …) are discovered automatically and collectable with the config from their preset declaration; the search box stays fixed while only the cards scroll.
- Inactive bundles are visible too: a direct profile dependency that declares `dsh.bundle.patch` but is absent from `dsh.profile.bundles` gets an off-bundle group and can be collected early; the Host and a preset are independent scopes, so after enabling the bundle those rows also appear on the Host side and normally coexist (the preset uses the nearest scope); a service provider needs `isolate`, otherwise the pre-mount check refuses the save, and the UI recommends enabling the bundle first and checking row state.
- Long string config such as `section`, `prefix`, and `prompt` uses a multiline editor; YAML output uses `|` block scalars.
- "Add row" inserts a module by hand (with a `persona` template), covering preset-only packages; both collection and manual rows land in the selected group.
- The YAML tab previews unsaved drafts (marked as a draft preview) instead of failing for new presets.
- Three row actions: enable, disable (keep the declaration), remove (delete the row).
- Structure view (root / groups / rows) and package view (rows grouped by their package), switchable.
- Platform-conditional rows (`disabled: !!js process.platform === ...`) are read-only and show a platform badge.
- Row `config` editing with common-field forms plus a JSON escape hatch.
- **Config reference**: the row config editor explains each field underneath its control, and a collapsed "Config reference" list shows every key the row accepts — name, type, required, default, range/enum, and the author's description — with nested paths such as `modelPolicies[].provider`. The key set comes from the plugin's own Config schema; the prose comes from the generated config catalog shipped with the installation. Read-only and local: nothing is generated and no model is called.
- Read-only YAML view with one-click copy.
- `sidebarEntry` plugin setting hides the sidebar entry.

Declarations are written into the profile's user patch layer as a marked managed block (`insert` creations, per-loader-row overrides when a built-in or plugin-declared preset is edited, `disabled` tombstones, a `# locks:` list), so every preset is an ordinary `@deepseek-ai/dsh-agent-preset` row: same registry, same picker, nothing special elsewhere.

## UI design language

Version 0.12.0 moves the whole interface to semantic classes and DSH host theme tokens (`--dsw-alias-*` for surfaces, borders, labels, primary buttons, status colours and radii). Blue gradients, hover lift/shadow effects and nested cards are gone; surfaces, whitespace and dividers carry the hierarchy instead.

- A roughly 60px top bar with the official segmented three-page navigation (Quick settings / Standard / Compare).
- Standard uses a 252px preset column, a 336px library column and a fluid editor. At container width ≤1020px the right column becomes an overlay; at ≤880px the top bar wraps.
- The selected preset gets a soft fill and a 2px business-blue bar; “unsaved” appears once. The editor is de-carded into a large name, a quiet meta row and a sticky save bar.
- Composition/YAML are underline tabs, rows form an indented list with dividers, and secondary actions appear on hover/focus-within while remaining always visible on touch devices without hover.
- The library has a fixed header, quiet list items and one disclosure button (new `expandSection` / `collapseSection` copy). Compare uses a 4% semantic tint, a 2px semantic bar and a glyph, with parent opacity removed. Quick settings is a centred 760px cardless form; Help, menus, health and cleanup share the official floating-surface style.

All features, storage and API contracts remain; existing classes, `aria-label`s and visible text relied on by the UI smoke are kept compatible.

## Data lifecycle

- The managed block writes `# schema: 1` immediately after BEGIN. Versionless legacy blocks are detected as 0 and become explicitly version 1 on the next normal write through a registered `0→1` migration. This step only makes the format version explicit; it does not change preset content.
- `GET /state` exposes `lifecycle` with `schemaVersion`, `latestSchemaVersion`, `pendingMigrations`, and `parseError` for a damaged block. A newer schema version or an unparseable block makes every write route fail closed.
- Unknown preset-config keys and unknown row-wrapper keys round-trip internally through `extra` / `wrapperExtra` and never reach the UI; unknown row fields and row-config keys stay with `plugins`. A UI save on an older client carries the managed extras over instead of dropping fields written by a newer version.
- Writes are serialized per patch path inside the current Host process (case-insensitive on Windows), keep one same-directory `<patch>.preset-builder.bak` before overwriting, then replace atomically via temp file + fsync + rename. A reconcile failure rolls back and leaves the backup intact. The backup is recovery material, never a source of truth.
- Cleanup accepts optional `dryRun: true`: it runs the same validation and activation probes and returns the changed/skipped plan without writing the patch or creating a backup.

**Boundaries:** schema migration is only managed-block format evolution, not semantic migration of old presets. Old presets still have no compatibility layer and are never auto-migrated, auto-generated or auto-replaced. There is no cross-process lock, whole-file revision, `planId` or automatic restore API, and only one backup generation is kept. See [ADR-0008](docs/adr/0008-versioned-managed-data-lifecycle.md).

## Boundaries

- Built-in presets are directly editable (as an override row); they can also be copied into a new preset.
- Runtime-registered presets without a Loader declaration row cannot be overridden; they can be viewed and copied.
- Locked presets are never saved, deleted or overridden; they render read-only.
- No "set as default", no "start a session with this preset" (use the official settings page).
- No bundle export/import; the YAML view is the sharing path.
- No Agent tool and no cross-profile sharing.
- Descriptions are shown as the plugin author wrote them (mostly English for official packages); they are not translated. A third-party package the catalog does not cover lists keys, types, defaults and ranges only.
- The plugin never edits anything around the managed block, and it only rewrites another preset's declaration after an explicit adoption (a tombstone makes that reversible).
- Old presets are never auto-migrated or auto-generated; the Workshop offers explicit cleanup instead (prune stale rows / delete or restore). There is no compatibility layer for old presets and no migration of `config.mode` or old ptc-runtime config keys. Managed-block schema migration changes only the block format and is not semantic migration of old presets.

Specification: [SPEC.md](SPEC.md). Chinese README: [README.zh.md](README.zh.md).

## Install

Repository: <https://github.com/cningan/dsh-preset-builder>; npm package: `dsh-preset-builder`.

Install this repository's `bundle/` as a bundle through DSH's `plugin_manager` (`install_bundle`), or install the npm package by name `dsh-preset-builder`. For local development point a `link:` dependency at `bundle/`. Host-side changes need a DSH restart; UI-only changes need a page refresh.

> Migrating from the old name: since 0.2.7 the package is `dsh-preset-builder` (the old `dsh-preset-studio` name on npm belongs to a different plugin). A profile that linked the old name must remove it, install `dsh-preset-builder`, and restart; presets in the managed block are unaffected.

## Status

v0.12.0 accepted. This version does two things: (1) aligns the UI with DSH design using semantic classes and host `--dsw-alias-*` tokens across the top bar, preset list, editor, library, Compare and Quick settings, keeping every feature and existing UI contract; (2) adds a versioned managed-block lifecycle: explicit `# schema: 1`, `/state.lifecycle`, pure stepwise idempotent migrations, unknown-key round-trips, write refusal for damaged/newer blocks, a per-process path write lock, atomic writes with one backup, reconcile rollback, protection for locked presets omitted from a draft, cleanup `dryRun`, and bounded backoff for transient Windows rename sharing errors. Verification: `bundle/` `npm run check` passes; `node test/unit.mjs` passes 84 checks (original 68 + 16 new: first 82 + 2 Windows rename retry checks); the full isolated UI smoke passes repeatedly — see Verification below. Earlier 0.11.x and 0.10.x acceptance records remain in SPEC and CHANGELOG.

## Verification

- `node test/unit.mjs`: 84 checks pass (original 68 + 16 new: first 82 + 2 Windows rename retry checks) — managed-block round trip, empty-root insertion, idempotence, platform expression parsing, `!!js` tags, shipped-preset discovery, duplicate-declaration conflicts, delete-mode selection, `rootRegistryConflicts` (single root, native + PTC, static/conditional disabled, disabled parent group, roots nested in an enabled group), the override/tombstone/lock model, multiline block scalars, preset-only package merging, cleanup pure functions (only `missing` / `not-a-plugin` mark a module invalid, recursive pruning, removed-group counting, originally empty groups kept, input not mutated, candidate selection), and the comparison contract (group-state inheritance, row-id alignment, state/config/path classification, field-level config flattening, duplicate ids, key-order-independent configs); plus 16 new 0.12.0 data-lifecycle and write-retry checks (explicit schema and legacy-block migration, pure/idempotent stepwise migrations, write refusal on `parseError` or a newer version, unknown-key round-trips, backup and concurrent write lock, `/state.lifecycle`, keeping an omitted locked preset, cleanup dryRun, and reconcile rollback; Windows rename retries transient EPERM without rewriting the temporary file, bounds retryable errors with injected delays, and fails immediately on non-retryable errors).
- `ci.yml`: install, ESLint + syntax checks, 84 unit checks, and `npm pack --dry-run` on push/PR.
- `pwsh test/ui-smoke.ps1`: isolated UI smoke (temporary `DSH_HOME` + profile) asserting the 1366px layout, compare previews/diffbar, and the Simple-page ID empty-state/validation/save path; old-preset cleanup end to end (seeds two legacy presets with stale references, top-bar entry and no overflow at 1366px, pruning only the selected preset's stale rows, two-step delete confirmation, candidates cleared, entry gone, panel closable, no page errors); and the new 0.11.1 built-in `chat` regression (after selecting the official `chat`, the `tool-registry-native` row is still shown, and the page contains no "Host 冲突" / "Host 已启用行同 id" / "可能重复注册" text and no "Host 冲突" badge on the row). The scroll assertion uses the actual `scrolled.top` instead of hard-coded 900. Add `-Screenshots` for the visual review. The 0.12.0 UI refactor keeps these structural contracts; the full isolated UI smoke passes repeatedly at 1366×839 with no page errors, covering cleanup prune/delete, Compare, Quick settings, scroll memory and the remaining assertions. The PowerShell wrapper (9e33b5a) waits for the server and port owners to exit before Remove-Item and retries temporary-directory cleanup 20×200ms, so cleanup errors no longer mask the real test result. On an isolated instance the lead also reviewed 1440×900, 1366×839 and 1024×839 screenshots in light and dark themes: there is no horizontal overflow and primary buttons use the correct semantic colour.
- HTTP smoke: `/state`, `/preset-source`, `/save`, `/presets/delete` (delete / revert / disable), `/presets/enable` and `/presets/lock`; a conflicting id is refused on save, deletion removes the preset from the registry immediately, and a locked preset ignores save payloads. The cleanup endpoint `POST /plugins/preset-studio/presets/cleanup` is exercised by the UI smoke's prune/delete flow.

## Release

Day-to-day releases run in GitHub Actions; do not publish by hand:

- `ci.yml`: install, ESLint + syntax checks, 84 unit checks, and `npm pack --dry-run` on push/PR.
- `publish.yml`: a `v*` tag publishes through GitHub OIDC (Trusted Publishing) and opens a GitHub Release with the tgz; the tag must equal `bundle/package.json`'s version or the run fails first.
- Release flow: change code → `npm version patch|minor|major` inside `bundle/` → `git push --follow-tags`.
- Only the very first publish of a new package is allowed to run `npm publish` manually.
- **After a repository rename**, npm's trusted-publisher relationship still points at the old owner/repo. Run `npm trust list dsh-preset-builder` and re-point it (or publish a `vX.Y.Z-rc.1` first); a pushed tag that failed must not be reused. Keep `bundle/package.json`'s `repository.url` on the current repository.

## Development

Requires the DSH desktop app with a profile. Prepare the bundle directory, then install it with `plugin_manager` `install_bundle` against this package directory (`bundle/`).

Commands run inside `bundle/`: `npm install`, `npm run check` (ESLint + syntax), `npm test` (84 unit checks). The UI smoke runs from the repository root: `pwsh test/ui-smoke.ps1` (needs `dsh`, `pnpm`, `ego-browser`, and a full-access shell). See [SPEC.md](SPEC.md) for the contract, [GLOSSARY.md](GLOSSARY.md) for the domain vocabulary, and [test/ui-smoke.md](test/ui-smoke.md) for the isolated UI smoke procedure.

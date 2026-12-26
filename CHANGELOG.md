# Changelog

Notable changes to `dsh-mcp-server-wrapper`. Releases up to 2.0.3 tracked upstream `dsh-mcp-btwy`
([upstream releases](https://github.com/baitouwuya/dsh-mcp-server/releases)); from 3.0.0 the
version number is this fork's own and no longer advances with upstream's.

## [3.3.0] - 2026-12-27

### Added

- **DSH 0.4 compatibility.** The bundle runs on **DSH 0.4.0-rc.1** (Cordis 4.3.0) as well as the 0.3 and
  0.2 lines. DSH 0.4 turned a Workspace from a directory into an environment, moved a schedule's creating
  target from `cwd` onto `workspaceId`, and deprecated `Session.snapshotEvents()`. Reading a workspace's
  directory — the project-removal report, the grouping summary and the scope picker — goes through one
  helper (`workspace.path` on 0.3, `environments.mainDirectory(defaultEnvironmentId)` on 0.4), so none of
  them prints `undefined` on 0.4; a creating schedule target resolves a `cwd` to the `workspaceId` of the
  workspace that covers it on 0.4 — a `cwd` there creates a Session that belongs to no project — and keeps
  `cwd` on 0.3.
- **`workspaceId` on the schedule tools.** `dsh_schedule_create` and `dsh_schedule_edit` accept an explicit
  `workspaceId` for a creating target on 0.4; it cannot be combined with `cwd`, and 0.3 refuses it with a
  clear message. An id the registry does not know is refused before the task is created.

### Changed

- The work-sync evaluator reads a peer's recent messages through the async `Session.readEvents()` where the
  Harness offers it, falling back to the deprecated synchronous `snapshotEvents()` on older lines.
- The README status sections and `docs/{zh,en}/internals.md` name DSH 0.4.0-rc.1 and 0.3.0-rc.5 as the
  verified Harnesses; `docs/{zh,en}/tools.md` document `workspaceId`.

## [3.2.0] - 2026-12-13

### Added

- **DSH 0.3 compatibility.** The bundle now runs on **DSH 0.3.0-rc.1** (Cordis 4.2.0) as well as
  0.2.2-rc.5. All four `webServer` routes declare `auth: 'anonymous'` — 0.3 requires an explicit policy
  and defaults to one that needs a Host Peer, while 0.2 ignores the field — because the endpoint
  authenticates its own bearer token, uploads use a nonce, and the configuration and scope routes keep
  their loopback plus Origin/Sec-Fetch-Site trust. `dsh_list_tools` reads `getAll(scope)` when the
  registry has no `schemas()`, and passes the calling Agent on both shapes.
- **The tool scope gates visibility through `tools.include()` on 0.3.** 0.3 dropped the `when`
  predicate from `tools.register()` in favour of scope composition, so the front door is now carried by
  an included registry whose `get`/`getAll` answer for the viewing scope. The same inclusion carries the
  tools `dsh_mcp_open` adds to one Agent's scope, so a workspace that leaves the selection loses them on
  the next composition instead of keeping them for the rest of that Agent's life. The judgement is
  synchronous (`visibleSync`), recomputed from the Session's placement on every call — attaching a Session
  to a selected workspace takes effect on the next composition, without waiting for the scope document to
  change — and fails closed on a placement it has not resolved yet. `agent/created` primes it, and the
  listener hands its promise back so a serial Host waits for that priming. A session in a workspace outside the scope sees no `dsh_mcp_*` tool at all, which is what
  the feature promised on 0.2. A read that names no viewing scope — a root listing, which is what
  `dsh_list_tools` answers for an external client — still sees the published surface.

### Changed

- `dsh_list_tools` asks the registry for the calling Agent's view on both Harness lines, so the
  listing answers for the Session that asked rather than for the root.
- `docs/{zh,en}/internals.md` record the two 0.3 contract answers; the README status sections name
  both verified Harnesses.

## [3.1.0] - 2026-12-07

### Added

- **Internal call policy.** `internalPolicy` chooses how far internal DSH callers may reach:
  `strict` (the default) keeps every clamp; `cross-workspace` lifts workspace containment (the `cwd`
  of a new session and the workspace clause of a target-session check) while the preset, approval and
  ownership ceilings stay; `trusted` also lifts the preset, target-session and approval ceilings,
  including the caller-rung pin for a new session without an explicit preset. `restrictToOwner` and
  `answerOwnedSessionsOnly` are unchanged, and DSH's subagent routing is not affected by any value.
  The setting is exposed on the plugin page and validated by the configuration route;
  `dsh_status` reports the effective value. `dsh_schedule_edit` accepts `cwd`/`agentPreset`
  for a creating target.

### Changed

- **Internal schedule destinations are authority-checked.** Under `strict`/`cross-workspace` an internal
  caller may target only an existing session; `dsh_schedule_create`, `edit` and `run` check that session
  against the caller's authority, and a `new_once`/`new` target is refused because the Host schedule
  cannot pin its permission preset. `trusted` is the opt-in that allows creating targets.
- **A target-session authority check now fails closed.** If either the caller's rung or the target's
  rung/workspace cannot be determined, the call is refused instead of being allowed through.
- **Schedule create/edit handle `cwd`/`agentPreset` consistently.** A create with no `target` now keeps
  them on the defaulted `new_once` target instead of dropping them; both tools refuse them when the
  destination names an existing session (`sessionId`/`this_session`). `dsh_schedule_edit` no longer
  silently drops the pair when no creating target is named. `dsh_schedule_create` states the internal
  strict/cross-workspace restriction in its tool description.

## [3.0.1] - 2026-11-25

### Fixed

- **The `same-site` refusal no longer depends on whether the Host connection is resolvable.**
  `configTrust` asked the `connection` service first and only fell back to the header fence when it was
  unavailable. A live connection answers for its own browsers and is more permissive about a missing
  `Origin`, so the same request scored 403 on one boot and 200 on another — observed in production right
  after the 3.0.0 install, where a hot reload made `connection` resolvable and a page on another port of
  the same host was admitted again. `same-site` without an `Origin` is now refused before that branch.

## [3.0.0] - 2026-11-25

This fork is now its own plugin rather than a patched copy of upstream's package.

### Changed

- **Renamed to `dsh-mcp-server-wrapper`.** The package name, the loader module id, the bundle row name
  and the settings-page title all carry the fork's own name. The `dsh-work-sync` service moves with it,
  to `dsh-mcp-server-wrapper/work-sync`.
- **Version numbering is independent.** 3.0.0 marks the split, not an upstream release: the fork point
  is upstream v1.2.4, and upstream's `1.2.x` releases no longer imply anything about this package.
- **Install from the repository, not npm.** This fork is not published to npm, so the docs and the
  package metadata point at `github:SAXEM1997/dsh-mcp-server-wrapper`.

### Upgrading from 2.x

The package name changed, so a profile that installed `dsh-mcp-btwy` has to swap it:

1. Remove the old dependency and add the new one (`pnpm remove dsh-mcp-btwy`, then
   `pnpm add github:SAXEM1997/dsh-mcp-server-wrapper#v3.0.0`).
2. Replace `dsh-mcp-btwy` with `dsh-mcp-server-wrapper` in the profile's `dsh.bundles` list.
3. If the profile's `cordis.patch.yml` restates `name:` on the `dsh-mcp-server` row, update it as well:
   a restated name is an assertion (`dsh-app-boot`'s `applyPatches`), and a stale one makes the loader
   skip that patch with a warning — which drops the row's token and config.
4. Restart DSH.

### Unchanged on purpose

- The bundle row id stays `dsh-mcp-server`, so the configuration block's identity and position do not
  move; only the package it resolves to changes.
- The MCP `initialize` server name stays `dsh-mcp-server`: it is the identity clients negotiate with,
  and renaming it would break every client that keys on it.
- `CHANGELOG.md` entries before 3.0.0 and the documents under `docs/design/` keep their original
  wording, including the old package name.

## [2.0.3] - 2026-11-17

### Security

- **A `same-site` request without `Origin` is now refused.** The 2.0.2 fix for the settings page
  treated *any* browser request without `Origin` as same-origin, which also admitted `same-site` —
  another origin on the same site, e.g. a page on a different port of this host. The fallback now
  accepts only `same-origin` (this listener's own document) and `none` (a typed navigation), and
  refuses everything else. Reported upstream as the same change in SAXEM1997/dsh-mcp-server#8.

## [2.0.2] - 2026-11-13

### Fixed

- **The task-start sync switch is hidden when its bundle row is absent.** This fork keeps
  `dsh-work-sync` detached on purpose, and the Host refuses a sync write in that case by design. The
  page still offered the switch, so every save carried `syncOnStart` and the whole request was
  refused — taking unrelated changes down with it. The switch now appears only when
  `sync.present` is not false, so a save never carries a setting this profile cannot hold. The
  server-side refusal is unchanged.
- **Workspace rows in the tool-scope section show their name.** `Switch.label` is only an accessible
  name in this Harness (its own settings pages render the visible title as separate markup), so a
  list of bare switches rendered as unlabelled toggles. Each workspace now gets its own row: name,
  path, and the switch.

### Checks

- 463 offline checks, plus the documentation guard.

## [2.0.1] - 2026-11-13

### Changed

- **Fork base is now upstream v1.2.4**, which adapts the wait path to DSH 0.2.2-rc.2 (the build this
  deployment runs): a settled wait reports `timeout` instead of claiming completion, snapshots carry
  `turn/end`, queued-turn boundaries are honoured, and legacy forks without `origin` count as top-level
  sessions.
- `VERSION` now really is read from `package.json` (2.0.0 shipped the description but not the change).

## [1.2.4] - 2026-11-13

### Fixed

- Report a timeout when the Host closes a follow stream on abort, and process turn boundaries in
  the opening snapshot so queued turns and their end reasons are not misreported.
- Treat historical fork sessions without an `origin` as roots for progress sync, while following
  explicitly marked subagents to their root.

### Checks

- 330 offline checks and the documentation guard. On DSH 0.2.2-rc.2, the 46 live HTTP and 4 stdio
  checks passed; timeout handling and progress-sync delivery were also exercised with real sessions.
## [2.0.0] - 2026-11-13

### Changed

- **Fork base is now upstream v1.2.3.** Merged on top of the local features below; no code conflicts
  (upstream's changes sit in work-sync and card copy).
- **The reported version is read from `package.json`.** `VERSION` was a hand-copied constant that had
  drifted to `1.2.2` while the installed package was already `1.4.0`, so `initialize`, `dsh_status` and
  `/mcp-config` all answered with the upstream base instead of the build actually running.
- **Version is now 2.0.0**, decoupled from the upstream line: this fork is upstream plus file transport,
  tool scope, and fixes that are not upstream.

### Notes

- `dsh-work-sync` stays detached by default (see 1.2.3's evaluator: it needs a model call at every task
  start, and this deployment does not load that row at all).

## [1.2.3] - 2026-11-13

### Changed

- Task-start progress sync now uses a separate, tool-free model request to decide which running peers
  in the same workspace need coordination. It uses the current turn's model and recent messages; a
  failed or expired evaluation sends no notification.

### Fixed

- Keep the wake-card disclosure arrow inside its border, including when a long title is displayed in
  a narrow layout.

### Checks

- 324 offline checks, plus the documentation guard. In a local DSH installation, a real model selected
  a peer working on the same file, and the notice and progress report reached both sessions. The desktop
  wake card's disclosure was also checked by expanding and collapsing it.
## [1.4.0] - 2026-11-12

### Added

- **Tool scope.** Which workspaces may see the DSH-facing tools is now a switch: `global` (default,
  unchanged behaviour) or a selected list of workspaces. Sessions in the other workspaces do not get
  the tools at all, so they no longer carry the 28 tool schemas (~9.7K tokens) in their prompt.
- A "Tool scope" section on the settings page switches it, with one switch per workspace and an
  explicit Save; `dsh_status.scope` reports mode, selection and any degraded note.

### Notes

- The scope lives in its own document (`$DSH_HOME/mcp/tool-scope.json`, override with `toolScopeFile`),
  not in `cordis.patch.yml`: saving through the configuration editor reloads the plugin, which would
  invalidate the tool set a running step already snapshotted.
- An unreadable or malformed document narrows to nobody and says so; only a missing file means `global`.
- Enforcement is the registration-time `when` predicate, so a change takes effect from the next step and
  never interrupts the one in flight.

## [1.3.0] - 2026-11-12

### Added

- **File transport for images.** `dsh_prepare_upload` mints single-use upload links
  (`PUT /mcp-files/<nonce>`), `dsh_run_prompt` accepts `fileIds` and delivers the images as
  attachment parts, and `dsh_read_attachment` hands one image back as an MCP `image` content block.
  The nonce in the link is the capability, so a client that only runs shell commands can upload.
- Upload slots are claimed before any body is read, validate by content-length, magic number,
  optional `sha256`, and a 100 MP pixel ceiling, and survive transport failures without burning the
  link.
- Nine `upload*` configuration keys (limits, TTLs, attempt budget, proxy-header trust).

### Changed

- Tool count 26 → 28.

### Checks

- 341 offline checks, plus the documentation guard.

## [1.2.2] - 2026-11-11

### Added

- **Remote visual configuration through a reverse proxy** with `allowedConfigOrigins`. A configured
  browser origin is aligned to the backend Host only for the existing Origin/Host comparison; the
  loopback requirement, DSH browser authentication and cross-site checks remain active. Origins are
  normalized and malformed entries fail at plugin load. Contributed by @SAXEM1997 in
  [#6](https://github.com/baitouwuya/dsh-mcp-server/pull/6).

### Checks

- 311 offline checks, plus the documentation guard.

## [1.2.1] - 2026-11-10

### Fixed

- **`maxChars: 0` preserves event text** in `dsh_read_session` with `mode: "events"`, matching the
  documented contract and the message modes. Version 1.2.0 treated zero as a literal limit and returned
  empty text with truncation markers. The default 2,000-character limit, positive limits, response budget
  and cursor behavior are unchanged. Contributed by @SAXEM1997 in
  [#5](https://github.com/baitouwuya/dsh-mcp-server/pull/5), fixing
  [#4](https://github.com/baitouwuya/dsh-mcp-server/issues/4).

### Checks

- 303 offline checks, including the new `maxChars: 0` regression, plus the documentation guard.
- Installed the fix locally before release and restarted DSH: a live MCP read returned a 10,137-character
  event in full with `maxChars: 0`, 2,000 characters by default and 100 with an explicit limit. A separate
  installed-module probe confirmed that a 600,000-character event still respects the total budget and
  advances the cursor.

## [1.2.0] - 2026-11-10

### Added

- **`dsh_read_session` can read the raw log** — contributed by @SAXEM1997 in
  [#3](https://github.com/baitouwuya/dsh-mcp-server/pull/3). `mode: "events"` returns `events[]` instead of
  folded messages, so `tool/call`, `tool/result`, and `permission/preset` rows are readable: a caller that
  audits what a run actually did no longer loses roughly two thirds of the log. The window arithmetic is the
  message modes' own — `limit`, `afterSeq` + `window.nextAfterSeq`, `reachedEnd` — and `types` narrows by
  event type *before* the window is cut, so `matchedEvents` counts what the filter matched. Rows carry
  `truncated`/`chars` like message rows, and the whole response stays inside the ~512K-character budget.
- Raw payloads travel verbatim, which is the point and the caveat: a `tool/call` argument can hold a secret
  the folded prose view hides. The endpoint token already implies execution (`dsh_run_prompt` can run a
  shell), so the mode ships documented rather than gated.

### Fixed

- Review follow-ups on the contributed mode: the budget now charges the serialized event payload as well as
  the row text (a 2 MB inline image used to slip through with `truncatedByBudget: false`); the window's first
  row is always returned, truncated to what still fits, so `nextAfterSeq` advances and a single oversized
  event can no longer yield an empty page that pages forever; `maxChars` caps one event row like one message;
  and an unused import plus the missing bilingual docs were cleaned up.

### Checks

- 302 offline checks (5 new in `test/transcript-test.mjs` with the mode, 3 more for the budget/progress/
  `maxChars` fixes), plus the live HTTP and stdio suites.

## [1.1.1] - 2026-11-10

### Fixed

- **`dsh_list_sessions` stops paying for what a page does not use** (issue #2). Two costs sat in the
  default path: the controller summarizes every session with its projections to sort by last activity,
  and every returned row resolved its title through the Host. On this machine's 890-session library a
  200-row page took **5.4 s** — almost all of it title lookups (≈26 ms/row) — while the header-only
  catalogue answered in milliseconds.
  - `titles: false` skips the per-row title lookup; rows carry no `title`.
  - `order: "created"` reads `sessionQuery.listSessions()` (detached headers, newest created first) instead
    of the projection pass. Rows then carry `createdAt` and no `updatedAt`; `running` still comes from the
    live agent registry. A deployment that mounts no `sessionQuery` falls back to activity order and the
    payload says `orderFallback: true`.
  - Both defaults are unchanged (`order: "activity"`, `titles: true`), so existing callers see the same
    rows; a collector can now walk a whole library without a second per page.
- The controller's cancellation signal is passed where the Host expects it (`controller.list(signal)`
  rather than `controller.list({}, signal)`), so a caller that hangs up now cancels the listing too.

### Checks

- 294 offline checks (3 new in `test/integration/sessions-and-identity.mjs`: the header catalogue skips
  the projection pass and titles, the default keeps activity order, and the fallback is reported).

## [1.1.0] - 2026-11-09

### Added

- **Scheduled tasks over MCP — the headline of this minor release.** Five tools over the Host `schedule`
  service, the same tasks the Web Automation page and the `schedule_*` agent tools manage:
  `dsh_schedule_create` (an RRULE — one `DTSTART` line plus one `RRULE` line — or the full `timing`
  selector), `dsh_schedule_list`, `dsh_schedule_view`, `dsh_schedule_edit` (update, pause, resume, delete,
  with `expectedUpdatedAt` for a conditional write) and `dsh_schedule_run` (deliver once now without moving
  the occurrence). The destination is an existing session (`sessionId`), the calling session
  (`this_session`), one reused session (`new_once`), or a new session per delivery (`new`).
- The full `timing` selector takes exactly `kind` plus its snake_case selector, nested for
  `daily`/`weekly`/`cron`: `{kind:"daily",daily:{time,time_zone}}`,
  `{kind:"cron",cron:{expression,time_zone}}`, `{kind:"weekly",weekly:{time,time_zone,weekdays}}`,
  `{kind:"after",after_seconds}`, `{kind:"every",every_seconds}`, `{kind:"at",at}`,
  `{kind:"rrule",rrule}`.
- Every task is returned with `scheduledAtLocal` in its own zone — the explicit `time_zone` of a
  cron/daily/weekly rule, or the `TZID` of an RRULE; elapsed and absolute rules display in UTC, as the
  Harness agent tools do — because the stored instant is UTC and the display zone is what a person checks.
- The task catalogue is Host-wide: `dsh_schedule_list` returns tasks other sessions created, and
  `dsh_schedule_edit` changes any of them by id; only the destination names a session. `this_session` needs
  a calling DSH session, so an external MCP client is refused with a pointer to `sessionId`/`new_once`/`new`.
- Harness input failures keep their code (`invalid_rule`, `invalid_time_zone`, `not_future`,
  `frequency_too_high`, `subagent_session`, …) in the model-readable message, and a deployment without the
  `schedule` service says so instead of failing silently.

### Compatibility

- Additive only, so a minor release per the [status section](README.md#状态): the original 21 tool
  names, their schemas, the resource URIs, the configuration fields and the MCP protocol surface are
  unchanged; `dsh_status.toolNames` grows from 21 to 26.

### Checks

- 291 offline checks (14 new in `test/integration/schedule-tools.mjs`), plus the live HTTP and stdio suites.
  Verified against a live Host: all seven timing selectors create, pause/resume works, a stale
  `expectedUpdatedAt` returns `schedule_conflict`, a malformed rule returns `invalid_rule`, an external
  caller is refused for `this_session`, and `dsh_schedule_run` delivers into the reserved session.

### Note

- 1.0.5 and 1.0.6 were published earlier the same day to unblock that rollout (the feature, then a
  documentation correction to the timing shapes). This version carries the same code with consolidated
  notes; upgrade to 1.1.0.

## [1.0.6] - 2026-11-09

### Fixed

- **The documented `timing` shapes match the Host contract.** The full-selector form takes exactly
  `kind` plus its snake_case selector, nested for `daily`/`weekly`/`cron`:
  `{kind:"daily",daily:{time,time_zone}}`, `{kind:"cron",cron:{expression,time_zone}}`,
  `{kind:"weekly",weekly:{time,time_zone,weekdays}}`, `{kind:"after",after_seconds}`,
  `{kind:"every",every_seconds}`, `{kind:"at",at}`, `{kind:"rrule",rrule}`. The tool description and the
  bilingual docs had shown a flat camelCase form that the Host refuses; the plugin never translated it, so
  only the documentation was wrong. Verified against a live Host: all seven selectors create, and the flat
  form is refused with `invalid_rule`.
- The integration harness now applies the same validation, so a documented shape the Host would reject
  fails the suite instead of passing.

## [1.0.5] - 2026-11-09

### Added

- **Scheduled tasks over MCP.** Five tools manage the same Host tasks the Web Automation page and the
  `schedule_*` agent tools use: `dsh_schedule_create` (an RRULE — one `DTSTART` line plus one `RRULE` line
  — or the full `timing` selector: `after`, `at`, `every`, `daily`, `weekly`, `cron`, `rrule`),
  `dsh_schedule_list`, `dsh_schedule_view`, `dsh_schedule_edit` (update, pause, resume, delete, with
  `expectedUpdatedAt` for a conditional write) and `dsh_schedule_run` (deliver once now without moving the
  occurrence). The destination is an existing session (`sessionId`), the calling session (`this_session`),
  one reused session (`new_once`), or a new session per delivery (`new`).
- Every task is returned with `scheduledAtLocal` in its own zone — the explicit `timeZone` of a
  cron/daily/weekly rule, or the `TZID` of an RRULE — because the stored instant is UTC and the display zone
  is what a person checks.
- The task catalogue is Host-wide: `dsh_schedule_list` returns tasks other sessions created, and
  `dsh_schedule_edit` changes any of them by id; only the destination names a session. `this_session` needs
  a calling DSH session, so an external MCP client is refused with a pointer to `sessionId`/`new_once`/`new`.
- Harness input failures keep their code (`invalid_rule`, `invalid_time_zone`, `not_future`,
  `frequency_too_high`, `subagent_session`, …) in the model-readable message, and a deployment without the
  `schedule` service says so instead of failing silently.
- The published table grows to 26 tools, so `dsh_status.toolNames` and the DSH-facing catalogue follow;
  the three-tool front door's index stays under its 3.5 KB ceiling.

### Changed

- The Client half's panel copy advertises the current published count.

### Checks

- 291 offline checks (14 new in `test/integration/schedule-tools.mjs`), plus the live HTTP and stdio suites.

## [1.0.4] - 2026-11-06

### Added

- **A delivered message says who sent it.** Every internal message this package hands a session already carried a
  durable `source` naming the sender — a prompted session (`dsh-mcp-server`), a work-sync notice or report
  (`dsh-work-sync`, whose `source.sessionId` is the asking session). The Chat renders only the body, so those
  rows read as if the person typed them. The Client half now registers one line in
  `conversation.chat.user.before` — above the bubble, inside the same right-aligned row — naming the sending
  Session (`displayTitle`, then the subagent label, then a short id) and the kind of delivery; clicking it opens
  that Session. The same line covers the Harness's own relays (`agent-message`, `team-message`,
  `subagent-settled`, which name the sender on `source.senderSessionId`).
- What this endpoint delivers renders as a **bubble**, not a wake card. DSH draws a `turn-trigger` card for any
  message that starts a turn on its own, and picks its title from the source family; this endpoint's kinds had no
  entry, so a delivered prompt read "a request started this turn". The Client half shadows that keyed cell (same
  key, lower priority) and renders `dsh-mcp-server` and `dsh-work-sync` deliveries the way the person reads them
  — right-aligned bubble, sending Session above it, one click to open it — while every other wake family keeps
  the shipped card, its clock and its disclosure.
- The bubble is a switch, not a decree. The bundle page offers "内部消息的呈现": **气泡** (default) or **提醒卡片**,
  the shipped wake card. It is stored on this row as `internalMessageStyle` (`bubble` | `card`), validated like
  every other setting, and read once per activation — saving it reloads this half, so no stale value survives.
- A delivered bubble reuses the Harness's own UI: `UserMessageBubble` for the chassis and `MarkdownText` for the
  body, both resolved from the primitives the page already seeds, with a plain-text fallback when Markdown
  rendering fails. A look-alike bubble that drifts from the theme is worse than no bubble.
- A delivered bubble folds itself when it is long. A prompt handed to a session can run to many screens and used to
  push every following turn out of view: past 12 lines or 700 characters the bubble clamps to a fixed height
  (fading at the edge) behind "Show all (N lines)", which expands it and folds it back.
- The chain entry carries a selector that declines every row naming no sender, so an ordinary prompt — and a
  delivery made on behalf of an external MCP client, which has no Session id — renders exactly as before.

### Changed

- `dsh.client.inject` now lists `@deepseek-ai/dsh-client-ui-chat`, the module that declares the slot this entry
  renders into.
- 277 offline checks (32 in the client half, fourteen of them new), 46 live MCP checks, 4 stdio bridge checks.

## [1.0.3] - 2026-11-05

### Changed

- Re-validated against **DSH 0.2.2-rc.1** (Cordis 4.1.0): 263 offline checks, 46 live MCP checks, 4 stdio bridge
  checks. Nothing in the upgrade required a code change — the composer still accepts this package's `dsh.client`
  declaration (`dsh_status.clientPage.inGraph` is `true`), the composition primitives (`ctx.effect`,
  `ctx.inject`, `ctx.on`, `ctx.webServer.register`) and the `agents` / `sessionController` / `sessionQuery` /
  `permissionPresets` / `commands` / `workspaceRegistry` services kept their contracts, and both official MCP
  SDK builds (bundled 2.2.0 and current 2.4.0) handshake against the live endpoint.
- Understands DSH 0.2.2's permission vocabulary. The new reserved `auto` preset (per-call review in a
  `danger-full-access` sandbox, present only while its integration is composed) is clamped by the sandbox it
  grants rather than by its name, and a session an internal caller starts no longer risks inheriting it as the
  "widest preset at this rung". `custom` — the derived reading when a session's knobs match no preset — is
  never granted as a name.

### Notes

- `DSH_MCP_URL` is published into the Host process, not into model-facing shells: DSH's `dsh-shell-env` builds a
  curated `DSH_*` namespace per shell call, so only a `!!js` patch expression (or anything else running
  in-process) sees the URL.
- `dsh_list_permission_presets` reports whatever the deployment composes, so a Host with the review integration
  live lists four presets instead of three.

## [1.0.2] - 2026-10-30

### Fixed

- A tool call that blocks longer than a client's own response timeout no longer looks like a dropped
  connection. The HTTP route used to hold a silent `application/json` reply for the whole call — no status
  line, no headers — so an undici-based client (Node's `fetch`, hence the stdio bridge, Claude Code, Codex)
  gave up at its 300 s `headersTimeout` and reported `fetch failed`, while `dsh_read_session` kept working.
  A reply still pending after 10 s now switches to `text/event-stream`: headers immediately, a
  `: keep-alive` comment every 15 s, then the JSON-RPC response as the closing `message` event. Fast calls
  keep the plain JSON body, and a client whose `Accept` does not name `text/event-stream` is never streamed to.
- The stdio bridge parses that event stream — it would otherwise fail every long wait with a JSON parse
  error — and re-reads `$DSH_HOME/mcp/dsh-mcp-endpoint.json` before each request, so a Harness that
  restarted on a new port is picked up without restarting the harness that launched it.

### Notes

- Reproduced before the fix: `dsh_wait_session` with `timeoutMs: 420000` through the bridge returned
  `-32000` "endpoint is unavailable: fetch failed" at 300.9 s, while `dsh_read_session` answered in ~0.7 s
  throughout and `curl` (no header timeout of its own) stayed connected. Old transcripts show the same
  signature: every failing wait took 304 s and asked for more than 300 s, every passing one finished within 244 s.
- DSH's own MCP client caps each tool call at the row's `toolCallTimeoutMs` (60 s by default). That ceiling is
  client-side and a server cannot lift it: raise it for long waits, or wait in shorter installments.

## [1.0.1] - 2026-10-30

### Changed

- Re-validated against **DSH 0.2.1-rc.5** (Cordis 4.0.5): 250 offline checks, 46 live MCP checks, 4 stdio
  bridge checks, and a handshake from the official MCP client (`@modelcontextprotocol/client` 2.2.0 and
  2.4.0) against the running endpoint. rc.5's stricter client composition still accepts this package's
  `dsh.client` declaration, and the endpoint still advertises 21 tools, 3 resources and 1 template.
- The plugin publishes its endpoint URL as `DSH_MCP_URL` for in-process consumers. Newer Harnesses bind an
  OS-assigned Web port, so a profile row that points DSH's own MCP client back at this endpoint can no
  longer hardcode one; the `selfcheck` bundle follows the environment variable instead.

### Notes

- The `dsh-mcp-selfcheck` row is disabled in the desktop profile: with a dynamic port it could only dial a
  dead URL, and the plugin's own front door already gives sessions the same tools at a fraction of the
  prompt cost. Pin the Web port to bring the native `mcp__dsh__*` shape back.

## [1.0.0] - 2026-10-27

### Changed

- First stable release. The package is `dsh-mcp-btwy`, installable from npm, with two bundle rows
  (`dsh-mcp-btwy`, `dsh-mcp-btwy/work-sync`), 21 MCP tools and 3 resources documented under `docs/`.
  A profile that depended on the profile-local `@local/dsh-mcp-server` must switch its dependency.
- The READMEs name the package in the title and link the npm page; 0.23.1 carried that change.

### Notes

- 1.0.0 marks the point where the tool names, resource URIs, configuration fields and the MCP protocol
  surface are treated as stable: breaking one of them takes a major release.

## [0.23.1] - 2026-10-27

### Changed

- The README title names the published package — `# DSH MCP Server (dsh-mcp-btwy)` — and an npm badge
  links the registry page, so the GitHub page, the npm page and the Plugins page agree on one name.

## [0.23.0] - 2026-10-27

### Changed

- The package is now `dsh-mcp-btwy` and is published to npm, so the Plugins page's **Add plugin**
  field and `dsh plugin add dsh-mcp-btwy` install it without cloning the repository. The bundle rows
  in `cordis.patch.yml` follow the package name, as the loader resolves each row by module name.
- Both READMEs lead with the npm install and keep the source install as the fallback, and they now
  state the security boundary up front: loopback binding, the bearer token with no query-string form,
  `restrictToOwner`, and what `answerApprovals` hands over.
- `publishConfig.access` is `public`, and `.github/workflows/publish.yml` publishes a tag through
  npm trusted publishing (or a `NPM_TOKEN` secret before that is configured), with provenance.

### Migration

- A profile that depended on `@local/dsh-mcp-server` (Git or link) must switch the dependency to
  `dsh-mcp-btwy`: the patch row names changed with the package, so the old dependency no longer
  matches the rows the bundle inserts.

## [0.22.0] - 2026-10-27

### Added

- `answerApprovals` and `answerQuestions` split the old `answerUserRequests`
  umbrella: a question is a normal decision, while an approval grants a sandbox
  escalation, so a deployment can now enable either one. The umbrella still sets
  both defaults and an explicit per-kind value wins.
- The Plugins page panel offers a switch for each kind, `dsh_status.answering`
  reports the effective pair (and `answerOwnedSessionsOnly`), and `/mcp-config`
  accepts both fields.
- Two integration checks cover hook registration and the route patch; the client
  half renders and operates both switches (249 offline checks).

## [0.21.0] - 2026-10-26

### Added

- Configuration presets: `preset: delegate | strict | observer` fills only the
  fields the row leaves unset, and an explicit field always wins. `delegate` is
  the default; `strict` isolates callers (`restrictToOwner`, queued busy prompts)
  and stays out of the answerer race; `observer` keeps the endpoint MCP-only,
  out of the sidebar, and answer-free. The `/mcp-config` route accepts the patch,
  and `dsh_status` reports `configPreset`.
- Five integration checks cover preset resolution, explicit overrides, the load
  error for an unknown name, and the configuration-route patch (247 offline checks).

### Fixed

- The live end-to-end suite expected the eighteen-tool table from before
  must-reply questions, so it failed on every run since 0.20.2. It now derives
  the expected names from `lib/capabilities/definitions.js` and validates the
  deployment's own busy-delivery setting instead of hard-coding `setting`.

## [0.20.5] - 2026-10-26

### Added

- `test/mcp-conformance-test.mjs`: 26 protocol checks against the real route —
  revision negotiation, capabilities, tools/resources methods, JSON-RPC error
  envelopes, authentication, and stateless transport.
- `docs/en/protocol.md` / `docs/zh/protocol.md`: the supported MCP revisions,
  methods, notifications, error codes, authentication, and explicit non-support.

### Changed

- `test/plugin-integration-test.mjs` (1936 lines, 123 checks) split into
  `test/helpers/plugin-harness.mjs` and six domain files under
  `test/integration/`; each file runs on its own fake Harness.
- 242 offline checks (was 216).

### Fixed

- `index.js` reported the stale version `0.20.3` through `initialize`,
  `serverInfo`, and `dsh_status`; the constant now follows `package.json`.

## [0.20.4] - 2026-10-26

### Added

- CI workflow running the offline suite and a documentation guard on every push.
- `scripts/check-docs.mjs` (`npm run check:docs`): every relative link and anchor
  resolves, and `docs/zh/` keeps the same headings, tables, fences, and inline
  identifiers as `docs/en/`.

### Changed

- `lib/dsh-capabilities.js` split from 2920 to 2040 lines: the tool/resource
  catalogue moved to `lib/capabilities/definitions.js` and the pending-decision
  fold plus parking hooks to `lib/capabilities/requests.js`.
- `dsh_status.sync.peersAsked` now names both sides (`asker`, `peer`, plus the
  compatibility `sessionId` and the `turn` that asked); a replayed
  `turn/start` no longer spends a second round.
- README restructured into progressive disclosure: a Chinese entry README
  (default), an English mirror, and eight topic documents per language under
  `docs/`.

## [0.20.3] - 2026-10-25

### Fixed

- Deliveries made from a `session/event` listener (must-reply reminder
  injections and withdrawals, work-sync reports and timeout lines) now yield one
  microtask before appending, so they no longer hit DSH's
  "session append cannot reenter" rejection inside the session commit.

## [0.20.2] - 2026-10-23

### Fixed

- Must-reply reminders ride assistant messages and tool results as well, and a
  refused injection explains its reason in `questions.activity.lastError`.

## [0.20.1] - 2026-10-23

### Fixed

- Reminders are injected into calls the target already makes (the Harness's
  no-wake `inject` path) instead of waking it with a new turn.
- A human stop settles an open question with `status: "stopped"`; a session
  stopped by a person is never woken by a question, and asking it again is
  refused until it resumes.

## [0.20.0] - 2026-10-23

### Added

- Must-reply questions between sessions: `dsh_ask_session` blocks the asking
  turn, `dsh_answer_question` settles it by id, and `dsh_get_question` re-reads
  the question when only the id was reminded.

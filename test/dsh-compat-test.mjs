#!/usr/bin/env node
/**
 * DSH 0.3 compatibility: the three surfaces that changed under this plugin.
 *
 * DSH 0.3.0-rc.1 asks every `webServer` route for an `auth` policy, replaced the
 * tool registry's `schemas()` with `getAll(scope)`, and dropped the `when`
 * option from `tools.register()` in favour of scope composition through
 * `tools.include()`. Each check here pins one of those, and each fails on the
 * shape the plugin shipped before it learned about 0.3.
 *
 * The 0.2 shapes stay covered: `test/integration/*` and `test/tool-scope-*` run
 * against a registry without `include`, which is the older Harness.
 *
 * Run: node test/dsh-compat-test.mjs
 */

import assert from 'node:assert/strict'

import { createPluginHarness, INTERNAL_AGENT } from './helpers/plugin-harness.mjs'

let passed = 0
const failures = []

async function check(name, run) {
  try {
    await run()
    passed += 1
    console.log(`ok - ${name}`)
  } catch (error) {
    failures.push({ name, error })
    console.log(`FAIL - ${name}\n  ${error && error.message ? error.message : String(error)}`)
  }
}

// 1. Route admission ---------------------------------------------------------

const routes = await createPluginHarness({ label: 'dsh-compat-routes' })
try {
  await check('every webServer route declares an anonymous auth policy', () => {
    const registered = routes.routes
    assert.ok(registered.length >= 4, `expected the four plugin routes, saw ${registered.length}`)
    for (const route of registered) {
      assert.equal(route.auth, 'anonymous', `route ${route.path} must be admitted without a Peer; its own token is the gate`)
    }
  })
} finally {
  await routes.close()
}

// 2. `dsh_list_tools` against a registry without `schemas()` -----------------

const scoped = await createPluginHarness({ label: 'dsh-compat-tools', toolsRegistry: 'scoped' })
try {
  await check('dsh_list_tools reads getAll(agent) when the registry has no schemas()', async () => {
    // The scope document loads asynchronously; a synchronous judgement before
    // that answers "not visible", so wait for the plugin to report first.
    await fetch(scoped.scopeUrl)
    // Reach the tool the way a Session does: through the front door, with its Agent.
    const [inclusion] = scoped.toolInclusions()
    assert.ok(inclusion, 'a scoped registry receives an inclusion')
    const frontDoor = inclusion.get('dsh_mcp_call', INTERNAL_AGENT)
    assert.ok(frontDoor, 'the front door is visible in a global scope')
    const payload = await frontDoor.execute(
      { tool: 'dsh_list_tools', arguments: {} },
      { agent: INTERNAL_AGENT },
    )
    // The front door hands back the canonical payload; an MCP tool result wraps it.
    const listing = payload.structuredContent ?? (payload.content ? JSON.parse(payload.content[0].text) : payload)
    assert.ok(listing.count > 0, 'the registry answers tools, so the listing cannot be empty')
    assert.equal(scoped.toolsScopeCalls().at(-1), INTERNAL_AGENT, 'the listing asks for the calling agent\'s scope')
  })
} finally {
  await scoped.close()
}

// 3. Tool-scope visibility through `include()` -------------------------------

const gated = await createPluginHarness({
  label: 'dsh-compat-scope',
  toolsRegistry: 'scoped',
  toolScope: { mode: 'selected', workspaceIds: [] },
})
try {
  await check('a scoped registry receives one filtering inclusion, not global registrations', async () => {
    await fetch(gated.scopeUrl)
    const inclusions = gated.toolInclusions()
    assert.equal(inclusions.length, 1, 'exactly one inclusion carries the DSH tool surface')
    assert.equal(gated.toolsRegistered().length, 0, 'nothing is registered into the root when a scope is configured')
  })

  await check('the inclusion hides the tools from a workspace outside the scope', async () => {
    await fetch(gated.scopeUrl)
    const [inclusion] = gated.toolInclusions()
    assert.equal(inclusion.getAll(INTERNAL_AGENT).length, 0, 'a refused workspace sees no DSH tool')
    assert.equal(inclusion.get('dsh_mcp_open', INTERNAL_AGENT), undefined)
  })

  await check('a scope-less read answers with the published surface', async () => {
    await fetch(gated.scopeUrl)
    const [inclusion] = gated.toolInclusions()
    // No viewer is a root listing (`dsh_list_tools` for an external client), not a
    // Session to hide from: the selected scope governs Sessions, not the listing.
    assert.ok(inclusion.getAll(undefined).length > 0, 'the deployment still publishes its front door')
    assert.ok(inclusion.get('dsh_mcp_open', undefined), 'the front door is readable without a Session')
  })

  await check('a selected workspace that holds the session is admitted', async () => {
    // The admitting half of the judgement: a workspace the operator picked, with
    // this Session listed as a member. `global` would bypass the placement.
    await gated.saveToolScope({ mode: 'selected', workspaceIds: [] })
    const [inclusion] = gated.toolInclusions()
    assert.equal(inclusion.getAll(INTERNAL_AGENT).length, 0, 'an empty selection admits nobody')
    const workspace = await gated.workspaceRegistry.create('/repo/selected')
    await workspace.attachSession('live-session')
    await gated.saveToolScope({ mode: 'selected', workspaceIds: [workspace.id] })
    assert.ok(
      inclusion.getAll(INTERNAL_AGENT).length > 0,
      'the Session is a member of a selected workspace, so the tools are visible',
    )
  })

  await check('the inclusion offers the tools once the scope admits the workspace', async () => {
    const [inclusion] = gated.toolInclusions()
    await gated.saveToolScope({ mode: 'global' })
    assert.ok(inclusion.getAll(INTERNAL_AGENT).length > 0, 'a global scope admits every workspace')
    assert.ok(inclusion.get('dsh_mcp_open', INTERNAL_AGENT), 'the front door is visible again')
  })
} finally {
  await gated.close()
}

// 4. Tools opened through `dsh_mcp_open` stay gated --------------------------

const opened = await createPluginHarness({ label: 'dsh-compat-open', toolsRegistry: 'scoped' })
try {
  await check('an opened tool is included with the same scope filter, not registered raw', async () => {
    await fetch(opened.scopeUrl)
    // `dsh_mcp_open` registers into the calling Agent's own scope, so it needs an
    // Agent with a context rather than the bare shape the other checks use.
    const agent = opened.makeAgent()
    const [inclusion] = opened.toolInclusions()
    const frontDoor = inclusion.get('dsh_mcp_open', agent)
    assert.ok(frontDoor, 'the open tool is reachable in a global scope')
    const result = await frontDoor.execute(
      { tools: ['dsh_list_tools'] },
      { agent },
    )
    assert.ok((result.opened ?? []).includes('dsh_list_tools'), `the open must report the tool: ${JSON.stringify(result)}`)

    const sources = opened.agentIncludes(agent)
    assert.equal(sources.length, 1, '0.3 opens through one inclusion, so the scope keeps deciding')
    const [agentView] = sources
    assert.ok(agentView.get('dsh_list_tools', agent), 'the opened tool is visible while the scope admits it')

    await opened.saveToolScope({ mode: 'selected', workspaceIds: [] })
    assert.equal(
      agentView.get('dsh_list_tools', agent),
      undefined,
      'a workspace that leaves the selection loses the opened tool on the next composition',
    )
  })
} finally {
  await opened.close()
}

// 4. `agent/created` priming ---------------------------------------------------

const primed = await createPluginHarness({
  label: 'dsh-compat-prime',
  toolsRegistry: 'scoped',
  toolScope: { mode: 'selected', workspaceIds: ['ws-1'] },
})
try {
  // The only thing that can place this Session is its directory: the workspace
  // holds no membership yet, which is exactly the cold case priming exists for.
  const cold = { session: { id: 'cold-session', header: { id: 'cold-session', cwd: '/work/selected' } } }

  await check('a Session placed only by path is hidden until priming runs', async () => {
    await primed.services.workspaceRegistry.create('/work/selected')
    const [inclusion] = primed.toolInclusions()
    assert.equal(inclusion.get('dsh_mcp_open', cold), undefined, 'nothing has resolved that directory yet')
  })

  await check('agent/created primes the placement, and the tools appear', async () => {
    const listener = primed.hooks.get('agent/created')
    assert.ok(listener, 'the plugin listens for created agents')
    await listener({ agent: cold, source: 'web' })
    const [inclusion] = primed.toolInclusions()
    assert.ok(inclusion.get('dsh_mcp_open', cold), 'the primed Session belongs to a selected workspace')
  })
  await check('attaching the Session to a selected workspace lifts the hiding', async () => {
    const stray = { session: { id: 'stray-session', header: { id: 'stray-session', cwd: '/work/unknown' } } }
    await primed.hooks.get('agent/created')({ agent: stray, source: 'web' })
    const [inclusion] = primed.toolInclusions()
    assert.equal(inclusion.get('dsh_mcp_open', stray), undefined, 'nothing places that directory')

    // The UI can attach a Session to a workspace after the fact; the next
    // composition must follow, without waiting for the scope document to change.
    const selected = primed.services.workspaceRegistry.list().find((workspace) => workspace.path === '/work/selected')
    await selected.attachSession('stray-session')
    assert.ok(inclusion.get('dsh_mcp_open', stray), 'the registry now places it inside the selection')
  })
} finally {
  await primed.close()
}

// 5. A Host that publishes an inclusion it cannot unwind ---------------------

const ununwound = await createPluginHarness({
  label: 'dsh-compat-no-disposer',
  toolsRegistry: 'scoped',
  includeDisposer: false,
})
try {
  await check('an inclusion without a disposer is published once, not registered again', () => {
    assert.equal(
      ununwound.toolsRegistered().length,
      0,
      'the inclusion already carries the tools; registering them too lists every one twice',
    )
    const [inclusion] = ununwound.toolInclusions()
    assert.ok(inclusion, 'the inclusion itself is still live')
    const names = inclusion.getAll(INTERNAL_AGENT).map((definition) => definition.name)
    assert.equal(new Set(names).size, names.length, 'no tool may appear twice in the composed surface')
  })
} finally {
  await ununwound.close()
}

console.log(`\n${passed} dsh compatibility checks passed`)
if (failures.length) {
  console.log(`${failures.length} failed`)
  process.exitCode = 1
}

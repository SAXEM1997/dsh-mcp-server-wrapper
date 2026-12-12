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
  // The scope document loads asynchronously; a synchronous judgement before that
  // answers "not visible", so wait for the plugin to report before asking.
  await fetch(scoped.scopeUrl)
  await check('dsh_list_tools reads getAll(agent) when the registry has no schemas()', async () => {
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
  await fetch(gated.scopeUrl)
  await check('a scoped registry receives one filtering inclusion, not global registrations', () => {
    const inclusions = gated.toolInclusions()
    assert.equal(inclusions.length, 1, 'exactly one inclusion carries the DSH tool surface')
    assert.equal(gated.toolsRegistered().length, 0, 'nothing is registered into the root when a scope is configured')
  })

  await check('the inclusion hides the tools from a workspace outside the scope', () => {
    const [inclusion] = gated.toolInclusions()
    assert.equal(inclusion.getAll(INTERNAL_AGENT).length, 0, 'a refused workspace sees no DSH tool')
    assert.equal(inclusion.get('dsh_mcp_open', INTERNAL_AGENT), undefined)
  })

  await check('a selected scope admits no scope-less read', () => {
    const [inclusion] = gated.toolInclusions()
    assert.equal(inclusion.getAll(undefined).length, 0, 'no viewing scope means no judgement, so the answer is no')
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

console.log(`\n${passed} dsh compatibility checks passed`)
if (failures.length) {
  console.log(`${failures.length} failed`)
  process.exitCode = 1
}

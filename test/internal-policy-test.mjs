#!/usr/bin/env node
/**
 * The internal-caller policy, end to end.
 *
 * `strict` keeps every clamp; `cross-workspace` lifts the cwd/workspace containment
 * (new sessions and target sessions) while the preset and approval ceilings stay;
 * `trusted` also lifts those ceilings. New-session schedule targets are refused
 * below `trusted` because the Host cannot pin their permission preset.
 * The subagent routing boundary is DSH's and is not tested here because no
 * setting can lift it.
 *
 * Run: node test/internal-policy-test.mjs
 */

import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { apply } from '../index.js'
import { validateConfigPatch } from '../lib/config-route.js'
import { createPluginHarness, makeContext, makeServices } from './helpers/plugin-harness.mjs'

const root = await mkdtemp(join(tmpdir(), 'dsh-mcp-policy-root-'))
const outside = await mkdtemp(join(tmpdir(), 'dsh-mcp-policy-outside-'))
const agent = { id: 'agent-policy', session: { header: { id: 'session-policy', cwd: root } } }
const RRULE = 'DTSTART;TZID=Asia/Shanghai:20261110T090000\nRRULE:FREQ=DAILY'

async function expectError(fn, pattern, label) {
  try {
    await fn()
  } catch (error) {
    assert.match(String(error?.message ?? error), pattern, label)
    return
  }
  assert.fail(`${label}: expected a refusal`)
}

function metaCall(h, tool, args) {
  const definition = h.registeredTools().find((entry) => entry.name === 'dsh_mcp_call')
  assert.ok(definition, 'the lazy front door exposes dsh_mcp_call')
  return definition.execute({ tool, arguments: args }, { agent })
}

let strict
let cross
let trusted
try {
  // --- strict (the default) -------------------------------------------------
  strict = await createPluginHarness({ label: 'internal-policy-strict' })
  await expectError(
    () => metaCall(strict, 'dsh_run_prompt', { prompt: 'outside', cwd: outside }),
    /inside this caller's workspace/,
    'strict refuses a cwd outside the caller root',
  )
  await expectError(
    () => metaCall(strict, 'dsh_run_prompt', { prompt: 'wider', permissionPreset: 'danger-full-access' }),
    /wider than the calling DSH agent/,
    'strict refuses a wider preset',
  )
  await expectError(
    () => metaCall(strict, 'dsh_continue_session', { sessionId: 'session-missing', prompt: 'continue' }),
    /could not be resolved|outside this caller's workspace/,
    'an internal caller cannot fall back when the target session does not resolve',
  )
  console.log('ok - strict keeps the cwd and preset clamps')

  // --- cross-workspace ------------------------------------------------------
  cross = await createPluginHarness({ label: 'internal-policy-cross', applyOptions: { internalPolicy: 'cross-workspace' } })
  const crossed = await metaCall(cross, 'dsh_run_prompt', { prompt: 'outside', cwd: outside })
  assert.ok(crossed.sessionId, 'cross-workspace starts a session outside the caller root')
  assert.deepEqual(cross.appliedPermissions(), ['workspace-write'], 'cross-workspace still pins the child at the caller rung')
  await expectError(
    () => metaCall(cross, 'dsh_run_prompt', { prompt: 'wider', permissionPreset: 'danger-full-access' }),
    /wider than the calling DSH agent/,
    'cross-workspace keeps the preset ceiling',
  )
  console.log('ok - cross-workspace lifts the workspace containment')

  // --- trusted --------------------------------------------------------------
  trusted = await createPluginHarness({ label: 'internal-policy-trusted', applyOptions: { internalPolicy: 'trusted' } })
  const full = await metaCall(trusted, 'dsh_run_prompt', { prompt: 'outside', cwd: outside, permissionPreset: 'danger-full-access' })
  assert.ok(full.sessionId, 'trusted starts a session outside the caller root with a wider preset')
  assert.deepEqual(trusted.appliedPermissions(), ['danger-full-access'], 'trusted grants the requested preset')
  await metaCall(trusted, 'dsh_run_prompt', { prompt: 'no preset named', cwd: outside })
  assert.deepEqual(trusted.appliedPermissions(), ['danger-full-access'], 'trusted does not pin a preset when none was named')
  const external = await trusted.call('dsh_run_prompt', { prompt: 'from a token client', cwd: outside })
  const continued = await metaCall(trusted, 'dsh_continue_session', { sessionId: external.sessionId, prompt: 'continue' })
  assert.equal(continued.status, 'completed', 'trusted drives a writable session outside the caller workspace')
  const futureTask = await metaCall(trusted, 'dsh_schedule_create', {
    title: 'future', prompt: 'p', rrule: RRULE,
  })
  assert.ok(futureTask.id, 'trusted may create a schedule target that creates its session later')
  assert.equal(futureTask.target.kind, 'new_once', 'trusted keeps the creating target kind')
  const futureWithCwd = await metaCall(trusted, 'dsh_schedule_create', {
    title: 'future with cwd', prompt: 'p', rrule: RRULE, cwd: outside,
  })
  assert.deepEqual(futureWithCwd.target.create, { cwd: outside }, 'a defaulted creating target keeps its cwd instead of dropping it')
  const emptyCwd = await metaCall(trusted, 'dsh_schedule_create', {
    title: 'empty cwd', prompt: 'p', rrule: RRULE, cwd: '',
  })
  assert.equal(emptyCwd.target.create, undefined, 'an empty cwd names nothing and is not sent as a create field')
  for (const [args, label] of [
    [{ title: 'conflict', prompt: 'p', rrule: RRULE, sessionId: external.sessionId, cwd: outside }, 'a named session target'],
    [{ title: 'conflict', prompt: 'p', rrule: RRULE, target: 'this_session', agentPreset: 'review' }, 'this_session'],
  ]) {
    await expectError(
      () => metaCall(trusted, 'dsh_schedule_create', args),
      /require a creating target/,
      `${label} rejects create-only cwd/agentPreset instead of ignoring them`,
    )
  }
  console.log('ok - trusted lifts the cwd, preset, target and schedule-create clamps')

  // cross-workspace lifts workspace containment for targets too, at the same rung.
  const continuedCross = await metaCall(cross, 'dsh_continue_session', { sessionId: crossed.sessionId, prompt: 'continue' })
  assert.equal(continuedCross.status, 'completed', 'cross-workspace drives the session it started outside the caller root')
  const externalForCross = await cross.call('dsh_run_prompt', { prompt: 'from a token client', cwd: outside })
  const continuedExternal = await metaCall(cross, 'dsh_continue_session', { sessionId: externalForCross.sessionId, prompt: 'continue' })
  assert.equal(continuedExternal.status, 'completed', 'cross-workspace drives an outside writable session at its own rung')
  console.log('ok - cross-workspace lifts workspace containment for targets at its own rung')

  // --- schedules: existing targets are checked, new targets need trusted ----
  const rrule = RRULE
  await expectError(
    () => metaCall(strict, 'dsh_schedule_create', { title: 'new session', prompt: 'p', rrule }),
    /creates a new session/,
    'strict refuses a schedule target that would create a session',
  )
  const strictExternal = await strict.call('dsh_run_prompt', { prompt: 'outside', cwd: outside })
  await expectError(
    () => metaCall(strict, 'dsh_schedule_create', { title: 'outside', prompt: 'p', rrule, sessionId: strictExternal.sessionId }),
    /outside this caller's workspace/,
    'strict refuses a schedule target outside its workspace',
  )
  const strictTask = await strict.call('dsh_schedule_create', {
    title: 'outside task', prompt: 'p', rrule, sessionId: strictExternal.sessionId,
  })
  await expectError(
    () => metaCall(strict, 'dsh_schedule_run', { id: strictTask.id }),
    /outside this caller's workspace/,
    'strict checks the stored destination before running a task',
  )
  await expectError(
    () => metaCall(strict, 'dsh_schedule_edit', { id: strictTask.id, action: 'update', title: 'renamed' }),
    /outside this caller's workspace/,
    'strict checks the stored destination before editing a task',
  )
  const strictFuture = await strict.call('dsh_schedule_create', { title: 'future', prompt: 'p', rrule })
  await expectError(
    () => metaCall(strict, 'dsh_schedule_run', { id: strictFuture.id }),
    /creates a new session/,
    'strict refuses to run a task whose stored target creates a session',
  )
  await expectError(
    () => metaCall(strict, 'dsh_schedule_edit', { id: strictFuture.id, action: 'update', title: 'renamed' }),
    /creates a new session/,
    'strict refuses to edit a task whose stored target creates a session',
  )
  const pausedFuture = await metaCall(strict, 'dsh_schedule_edit', { id: strictFuture.id, action: 'update', active: false })
  assert.equal(pausedFuture.status, 'paused', 'pausing a creating-target task is safe and allowed')
  await expectError(
    () => metaCall(cross, 'dsh_schedule_create', { title: 'new session', prompt: 'p', rrule }),
    /creates a new session/,
    'cross-workspace still refuses a schedule target that would create a session',
  )
  const crossTask = await metaCall(cross, 'dsh_schedule_create', {
    title: 'outside', prompt: 'p', rrule, sessionId: externalForCross.sessionId,
  })
  assert.ok(crossTask.id, 'cross-workspace schedules to an outside session at its own rung')
  await metaCall(cross, 'dsh_schedule_run', { id: crossTask.id })
  console.log('ok - internal schedules reuse existing targets and refuse new-session targets')

  // --- trusted approval settlement -----------------------------------------
  const approval = await createPluginHarness({
    label: 'internal-policy-approval',
    applyOptions: { internalPolicy: 'trusted', answerUserRequests: true, requestAnswerTimeoutMs: 60_000 },
  })
  try {
    const owned = await approval.call('dsh_run_prompt', { prompt: 'owned by a token client', cwd: outside })
    approval.seedEvents([
      { type: 'approval/asked', data: { id: 'audit-trusted', toolName: 'bash', callId: 'call-trusted', reason: 'escalate sandbox' } },
    ])
    const pending = approval.hooks.get('approval/request')(
      { agent: { session: { id: owned.sessionId } }, toolName: 'bash', callId: 'call-trusted', reason: 'escalate sandbox' },
      async () => 'unavailable',
    )
    let parked
    for (let attempt = 0; attempt < 100; attempt++) {
      const listing = await metaCall(approval, 'dsh_list_requests', { sessionId: owned.sessionId })
      parked = listing.sessions?.[0]?.pending?.approvals?.find((row) => row.id === 'audit-trusted')
      if (parked?.answerable) break
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    assert.equal(parked?.answerable, true, 'the approval is parked and answerable before it is settled')
    const settled = await metaCall(approval, 'dsh_answer_request', { requestId: 'audit-trusted', decision: 'allow' })
    assert.equal(settled.outcome, 'allowed-once', 'trusted settles an approval without holding danger-full-access')
    await Promise.race([
      pending,
      new Promise((_, reject) => setTimeout(() => reject(new Error('the parked approval did not resolve')), 1000)),
    ])
  } finally {
    await approval.close()
  }
  console.log('ok - trusted settles an approval')

  // --- trusted still honors ownership --------------------------------------
  const scoped = await createPluginHarness({
    label: 'internal-policy-owner',
    applyOptions: { internalPolicy: 'trusted', restrictToOwner: true },
  })
  try {
    const ownedByToken = await scoped.call('dsh_run_prompt', { prompt: 'owned by a token client', cwd: outside })
    await expectError(
      () => metaCall(scoped, 'dsh_continue_session', { sessionId: ownedByToken.sessionId, prompt: 'continue' }),
      /restrictToOwner/,
      'trusted still honors restrictToOwner',
    )
    const ownedTask = await scoped.call('dsh_schedule_create', {
      title: 'owned task', prompt: 'p', rrule: RRULE,
      sessionId: ownedByToken.sessionId,
    })
    await expectError(
      () => metaCall(scoped, 'dsh_schedule_run', { id: ownedTask.id }),
      /restrictToOwner/,
      'restrictToOwner also covers a stored schedule target',
    )
    const foreignRun = await scoped.rpc({
      jsonrpc: '2.0',
      id: scoped.nextId(),
      method: 'tools/call',
      params: { name: 'dsh_schedule_run', arguments: { id: ownedTask.id } },
    }, { headers: { 'x-dsh-mcp-client': 'someone-else' } })
    assert.ok(foreignRun.result?.isError, 'another external caller cannot run a task aimed at a session it does not own')
    assert.match(foreignRun.result.content[0].text, /restrictToOwner/, 'the external refusal names the ownership rule')
    await expectError(
      () => metaCall(scoped, 'dsh_schedule_edit', { id: ownedTask.id, action: 'update', cwd: outside }),
      /cwd.*agentPreset.*creating target/,
      'cwd/agentPreset without a creating target are refused, not silently dropped',
    )
    await expectError(
      () => metaCall(scoped, 'dsh_schedule_edit', {
        id: ownedTask.id, action: 'update', target: 'new', sessionId: ownedByToken.sessionId, cwd: outside,
      }),
      /require a creating target/,
      'a named session wins over target and still rejects create-only fields',
    )
    const emptyPreset = await scoped.call('dsh_schedule_create', {
      title: 'empty preset', prompt: 'p', rrule: RRULE, sessionId: ownedByToken.sessionId, agentPreset: '',
    })
    assert.ok(emptyPreset.id, 'an empty agentPreset names nothing and is not treated as an existing-session conflict')
    const renamed = await scoped.call('dsh_schedule_edit', {
      id: ownedTask.id, action: 'update', title: 'renamed', agentPreset: '',
    })
    assert.equal(renamed.title, 'renamed', 'create and edit agree that an empty agentPreset is absent')
  } finally {
    await scoped.close()
  }
  console.log('ok - trusted still honors restrictToOwner')

  // --- load-time validation -------------------------------------------------
  let loadError
  try {
    apply(makeContext(makeServices(), []), {
      token: 'typo-token',
      endpointFile: join(root, 'bad-policy-endpoint.json'),
      dshHome: root,
      internalPolicy: 'nope',
    })
  } catch (error) {
    loadError = error
  }
  assert.match(String(loadError?.message ?? ''), /internalPolicy/, 'an unknown policy fails at load, not at first call')
  console.log('ok - an unknown policy fails at load')

  // --- the config route -----------------------------------------------------
  assert.deepEqual(
    validateConfigPatch({ internalPolicy: 'strict' }).patch,
    { internalPolicy: 'strict' },
    'the config route accepts strict',
  )
  for (const value of ['cross-workspace', 'trusted']) {
    assert.deepEqual(validateConfigPatch({ internalPolicy: value }).patch, { internalPolicy: value }, `the config route accepts ${value}`)
  }
  assert.match(
    String(validateConfigPatch({ internalPolicy: 'nope' }).error),
    /internalPolicy.*strict.*cross-workspace.*trusted/,
    'the config route refuses an unknown policy',
  )
  const read = await (await fetch(strict.configUrl)).json()
  assert.equal(read.internalPolicy, 'strict', 'the settings snapshot reports the policy')
  const write = await (await fetch(strict.configUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ internalPolicy: 'trusted' }),
  })).json()
  assert.equal(write.ok, true, 'the settings route saves the policy')
  assert.equal(write.internalPolicy, 'trusted', 'the settings route echoes the saved policy')
  console.log('ok - the configuration route validates and saves the policy')
} finally {
  await strict?.close()
  await cross?.close()
  await trusted?.close()
  await rm(root, { recursive: true, force: true })
  await rm(outside, { recursive: true, force: true })
}

console.log('\ninternal policy checks passed')

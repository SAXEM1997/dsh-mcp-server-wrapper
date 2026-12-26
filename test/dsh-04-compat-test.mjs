#!/usr/bin/env node
/**
 * DSH 0.4 compatibility: the three places a workspace stopped being a directory.
 *
 * DSH 0.4 gave a Workspace an environment instead of a bare `path`, moved a
 * schedule's creating target from a directory to a `workspaceId`, and deprecated
 * `Session.snapshotEvents()`. Each check here pins the answer for the 0.4 shape
 * while the 0.3 shape keeps what it had; the 0.3 side of the schedule checks is
 * the regression guard for older Harnesses.
 *
 * Run: node test/dsh-04-compat-test.mjs
 */

import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

import { createPluginHarness } from './helpers/plugin-harness.mjs'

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

const RRULE = 'DTSTART;TZID=Asia/Shanghai:20261110T090000\nRRULE:FREQ=DAILY'

// 1. Removing a project reports its directory --------------------------------

const modern = await createPluginHarness({ label: 'dsh-04-remove', workspaceShape: '0.4' })
try {
  await mkdir(join(modern.dir, 'modern'), { recursive: true })
  await modern.workspaceRegistry.create(join(modern.dir, 'modern'))
  await check('a removed 0.4 workspace reports the directory its environment owns', async () => {
    const response = await (await fetch(modern.configUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ removeGroups: [join(modern.dir, 'modern')] }),
    })).json()
    assert.equal(response.ok, true)
    assert.equal(response.removal.removed.length, 1, 'the workspace was found by its directory')
    assert.equal(response.removal.removed[0].path, join(modern.dir, 'modern'), 'the report names the directory, not undefined')
    assert.deepEqual(response.removal.missing, [])
  })
} finally {
  await modern.close()
}

// 2. A schedule's creating target names the workspace on 0.4 ------------------

const scheduled = await createPluginHarness({ label: 'dsh-04-schedule', workspaceShape: '0.4' })
try {
  await mkdir(join(scheduled.dir, 'modern'), { recursive: true })
  await scheduled.workspaceRegistry.create(join(scheduled.dir, 'modern'))
  const createCalls = () => scheduled.scheduleCalls().filter((entry) => entry.op === 'create')

  await check('a 0.4 schedule started from a directory names the workspace that covers it', async () => {
    await scheduled.call('dsh_schedule_create', {
      title: 'Nightly review', prompt: 'Review the tree.', rrule: RRULE, target: 'new', cwd: join(scheduled.dir, 'modern'),
    })
    const create = createCalls().at(-1)
    assert.deepEqual(create.request.target, {
      kind: 'new',
      create: { workspaceId: 'ws-1' },
    }, 'a 0.4 creating target started from cwd belongs to no project, so the workspace is named instead')
  })

  await check('a directory no workspace covers stays a cwd', async () => {
    await scheduled.call('dsh_schedule_create', {
      title: 'Stray', prompt: 'Run here.', rrule: RRULE, target: 'new', cwd: '/tmp',
    })
    const create = createCalls().at(-1)
    assert.deepEqual(create.request.target, { kind: 'new', create: { cwd: '/tmp' } })
  })

  await check('an explicit workspaceId passes through on 0.4', async () => {
    await scheduled.call('dsh_schedule_create', {
      title: 'Explicit', prompt: 'Run there.', rrule: RRULE, target: 'new', workspaceId: 'ws-1',
    })
    const create = createCalls().at(-1)
    assert.deepEqual(create.request.target, { kind: 'new', create: { workspaceId: 'ws-1' } })
  })

  await check('workspaceId together with cwd is refused', async () => {
    const response = await scheduled.rpc({
      jsonrpc: '2.0', id: scheduled.nextId(), method: 'tools/call',
      params: { name: 'dsh_schedule_create', arguments: {
        title: 'Both', prompt: 'Run.', rrule: RRULE, target: 'new', workspaceId: 'ws-1', cwd: join(scheduled.dir, 'modern'),
      } },
    })
    assert.ok(response.result?.isError, 'the call must fail')
    assert.match(response.result.content[0].text, /workspaceId/)
  })

  await check('an unknown workspaceId is refused', async () => {
    const response = await scheduled.rpc({
      jsonrpc: '2.0', id: scheduled.nextId(), method: 'tools/call',
      params: { name: 'dsh_schedule_create', arguments: {
        title: 'Ghost', prompt: 'Run.', rrule: RRULE, target: 'new', workspaceId: 'ws-nope',
      } },
    })
    assert.ok(response.result?.isError, 'the call must fail')
    assert.match(response.result.content[0].text, /does not name a workspace/)
  })
} finally {
  await scheduled.close()
}

// 3. A 0.3 Harness keeps cwd and refuses the field it does not have ----------

const legacy = await createPluginHarness({ label: 'dsh-03-schedule', workspaceShape: '0.3' })
try {
  await mkdir(join(legacy.dir, 'legacy'), { recursive: true })
  await legacy.workspaceRegistry.create(join(legacy.dir, 'legacy'))
  const createCalls = () => legacy.scheduleCalls().filter((entry) => entry.op === 'create')

  await check('a 0.3 schedule started from a directory keeps cwd', async () => {
    await legacy.call('dsh_schedule_create', {
      title: 'Legacy', prompt: 'Review the tree.', rrule: RRULE, target: 'new', cwd: join(legacy.dir, 'legacy'),
    })
    const create = createCalls().at(-1)
    assert.deepEqual(create.request.target, { kind: 'new', create: { cwd: join(legacy.dir, 'legacy') } })
  })

  await check('workspaceId is refused on a 0.3 Harness', async () => {
    const response = await legacy.rpc({
      jsonrpc: '2.0', id: legacy.nextId(), method: 'tools/call',
      params: { name: 'dsh_schedule_create', arguments: {
        title: 'Too new', prompt: 'Run.', rrule: RRULE, target: 'new', workspaceId: 'ws-1',
      } },
    })
    assert.ok(response.result?.isError, 'the call must fail')
    assert.match(response.result.content[0].text, /workspaceId/)
  })
} finally {
  await legacy.close()
}

// 4. Grouping and the scope picker read the directory through the environment -

const picker = await createPluginHarness({ label: 'dsh-04-picker', workspaceShape: '0.4' })
try {
  const directory = join(picker.dir, 'ws')
  await mkdir(directory, { recursive: true })
  await picker.workspaceRegistry.create(directory)

  await check('the scope picker lists a 0.4 workspace with its directory', async () => {
    const document = await (await fetch(picker.scopeUrl)).json()
    const row = document.workspaces.find((entry) => entry.id === 'ws-1')
    assert.equal(row?.path, directory)
  })

  await check('a grouped 0.4 session reports the project directory', async () => {
    const response = await picker.call('dsh_run_prompt', { prompt: 'group me', cwd: directory })
    assert.equal(response.workspace?.id, 'ws-1')
    assert.equal(response.workspace?.path, directory)
  })
} finally {
  await picker.close()
}

console.log(`\n${passed} dsh 0.4 compatibility checks passed`)
if (failures.length) {
  console.log(`${failures.length} failed`)
  process.exitCode = 1
}

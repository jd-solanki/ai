import assert from 'node:assert/strict'
import { chmodSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, beforeEach, test, type TestContext } from 'node:test'
import { closeTab, startSession, watchChat } from '../src/core-loop.ts'
import { claudeArgs } from '../src/session.ts'

const launched = claudeArgs('pull_request', {
  action: 'labeled',
  label: { name: 'agent:review' },
  sender: { login: 'octocat' },
  repository: { name: 'app', full_name: 'acme/app' },
  pull_request: {
    number: 12,
    title: 'Kiosk pairing',
    html_url: 'https://github.com/acme/app/pull/12',
    labels: [],
  },
})
assert.ok('args' in launched)

// A stub on PATH: coreloop logs its arguments, one call per line, and answers from <area>-<action>.json after the milliseconds in <area>-<action>.delay, or fails with <area>-<action>.err.
const bin = realpathSync(mkdtempSync(join(tmpdir(), 'software-factory-core-loop-')))
after(() => rmSync(bin, { recursive: true }))
writeFileSync(
  join(bin, 'coreloop'),
  `#!${process.execPath}
const { appendFileSync, existsSync, readFileSync } = require('node:fs')
const args = process.argv.slice(2)
appendFileSync('${bin}/calls.log', JSON.stringify(args) + '\\n')
const answer = '${bin}/' + args[0] + '-' + args[1]
if (existsSync(answer + '.err')) {
  console.error(readFileSync(answer + '.err', 'utf8'))
  process.exit(1)
}
const delay = existsSync(answer + '.delay') ? Number(readFileSync(answer + '.delay', 'utf8')) : 0
setTimeout(() => console.log(readFileSync(answer + '.json', 'utf8')), delay)
`,
)
chmodSync(join(bin, 'coreloop'), 0o755)
process.env.PATH = `${bin}:${process.env.PATH}`

const answer = (call: string, json: unknown) => {
  rmSync(join(bin, `${call}.err`), { force: true })
  rmSync(join(bin, `${call}.delay`), { force: true })
  writeFileSync(join(bin, `${call}.json`), JSON.stringify(json))
}
const fail = (call: string, error: string) => writeFileSync(join(bin, `${call}.err`), error)
const calls = (): string[][] =>
  readFileSync(join(bin, 'calls.log'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
const chatIs = (status: string, text = '') =>
  answer('chats-wait', [{ id: 'c1', title: '', status, text }])
// A busy chat's `chats wait` blocks until the turn ends.
const chatEndsAfter = (ms: number) => {
  chatIs('completed')
  writeFileSync(join(bin, 'chats-wait.delay'), String(ms))
}

beforeEach(() => {
  writeFileSync(join(bin, 'calls.log'), '')
  answer('projects-add', { before: null, after: { id: 'p1', path: bin } })
  answer('models-list', {
    models: [
      { source: 'openrouter', id: 'claude-opus-9' },
      { source: 'claude-code:a', id: 'claude-sonnet-5-5' },
      { source: 'claude-code:a', id: 'claude-opus-5-5' },
      { source: 'claude-code:a', id: 'claude-opus-5' },
    ],
  })
  answer('chats-start', { groupId: null, started: [{ id: 'c1' }] })
  answer('chats-stop', { stopped: true })
  chatIs('running')
})

test("startSession starts a chat in the clone's project, in its own worktree", async () => {
  assert.deepEqual(await startSession(launched, bin), { ok: true, output: '', tab: 'c1' })
  const [added, , started] = calls()
  assert.deepEqual(added?.slice(0, 3), ['projects', 'add', bin])
  assert.deepEqual(started?.slice(0, 3), ['chats', 'start', '--json'])
  const [{ prompt, ...chat }] = JSON.parse(started?.[3] ?? '').chats
  assert.deepEqual(chat, {
    title: '🔍 #12 Kiosk pairing',
    folderId: 'p1',
    worktree: true,
    model: { source: 'claude-code:a', id: 'claude-opus-5-5' },
    reasoning: 'high',
  })
  assert.ok(prompt.startsWith(`/review-pr ${launched.brief}\n`))
})

test('startSession fails the launch, and throws nothing, when Core Loop refuses a call', async () => {
  fail('projects-add', 'fetch failed')
  assert.deepEqual(await startSession(launched, bin), {
    ok: false,
    output: 'Error: coreloop projects add: fetch failed',
  })
  answer('projects-add', { after: { id: 'p1' } })
  answer('models-list', { models: [{ source: 'openrouter', id: 'claude-opus-9' }] })
  const noModel = await startSession(launched, bin)
  assert.equal(noModel.ok, false)
  assert.match(noModel.output, /no Claude Code account with an Opus model/)
  answer('models-list', {
    models: [],
    errors: [{ source: 'claude-code:a', error: 'token expired' }],
  })
  const providerFailed = await startSession(launched, bin)
  assert.equal(providerFailed.ok, false)
  assert.match(providerFailed.output, /token expired/)
  assert.ok(!calls().some(([area]) => area === 'chats'))
})

// Watches a chat whose state `states` sets before each check, against a server that ends the run on its first report. Returns the reports.
async function watch(t: TestContext, states: (() => void)[]) {
  const reports: { path: string; body: string }[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, { body }: { body: string }) => {
    reports.push({ path: new URL(url).pathname, body })
    return new Response(null, { status: reports.length > 1 ? 404 : 200 })
  })
  const next = states.values()
  await watchChat('c1', 'token', async () => next.next().value?.())
  // The last report found no run, which ended the watch.
  return reports.slice(0, -1)
}

test('watchChat reports a chat that completed as a clean stop', async (t) => {
  assert.deepEqual(await watch(t, [() => chatIs('completed')]), [
    { path: '/runs/token/Stop', body: '{"background_tasks":[]}' },
  ])
})

test('watchChat reports no end while the chat works or waits on its owner', async (t) => {
  const failed = () => chatIs('failed', 'API error')
  const reports = await watch(t, [
    () => chatIs('needs-you'),
    () => chatIs('needs-you'),
    // A chat between a subagent's end and the turn its result starts looks completed once.
    () => chatIs('completed'),
    () => chatEndsAfter(2500),
    () => fail('chats-wait', 'fetch failed'),
    () => fail('chats-wait', 'fetch failed'),
    failed,
  ])
  assert.deepEqual(reports, [{ path: '/runs/token/StopFailure', body: 'API error' }])
})

test('watchChat counts an end only when the second check finds the chat already ended', async (t) => {
  let checks = 0
  const reportedAt: number[] = []
  t.mock.method(globalThis, 'fetch', async () => {
    reportedAt.push(checks)
    return new Response(null, { status: 404 })
  })
  const states = [
    () => chatIs('completed'),
    // The next turn ran, and its end is new.
    () => chatEndsAfter(2500),
    () => chatIs('completed'),
  ].values()
  await watchChat('c1', 'token', async () => {
    checks++
    states.next().value?.()
  })
  assert.deepEqual(reportedAt, [3])
})

test('watchChat leaves two checks between reports, so a second Stop cannot cancel the first', async (t) => {
  let checks = 0
  const reportedAt: number[] = []
  t.mock.method(globalThis, 'fetch', async () => {
    reportedAt.push(checks)
    return new Response(null, { status: reportedAt.length > 1 ? 404 : 202 })
  })
  chatIs('completed')
  await watchChat('c1', 'token', async () => checks++)
  assert.deepEqual(reportedAt, [2, 4])
})

for (const status of ['cancelled', 'interrupted', 'deleted'])
  test(`watchChat reports a ${status} chat as a crash`, async (t) => {
    assert.deepEqual(await watch(t, [() => chatIs(status)]), [
      { path: '/runs/token/SessionEnd', body: '' },
    ])
  })

test('watchChat reports a chat Core Loop no longer has as a crash', async (t) => {
  const reports = await watch(t, [() => fail('chats-wait', 'No chat with id "c1"')])
  assert.deepEqual(reports, [{ path: '/runs/token/SessionEnd', body: '' }])
})

test('closeTab stops the chat, and counts a deleted one as closed', async () => {
  assert.equal((await closeTab('c1')).ok, true)
  // The watch startSession's test left running may check its chat meanwhile.
  assert.deepEqual(
    calls().filter(([, action]) => action !== 'wait'),
    [['chats', 'stop', 'c1']],
  )
  fail('chats-stop', 'No chat with id "c1"')
  assert.equal((await closeTab('c1')).ok, true)
  fail('chats-stop', 'fetch failed')
  assert.equal((await closeTab('c1')).ok, false)
})

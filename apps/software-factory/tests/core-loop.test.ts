import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, beforeEach, test } from 'node:test'
import {
  closeTab,
  isStarting,
  readChatEnd,
  removeWorktrees,
  startSession,
} from '../src/core-loop.ts'
import { launchFor } from '../src/session.ts'

const launched = launchFor('pull_request', {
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
assert.ok('token' in launched)

// A stub on PATH: coreloop logs its arguments, one call per line, and answers from <area>-<action>.json, or fails with <area>-<action>.err.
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
console.log(readFileSync(answer + '.json', 'utf8'))
`,
)
chmodSync(join(bin, 'coreloop'), 0o755)
process.env.PATH = `${bin}:${process.env.PATH}`
// The account `claude-use` picked is read from the home dir.
process.env.HOME = bin
mkdirSync(join(bin, '.local/state'), { recursive: true })
const claudeUse = (account: string) =>
  writeFileSync(join(bin, '.local/state/claude-account'), account)

const answer = (call: string, json: unknown) => {
  rmSync(join(bin, `${call}.err`), { force: true })
  writeFileSync(join(bin, `${call}.json`), JSON.stringify(json))
}
const fail = (call: string, error: string) => writeFileSync(join(bin, `${call}.err`), error)
const calls = (): string[][] =>
  readFileSync(join(bin, 'calls.log'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
beforeEach(() => {
  writeFileSync(join(bin, 'calls.log'), '')
  answer('projects-add', { before: null, after: { id: 'p1', path: bin } })
  claudeUse('work\n')
  answer('claudeCode-status', {
    accounts: [
      { kind: 'separate', source: 'claude-code:s' },
      { kind: 'current', source: 'claude-code:a' },
      { kind: 'current', source: 'claude-code:b', folder: join(bin, '.claude-work') },
    ],
  })
  const opus = (source: string, id: string, releaseDate: string) => ({
    source,
    id,
    family: 'claude-opus',
    releaseDate,
  })
  answer('models-list', {
    models: [
      opus('openrouter', 'claude-opus-9', '2027-01-01'),
      opus('claude-code:a', 'claude-opus-5-5', '2026-09-22'),
      { ...opus('claude-code:b', 'claude-fable-6', '2026-12-01'), family: 'claude-fable' },
      opus('claude-code:b', 'claude-opus-5', '2026-07-24'),
      opus('claude-code:b', 'opus-next', '2026-11-01'),
    ],
  })
  answer('chats-start', { groupId: null, started: [{ id: 'c1' }] })
  answer('chats-stop', { stopped: true })
  answer('chats-settle', {})
})

const startedChat = () =>
  JSON.parse(calls().find(([area, action]) => area === 'chats' && action === 'start')?.[3] ?? '')
    .chats[0]

test("startSession starts a chat in the clone's project, in the launch's worktree, on claude-use's account", async () => {
  const starting = startSession(launched, bin)
  assert.equal(isStarting(launched.token), true)
  assert.deepEqual(await starting, { ok: true, output: '', tab: 'c1' })
  assert.equal(isStarting(launched.token), false)
  assert.deepEqual(calls()[0]?.slice(0, 3), ['projects', 'add', bin])
  const { prompt, ...chat } = startedChat()
  assert.deepEqual(chat, {
    title: '🔍 #12 Kiosk pairing',
    folderId: 'p1',
    worktreeName: 'factory.review-pr-12',
    accessMode: 'auto',
    model: { source: 'claude-code:b', id: 'opus-next' },
    reasoning: 'high',
    notifyUrl: `http://localhost:3456/runs/${launched.token}/ChatEnd`,
  })
  assert.ok(prompt.startsWith(`/review-pr ${launched.brief}\n`))
})

test("startSession names the launch's allowed commands in the prompt, without Claude Code's pattern form", async () => {
  const deletes = 'Bash(gh api -X DELETE repos/*/issues/comments/*)'
  await startSession({ ...launched, allow: ['Bash(gh pr edit:*)', deletes] }, bin)
  assert.ok(
    startedChat().prompt.endsWith('- gh pr edit *\n- gh api -X DELETE repos/*/issues/comments/*'),
  )
  writeFileSync(join(bin, 'calls.log'), '')
  await startSession({ ...launched, allow: [] }, bin)
  assert.ok(startedChat().prompt.endsWith('call load-skill.'))
})

test("startSession runs on the default account when claude-use picked none, and never on another's", async () => {
  claudeUse('')
  assert.equal((await startSession(launched, bin)).ok, true)
  assert.equal(startedChat().model.source, 'claude-code:a')
  claudeUse('gone')
  assert.deepEqual(await startSession(launched, bin), {
    ok: false,
    output: `Error: coreloop claudeCode status: no account on ${join(bin, '.claude-gone')}`,
  })
})

test('startSession fails the launch, and throws nothing, when Core Loop refuses a call', async () => {
  fail('projects-add', 'fetch failed')
  assert.deepEqual(await startSession(launched, bin), {
    ok: false,
    output: 'Error: coreloop projects add: fetch failed',
  })
  assert.equal(isStarting(launched.token), false)
  answer('projects-add', { after: { id: 'p1' } })
  answer('models-list', {
    models: [],
    errors: [{ source: 'claude-code:b', error: 'token expired' }],
  })
  const providerFailed = await startSession(launched, bin)
  assert.equal(providerFailed.ok, false)
  assert.match(providerFailed.output, /no Opus model on .*token expired/)
  assert.ok(!calls().some(([area]) => area === 'chats'))
})

test('readChatEnd reads an end as the hook it stands for, and none while the chat needs its owner', () => {
  const end = (status: string) => {
    const read = readChatEnd(
      Buffer.from(JSON.stringify({ id: 'c1', title: '', status, text: 'API error' })),
    )
    return read && [read.hook, read.hook === 'StopFailure' ? read.body.toString() : undefined]
  }
  assert.deepEqual(end('completed'), ['Stop', undefined])
  assert.deepEqual(end('failed'), ['StopFailure', 'API error'])
  for (const status of ['cancelled', 'interrupted', 'deleted'])
    assert.deepEqual(end(status), ['SessionEnd', undefined])
  for (const status of ['needs-you', 'running']) assert.equal(end(status), undefined)
})

test('closeTab stops and settles the chat, and counts a deleted one as closed', async () => {
  assert.equal((await closeTab('c1')).ok, true)
  assert.deepEqual(calls(), [
    ['chats', 'stop', 'c1'],
    ['chats', 'settle', 'c1'],
  ])
  fail('chats-settle', 'fetch failed')
  assert.equal((await closeTab('c1')).ok, true)
  fail('chats-stop', 'No chat with id "c1"')
  assert.equal((await closeTab('c1')).ok, true)
  fail('chats-stop', 'fetch failed')
  assert.equal((await closeTab('c1')).ok, false)
})

test("removeWorktrees removes the named worktrees and leaves the owner's", async () => {
  const worktree = (id: string, branch: string | null, path = bin) => ({ id, branch, path })
  const repo = join(bin, 'repo')
  mkdirSync(join(repo, 'node_modules'), { recursive: true })
  writeFileSync(join(repo, '.gitignore'), 'node_modules\n')
  writeFileSync(join(repo, 'node_modules/x'), '')
  execFileSync('git', ['init', '-q', repo])
  answer('worktrees-list', [
    worktree('spare', null),
    // What Core Loop names the worktree of a chat the owner titled "/review-pr 12".
    worktree('owners', 'coreloop/review-pr-12'),
    worktree('other', 'coreloop/factory.review-pr-112'),
    worktree('run', 'coreloop/factory.review-pr-12', repo),
    worktree('fix', 'coreloop/factory.implement-12'),
  ])
  answer('worktrees-finish', { state: 'archived' })
  answer('worktrees-delete', { deleted: true })
  const names = ['review-pr-12', 'implement-12']
  assert.deepEqual(await removeWorktrees(bin, names), { ok: true, output: '' })
  const removed = (action: string) =>
    calls().flatMap((call) => (call[1] === action ? [JSON.parse(call[3] ?? '').id] : []))
  assert.deepEqual(removed('finish'), ['run', 'fix'])
  assert.deepEqual(removed('delete'), ['run', 'fix'])
  const finishOf = (id: string) =>
    calls()
      .filter((call) => call[1] === 'finish')
      .map((call) => JSON.parse(call[3] ?? ''))
      .find((finish) => finish.id === id)
  assert.deepEqual(finishOf('run').discardIgnoredPaths, ['node_modules/'])

  writeFileSync(join(bin, 'calls.log'), '')
  answer('worktrees-finish', { state: 'removed' })
  assert.deepEqual(await removeWorktrees(bin, names), { ok: true, output: '' })
  assert.deepEqual(removed('finish'), ['run', 'fix'])
  assert.deepEqual(removed('delete'), [])

  writeFileSync(join(bin, 'calls.log'), '')
  fail('worktrees-finish', "Wait for the chat's turn to finish first.")
  const busy = await removeWorktrees(bin, names)
  assert.equal(busy.ok, false)
  assert.match(busy.output, /factory\.review-pr-12: .*Wait for the chat/)
  assert.deepEqual(removed('delete'), [])
})

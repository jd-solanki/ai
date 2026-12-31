// /implement-spec's run, gate and break scripts, tested here because a skill folder ships whole to every install.
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const script = (name) =>
  join(import.meta.dirname, '../skills/engineering/implement-spec/scripts', name)
const BRIEF = [
  'What to build',
  'Shape for this step',
  'Not in this step',
  'Unhappy paths',
  'Acceptance criteria',
]
const issue = (number, label, blockedBy, body) => ({
  number,
  title: `feat: ${number}`,
  body,
  labels: [{ name: label }],
  blockedBy: { nodes: blockedBy.map((n) => ({ number: n })) },
})

function setup(t, issues) {
  const root = mkdtempSync(join(tmpdir(), 'run-test-'))
  t.after(() => rmSync(root, { recursive: true }))
  const [repo, bin, cache] = ['repo', 'bin', 'cache'].map((name) => join(root, name))
  for (const dir of [repo, bin, cache]) mkdirSync(dir)
  const git = (...args) =>
    execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: 'pipe' }).trim()
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 't')
  git('config', 'user.email', 't@example.com')
  git('commit', '-q', '--allow-empty', '-m', 'chore: first')
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  git('switch', '-q', '-c', 'spec/7')
  if (issues) {
    writeFileSync(join(bin, 'issues.json'), JSON.stringify(issues))
    writeFileSync(
      join(bin, 'gh'),
      `#!/usr/bin/env node
const issues = require('./issues.json')
const [what, path, number] = process.argv.slice(2)
const out = path === 'graphql' ? { data: { repository: { issue: issues[0] } } }
  : what === 'repo' ? { nameWithOwner: 'acme/app', defaultBranchRef: { name: 'main' } }
  : what === 'api' ? [issues.slice(1).map(({ number }) => ({ number }))]
  : issues.find((i) => String(i.number) === number)
console.log(JSON.stringify(out))
`,
    )
    chmodSync(join(bin, 'gh'), 0o755)
  }
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, XDG_CACHE_HOME: cache }
  return {
    git,
    repo,
    env,
    folder: join(cache, 'implement-spec/acme-app/spec-7'),
    node: (name, ...args) =>
      spawnSync('node', [script(name), ...args], { cwd: repo, encoding: 'utf8', env }),
  }
}

const full = BRIEF.map((h) => `## ${h}\n\nx`).join('\n\n')
const SPEC = [
  issue(7, 'issue:spec', [], 'the spec'),
  issue(10, 'issue:AFK', [], full),
  issue(11, 'issue:AFK', [10], full.replace('## Unhappy paths', '## Other')),
  issue(12, 'issue:HITL', [], 'a human'),
  issue(13, 'issue:AFK', [12, 99], full),
]

test('run opens a spec, and moves the frontier with the commits and the labels', (t) => {
  const { node, git, folder } = setup(t, SPEC)
  const opened = node('run.mjs', '7', 'open')
  assert.equal(opened.status, 0, opened.stderr)
  assert.match(opened.stdout, new RegExp(`run folder: ${folder}`))
  assert.match(
    opened.stdout,
    /#11 \| AFK \| waiting \| try 1 \| waits on #10 \| brief lacks: Unhappy paths/,
  )
  assert.match(opened.stdout, /#13 \| AFK \| waiting \| try 1 \| waits on #12 \| feat: 13/)
  assert.match(opened.stdout, /done: 0 of 4\nfrontier: #10 AFK, #12 HITL\n$/)
  assert.equal(readFileSync(join(folder, 'issues/12.md'), 'utf8'), 'a human\n')

  git(
    'commit',
    '-q',
    '--allow-empty',
    '-m',
    'feat: 10\n\nmentions Closes acme/app#11 here\n\nCloses acme/app#10',
  )
  assert.match(node('run.mjs', '7', 'status').stdout, /frontier: #11 AFK, #12 HITL/)
})

test('run counts a HITL issue as done by its label, and a spec without AFK sub-issues as its own', (t) => {
  const done = issue(12, 'issue:HITL', [], 'a human')
  done.labels.push({ name: 'issue:HITL-done' })
  const { node } = setup(t, [SPEC[0], done])
  assert.match(node('run.mjs', '7', 'open').stdout, /#12 \| HITL \| done[^]*frontier: #7 AFK/)
})

test('run refuses a spec until each blocker is closed, and each blocking spec is merged', (t) => {
  const blocker = (number, state, label, ...merged) => ({
    number,
    state,
    labels: { nodes: [{ name: label }] },
    closedByPullRequestsReferences: { nodes: merged.map((m) => ({ merged: m })) },
  })
  const open = (...nodes) => {
    const { node, folder } = setup(t, [{ ...SPEC[0], blockedBy: { nodes } }, ...SPEC.slice(1)])
    return { ...node('run.mjs', '7', 'open'), opened: existsSync(join(folder, 'graph.json')) }
  }
  const refused = open(
    blocker(3, 'CLOSED', 'issue:spec', true),
    blocker(4, 'CLOSED', 'issue:spec'),
    blocker(5, 'CLOSED', 'issue:spec', false),
    blocker(6, 'OPEN', 'issue:spec'),
    blocker(8, 'OPEN', 'bug'),
  )
  assert.equal(refused.status, 1)
  assert.equal(refused.opened, false)
  assert.match(refused.stderr, /#4 is closed with no merged pull request/)
  assert.match(refused.stderr, /#5 is closed with no merged pull request/)
  assert.match(refused.stderr, /#6 is still open/)
  assert.match(refused.stderr, /#8 is still open/)
  assert.doesNotMatch(refused.stderr, /#3/)

  const free = open(
    blocker(3, 'CLOSED', 'issue:spec', false, true),
    // Work a person did by hand has no pull request.
    blocker(5, 'CLOSED', 'bug'),
    // Its own HITL sub-issue holds back what it blocks, not the whole run.
    blocker(12, 'OPEN', 'issue:HITL'),
  )
  assert.equal(free.status, 0, free.stderr)
})

test('run keeps states, times and notes, and opening again loses none of them', (t) => {
  const { node, folder } = setup(t, SPEC)
  node('run.mjs', '7', 'open')
  assert.equal(node('run.mjs', '7', 'set', '10', 'building').status, 0)
  assert.equal(
    node('run.mjs', '7', 'set', '10', 'verifying', '--try', '2', '--note', 'again').status,
    0,
  )
  node('run.mjs', '7', 'note', 'Carry-over', 'for #13: use the', 'list')
  node('run.mjs', '7', 'note', 'Carry-over', 'for #130: another')
  node('run.mjs', '7', 'note', 'For the pull request', 'a limit')
  assert.match(
    node('run.mjs', '7', 'open').stdout,
    /#10 \| AFK \| verifying \| try 2 \| feat: 10 \| again/,
  )
  assert.equal(node('run.mjs', '7', 'notes', '13').stdout, '- for #13: use the list\n')
  assert.match(
    readFileSync(join(folder, 'ledger.md'), 'utf8'),
    /## Carry-over\n\n- for #13: use the list\n- for #130: another\n\n## Collisions\n[^]*## For the pull request\n\n- a limit\n$/,
  )
  assert.match(node('run.mjs', '7', 'times').stdout, /#10 \| building 0m \| verifying 0m/)
  assert.equal(node('run.mjs', '7', 'set', '10', 'asleep').status, 2)
})

test('gate runs once for a tree, keeps a red result apart from a green one, and names an unsteady tree', (t) => {
  const { node, git, repo, folder } = setup(t)
  mkdirSync(folder, { recursive: true })
  const count = join(folder, 'count')
  const passes = ['--', 'sh', '-c', `echo x >> ${count}; test -e ${folder}/green`]
  const runs = () => readFileSync(count, 'utf8').trim().split('\n').length
  assert.equal(node('gate.mjs', folder, ...passes).status, 1)
  writeFileSync(join(folder, 'green'), '')
  const second = node('gate.mjs', folder, ...passes)
  assert.equal(second.status, 0)
  assert.match(second.stdout, /UNSTEADY: the same tree gave exits 1, 0/)
  assert.match(node('gate.mjs', folder, ...passes).stdout, /^kept: exit 0/)
  assert.equal(runs(), 2)
  node('gate.mjs', folder, '--again', ...passes)
  assert.equal(runs(), 3)

  writeFileSync(join(repo, 'a.txt'), 'a')
  assert.match(node('gate.mjs', folder, ...passes).stderr, /commit first/)
  git('add', '-A')
  git('commit', '-q', '-m', 'feat: a')
  assert.match(node('gate.mjs', folder, ...passes).stdout, /^ran: exit 0/)
  assert.equal(runs(), 4)
})

test('gate runs one at a time, and passes by the lock of a run that died', async (t) => {
  const { git, repo, env, folder, node } = setup(t)
  mkdirSync(folder, { recursive: true })
  const lock = join(folder, '../gate.lock')
  writeFileSync(lock, '999999999')
  assert.equal(node('gate.mjs', folder, '--', 'true').status, 0)
  assert.equal(existsSync(lock), false)

  const busy = join(folder, 'busy')
  const alone = ['sh', '-c', `mkdir ${busy} && sleep 1 && rmdir ${busy}`]
  const start = (cwd) =>
    new Promise((resolve) =>
      spawn('node', [script('gate.mjs'), folder, '--', ...alone], { cwd, env }).on('exit', resolve),
    )
  git('worktree', 'add', '-q', '--detach', join(repo, '../other'))
  execFileSync('git', ['commit', '-q', '--allow-empty', '-m', 'x'], { cwd: join(repo, '../other') })
  writeFileSync(join(repo, '../other/b.txt'), 'b')
  execFileSync('sh', ['-c', 'git add -A && git commit -q -m b'], { cwd: join(repo, '../other') })
  assert.deepEqual(await Promise.all([start(repo), start(join(repo, '../other'))]), [0, 0])
})

test('break tells a caught fault from a missed one, and leaves the code as it was', (t) => {
  const { node, git, repo, folder } = setup(t)
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(repo, 'code.txt'), 'one $& two\n')
  git('add', '-A')
  git('commit', '-q', '-m', 'feat: code')
  const list = join(folder, 'faults.json')
  const save = (faults) => writeFileSync(list, JSON.stringify(faults))
  const check = () => node('break.mjs', list, '--', 'grep', '-q', 'one', 'code.txt')
  save([
    { name: 'no one', file: 'code.txt', find: 'one', replace: 'none'.slice(0, 2) },
    { name: 'no two', file: 'code.txt', find: 'two', replace: '$&' },
  ])
  const { status, stdout } = check()
  assert.equal(status, 1)
  assert.match(stdout, /caught no one\nMISSED no two\n1 of 2 caught/)
  assert.equal(git('status', '--porcelain'), '')
  assert.ok(readdirSync(folder).includes('faults.json.log'))

  save([{ name: 'gone', file: 'code.txt', find: 'three', replace: 'x' }])
  assert.match(check().stderr, /gone: "find" stands 0 times/)
  save([{ name: 'a', file: 'code.txt', find: 'one', replace: 'x' }])
  assert.match(node('break.mjs', list, '--', 'false').stderr, /red before any fault/)
})

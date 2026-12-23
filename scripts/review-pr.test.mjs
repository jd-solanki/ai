// /review-pr's scripts, tested here because a skill folder ships whole to every install.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { test } from 'node:test'

const SKILL = join(import.meta.dirname, '../skills/engineering/review-pr')
const candidate = (title, severity = 'minor') => ({
  title,
  severity,
  file: 'a.ts',
  line: 1,
  anchor: 'x',
  problem: 'p',
  failure: 'f',
})
const raised = (candidates, over = {}) => ({
  verdict: 'v',
  candidates,
  covered: ['a.ts'],
  not_exercised: [],
  ...over,
})

function round(args = {}) {
  const scratch = mkdtempSync(join(tmpdir(), 'review-pr-test-'))
  const argsFile = join(scratch, 'args.json')
  const dimension = (key) => ({ key, name: `${key} name`, covers: 'c', kind: 'lens' })
  writeFileSync(
    argsFile,
    JSON.stringify({
      repo: '/repo',
      scratch,
      spec: 'spec.md',
      files: ['a.ts', 'b.ts'],
      dimensions: [dimension('logic'), dimension('docs')],
      ...args,
    }),
  )
  const node = (...call) =>
    spawnSync('node', [join(SKILL, 'review.mjs'), call[0], argsFile, ...call.slice(1)], {
      encoding: 'utf8',
    })
  return {
    node,
    labels: (...call) =>
      node(...call)
        .stdout.trim()
        .split('\n')
        .map((line) => basename(line, '.md')),
    save: (label, value) =>
      writeFileSync(join(scratch, 'results', `${label}.json`), JSON.stringify(value)),
    result: () => JSON.parse(readFileSync(join(scratch, 'result.json'), 'utf8')),
    has: (file) => existsSync(join(scratch, file)),
  }
}

test('a first round joins every answer, and asks for a judge only when two findings stand', () => {
  const r = round()
  assert.deepEqual(r.labels('start'), ['raise-logic', 'raise-docs'])
  r.save(
    'raise-logic',
    raised([candidate('one', 'major'), candidate('polish', 'nitpick'), candidate('three')], {
      not_exercised: [{ surface: 's', why: 'w', serious: true }],
    }),
  )
  r.save('raise-docs', raised([candidate('wrong')]))
  assert.deepEqual(r.labels('prove', 'raise-logic'), ['prove-logic1', 'prove-logic3'])
  assert.deepEqual(r.labels('prove', 'raise-docs'), ['prove-docs1'])
  r.save('prove-logic1', { verdict: 'confirmed', why: 'shown', severity: 'blocker' })
  r.save('prove-logic3', { verdict: 'confirmed', why: 'shown' })
  r.save('prove-docs1', { verdict: 'killed', why: 'refuted' })

  assert.match(r.node('assemble').stdout, /start the judge.*briefs\/judge\.md/)
  r.save('judge', { scores: [{ id: 'logic1', score: 9, why: 'w' }] })
  assert.doesNotMatch(r.node('assemble').stdout, /start the judge/)

  const result = r.result()
  assert.deepEqual(
    result.confirmed.map((f) => [f.id, f.severity, f.raised_by]),
    [
      ['logic1', 'blocker', 'logic name'],
      ['logic3', 'minor', 'logic name'],
    ],
  )
  assert.deepEqual(result.killed, [
    { id: 'docs1', title: 'wrong', file: 'a.ts', line: 1, why: 'refuted' },
  ])
  assert.deepEqual(
    result.deferred.map((f) => f.id),
    ['logic2'],
  )
  assert.equal(result.accepted_risk[0].from, 'logic name')
  assert.deepEqual(result.uncovered_files, ['b.ts'])
  assert.equal(result.judged[0].score, 9)
  assert.deepEqual(result.not_reviewed, [])
})

test('a subagent that died is named, and its candidate stays uncertain', () => {
  const r = round()
  r.node('start')
  r.save('raise-logic', raised([candidate('one')]))
  r.node('prove', 'raise-logic')
  assert.match(r.node('prove', 'raise-docs').stdout, /raise-docs has no valid answer/)
  assert.match(r.node('assemble').stdout, /no valid answer from: raise-docs, prove-logic1/)
  const result = r.result()
  assert.deepEqual(result.not_reviewed, ['raise-docs', 'prove-logic1'])
  assert.match(result.uncertain[0].why, /died/)
})

test('check names what an answer lacks', () => {
  const r = round()
  r.node('start')
  r.save('raise-logic', raised([{ ...candidate('one'), severity: 'huge', anchor: undefined }]))
  const bad = r.node('check', 'raise-logic')
  assert.equal(bad.status, 1)
  assert.match(bad.stdout, /candidates\[0\]\.anchor is missing/)
  assert.match(bad.stdout, /severity is not one of/)
  r.save('raise-logic', raised([]))
  const good = r.node('check', 'raise-logic')
  assert.deepEqual([good.status, good.stdout], [0, 'saved\n'])
})

test('a later round verifies the fixes, and a nitpick a human raised becomes a finding', () => {
  const r = round({
    tasks: 'tasks.md',
    fixRange: 'range',
    raised: [{ ...candidate('polish', 'nitpick'), id: 'logic2' }],
  })
  assert.deepEqual(r.labels('start'), ['fix-verify', 'prove-logic2'])
  r.save('fix-verify', {
    tasks: [{ id: 'logic1', status: 'correct', why: 'w' }],
    candidates: [candidate('new')],
  })
  r.save('prove-logic2', { verdict: 'confirmed', why: 'shown' })
  assert.deepEqual(r.labels('prove', 'fix-verify'), ['prove-fv1'])
  r.save('prove-fv1', { verdict: 'confirmed', why: 'shown', severity: 'nitpick' })
  r.node('assemble')
  const result = r.result()
  assert.equal(result.tasks[0].status, 'correct')
  assert.deepEqual(
    result.confirmed.map((f) => f.id),
    ['logic2'],
  )
  assert.deepEqual(
    result.deferred.map((f) => [f.id, f.verified]),
    [['fv1', true]],
  )
  assert.equal(result.uncovered_files, undefined)
})

test("start clears an earlier round's answers", () => {
  const r = round()
  r.node('start')
  r.save('raise-logic', raised([]))
  r.node('start')
  assert.equal(r.has('results/raise-logic.json'), false)
})

test('the probe runs from an installed skill, whose folder is a symlink', () => {
  const link = join(mkdtempSync(join(tmpdir(), 'review-pr-link-')), 'review-pr')
  symlinkSync(SKILL, link)
  const run = (...args) =>
    execFileSync('node', [join(link, 'probe.mjs'), ...args], { encoding: 'utf8' })
  assert.match(run('--help'), /^Usage/)
  assert.match(run('--self-test'), /self-test passed/)
})

// A GitHub that is one JSON file, and a `gh` that reads and writes it.
const GH = `#!/usr/bin/env node
const { readFileSync, writeFileSync } = require('node:fs')
const file = process.env.FAKE_GITHUB
const db = JSON.parse(readFileSync(file, 'utf8'))
const args = process.argv.slice(2)
const method = args.includes('-X') ? args[args.indexOf('-X') + 1] : 'GET'
const sent = args.includes('--input') ? JSON.parse(readFileSync(0, 'utf8')) : null
const thread = (c, i) => ({ id: 'T' + c.databaseId, isResolved: false, path: c.path, line: c.line, originalLine: c.line, comments: { nodes: [c] } })
const answer = () => {
  if (args[0] === 'repo') return { nameWithOwner: 'o/r' }
  const path = args[1]
  if (path === 'graphql') {
    const id = args.find(a => a.startsWith('id='))
    if (id) { db.threads.find(t => t.id === id.slice(3)).isResolved = false; return {} }
    return [{ data: { viewer: { login: 'me' }, repository: { pullRequest: { ...db.pull, reviewThreads: { nodes: db.threads } } } } }]
  }
  if (method !== 'GET') db.writes.push(method + ' ' + path)
  if (path.endsWith('/reviews')) {
    db.review = sent.comments.map((c, i) => ({ databaseId: 100 + db.threads.length + i, url: 'https://x/pull/7#discussion_r' + (100 + db.threads.length + i), body: c.body, author: { login: 'me' }, path: c.path, line: c.line }))
    db.threads.push(...db.review.map(thread))
    return { id: 1 }
  }
  if (path.includes('/reviews/1/comments')) return [db.review.map(c => ({ body: c.body, html_url: c.url }))]
  const reply = /comments\\/(\\d+)\\/replies$/.exec(path)
  if (reply) { db.threads.find(t => t.comments.nodes[0].databaseId === +reply[1]).comments.nodes.push({ body: sent.body, author: { login: 'me' } }); return {} }
  if (path.includes('/issues/7/comments') && method === 'GET') return [db.comments]
  if (path.endsWith('/issues/7/comments')) { db.comments.push({ id: 5, user: { login: 'me' }, updated_at: '2026-01-01T00:00:00Z', html_url: 'https://x/5', body: sent.body }); return db.comments.at(-1) }
  if (path.endsWith('/issues/comments/5')) { Object.assign(db.comments.find(c => c.id === 5), sent); return db.comments.find(c => c.id === 5) }
  if (path === 'repos/o/r/pulls/7') return { head: { sha: db.pull.headRefOid } }
  throw new Error('no such call: ' + args.join(' '))
}
const out = answer()
writeFileSync(file, JSON.stringify(db))
console.log(JSON.stringify(out))
`

function pullRequest() {
  const dir = mkdtempSync(join(tmpdir(), 'review-pr-round-'))
  const repo = join(dir, 'repo')
  const github = join(dir, 'github.json')
  mkdirSync(join(dir, 'bin'))
  writeFileSync(join(dir, 'bin/gh'), GH, { mode: 0o755 })
  const env = {
    ...process.env,
    PATH: `${join(dir, 'bin')}:${process.env.PATH}`,
    FAKE_GITHUB: github,
    XDG_CACHE_HOME: join(dir, 'cache'),
    XDG_DATA_HOME: join(dir, 'data'),
  }
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
      cwd: repo,
      encoding: 'utf8',
    }).trim()
  const lines = (...changed) =>
    Array.from({ length: 40 }, (_, i) => (changed.includes(i + 1) ? 'changed' : `line ${i + 1}`))
  execFileSync('git', ['init', '-q', '-b', 'main', repo])
  writeFileSync(join(repo, 'a.js'), lines().join('\n'))
  git('add', '-A')
  git('commit', '-qm', 'base')
  git('remote', 'add', 'origin', repo)
  const db = () => JSON.parse(readFileSync(github, 'utf8'))
  const change = (edit) => {
    const now = db()
    edit(now)
    writeFileSync(github, JSON.stringify(now))
  }
  writeFileSync(
    github,
    JSON.stringify({
      writes: [],
      comments: [],
      threads: [],
      pull: {
        title: 'Add it',
        body: 'Closes #1',
        baseRefName: 'main',
        closingIssuesReferences: {
          nodes: [
            {
              number: 1,
              title: 'Spec',
              body: 'the spec',
              subIssues: { nodes: [{ number: 2, title: 'Part', body: 'the part' }] },
            },
          ],
        },
      },
    }),
  )
  const push = (...changed) => {
    writeFileSync(join(repo, 'a.js'), lines(...changed).join('\n'))
    git('commit', '-qam', 'change')
    change((d) => (d.pull.headRefOid = git('rev-parse', 'HEAD')))
  }
  git('checkout', '-q', '--detach')
  push(20)
  const scratch = join(dir, 'cache/review-pr/o-r/7')
  const inScratch = (file) => join(scratch, file)
  return {
    db,
    change,
    push,
    round: (call) =>
      spawnSync('node', [join(SKILL, 'round.mjs'), call, '7', '--repo', repo], {
        env,
        encoding: 'utf8',
      }),
    read: (file) => readFileSync(inScratch(file), 'utf8'),
    write: (file, value) => writeFileSync(inScratch(file), JSON.stringify(value)),
    saved: (n, file) =>
      readFileSync(join(dir, 'data/review-pr/rounds/o-r/7', `round-${n}`, file), 'utf8'),
    summary: () => db().comments.find((c) => c.id === 5).body,
  }
}

const found = (over = {}) => ({ confirmed: [], uncertain: [], killed: [], deferred: [], ...over })
const task = (id, severity = 'minor', over = {}) => ({
  id,
  severity,
  file: 'a.js',
  line: 20,
  title: `${id} breaks`,
  body: 'Fix it.',
  ...over,
})

test('a first round reads the pull request, and posts only once everything is sound', () => {
  const p = pullRequest()
  assert.match(p.round('begin').stdout, /^Round 1 of #7, 1 files/)
  assert.match(p.read('spec.md'), /Add it[\s\S]*# Issue 1: Spec[\s\S]*# Issue 2: Part/)
  assert.deepEqual(JSON.parse(p.read('args.json')).files, ['a.js'])

  p.write(
    'result.json',
    found({
      confirmed: [candidate('x', 'major')].map((c) => ({ ...c, id: 'logic1' })),
      killed: [{ id: 'docs1', title: 'wrong', file: 'a.js', line: 2, why: 'w' }],
    }),
  )
  p.write('report.json', { score: 9, reason: 'r', tasks: [task('logic2', 'major')] })
  const refused = p.round('finish')
  assert.equal(refused.status, 1)
  assert.match(refused.stderr, /nothing was posted[\s\S]*logic1 is [\s\S]*open major caps/)
  assert.deepEqual(p.db().writes, [])

  // Line 39 is outside the diff's hunk, which GitHub refuses.
  p.write('report.json', {
    score: 6,
    reason: 'r',
    tasks: [task('logic1', 'major', { line: 39 })],
    unchecked: ['Cloudflare'],
  })
  assert.match(p.round('finish').stdout, /^tasks, 6\/10, 1 open/)
  assert.equal(p.db().threads[0].line, 23)
  assert.match(p.summary(), /^<!-- review-pr:summary -->\n<!-- review-pr:verdict tasks -->\n/)
  assert.match(p.summary(), /### ☑️ Tasks \(0\/1 done\)\n\n- \[ \] 🟠 `logic1` · `a.js:39` · /)
  assert.match(p.summary(), /Killed \(1\)<\/summary>\n\n- `docs1`/)
  assert.match(p.summary(), /Reviews \(1\) · Last reviewed commit: [0-9a-f]{8} · Took 0m/)
  assert.equal(JSON.parse(p.saved(1, 'round.json')).score, 6)

  assert.equal(p.round('finish').status, 0)
  assert.equal(p.db().threads.length, 1)
  assert.equal(p.db().comments.length, 1)
})

test('a later round works the open threads, a QA thread included, and moves each item', () => {
  const p = pullRequest()
  p.round('begin')
  p.write('result.json', found())
  p.write('report.json', {
    score: 7,
    reason: 'r',
    tasks: [task('logic1', 'major'), task('docs1')],
    unchecked: ['Cloudflare'],
  })
  p.round('finish')
  p.push(20, 21)
  p.change((d) => {
    d.threads.forEach((t) => (t.isResolved = true))
    d.threads.push({
      id: 'Q',
      isResolved: true,
      path: 'a.js',
      line: 21,
      comments: {
        nodes: [
          {
            databaseId: 900,
            url: 'https://x/pull/7#discussion_r900',
            body: '**QA failed: it jumps**',
            author: { login: 'me' },
          },
        ],
      },
    })
    d.comments.push({
      id: 6,
      user: { login: 'me' },
      updated_at: '2026-02-01T00:00:00Z',
      body: 'drop docs1',
    })
  })
  const begun = p.round('begin').stdout
  assert.match(
    begun,
    /Round 2 [\s\S]*logic1 \(done\), docs1 \(done\), qa1 \(done\)[\s\S]*drop docs1/,
  )
  assert.match(p.read('tasks.md'), /## `qa1` · minor · a\.js:21/)

  p.write('result.json', {
    ...found({ confirmed: [{ ...candidate('n'), id: 'r2fix1', verdict: 'confirmed' }] }),
    tasks: [
      { id: 'logic1', status: 'broken', why: 'w' },
      { id: 'qa1', status: 'correct', why: 'w' },
      { id: 'docs1', status: 'open', why: 'w' },
    ],
  })
  const report = { score: 7, reason: 'r', tasks: [task('r2fix1')], declined: ['docs1'] }
  p.write('report.json', report)
  assert.match(p.round('finish').stderr, /replies needs logic1/)
  p.write('report.json', { ...report, replies: { logic1: 'still wrong' }, settled: ['Cloudflare'] })
  assert.match(p.round('finish').stdout, /^tasks, 7\/10, 2 open/)
  assert.match(p.summary(), /Tasks \(2\/4 done\)/)
  assert.match(p.summary(), /- \[ \] 🟠 `logic1` .* · broken · /)
  assert.match(p.summary(), /- \[x\] 🟡 `docs1` .* · declined · /)
  assert.match(p.summary(), /- \[x\] 🟡 `qa1` · `a\.js:21` · QA failed: it jumps · fixed · /)
  assert.doesNotMatch(p.summary(), /Cloudflare/)
  const [logic1] = p.db().threads
  assert.deepEqual([logic1.isResolved, logic1.comments.nodes.at(-1).body], [false, 'still wrong'])

  p.push(20, 21, 22)
  assert.match(p.round('begin').stdout, /Tasks: logic1 \(blocked\), r2fix1 \(open\)$/m)
  const fixed = (status) => ({
    ...found(),
    tasks: ['logic1', 'r2fix1'].map((id) => ({ id, status, why: 'w' })),
  })
  p.write('result.json', fixed('open'))
  p.write('report.json', { score: 7, reason: 'r', replies: { logic1: 'no', r2fix1: 'no' } })
  assert.match(p.round('finish').stdout, /^ended, 7\/10, 2 open/)
  assert.match(p.summary(), /Review ended: a human decides[\s\S]*🛑 Tasks/)

  p.push(20, 21, 22, 23)
  p.round('begin')
  p.write('result.json', fixed('correct'))
  p.write('report.json', { score: 10 })
  assert.match(p.round('finish').stdout, /^dry, 10\/10, 0 open/)
  assert.match(p.summary(), /✅ Tasks \(4\/4 done\)/)
  assert.equal(p.db().comments.length, 2)
})

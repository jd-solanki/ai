// /review-pr's scripts, tested here because a skill folder ships whole to every install.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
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

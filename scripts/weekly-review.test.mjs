// The weekly review's scripts, tested here because a skill folder ships whole to every install.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { ciPending, gate, settled } from '../skills/engineering/weekly-review/scripts/prs.mjs'
import {
  card,
  issueBody,
  problems,
  reportHtml,
  schedule,
  subIssue,
} from '../skills/engineering/weekly-review/scripts/report.mjs'

const HEAD = 'c1af493a97345c0157b2a7ef8c868f09ed380754'
const comment = (body, authorAssociation = 'OWNER') => ({ body, authorAssociation })
const review = (verdict = 'dry', sha = 'c1af493') =>
  `<!-- review-pr:summary -->\n<!-- review-pr:verdict ${verdict} -->\n<sub>Reviews (1) · Last reviewed commit: ${sha} · Took 6m</sub>`
const qa = (verdict = 'pass', rows = '- ✅ **Opens**', sha = 'c1af493a') =>
  `<!-- verify-pr:report -->\n<!-- verify-pr:verdict ${verdict} -->\n${rows}\n<sub>QA runs (1/3) · Last verified commit: ${sha} · Took 5m</sub>`
const check = (conclusion, startedAt = '2026-01-01T10:00:00Z', name = 'web') => ({
  name,
  workflowName: 'CI',
  status: conclusion ? 'COMPLETED' : 'IN_PROGRESS',
  conclusion,
  startedAt,
})
const pr = (over = {}) => ({
  state: 'OPEN',
  isDraft: false,
  mergeable: 'MERGEABLE',
  body: '## QA steps\n\n- [x] Open it\n',
  comments: [comment(review()), comment(qa())],
  headRefOid: HEAD,
  baseRefName: 'main',
  statusCheckRollup: [check('SUCCESS')],
  paths: ['src/a.ts'],
  ...over,
})
const clean = { failures: [], ownerCalls: [] }

test('a reviewed, tried and green pull request merges', () => {
  assert.deepEqual(gate(pr(), []), clean)
})

test('a blocked QA scenario needs the owner, though the QA verdict says pass', () => {
  const blocked = qa(
    'pass',
    '- ✅ **Opens**\n- 🚧 **Webhook** · blocked at step 2: needs the endpoint',
  )
  const { failures, ownerCalls } = gate(pr({ comments: [comment(review()), comment(blocked)] }), [])
  assert.deepEqual(failures, [])
  assert.match(ownerCalls.join(), /QA blocked: .*Webhook/)
})

for (const [name, over, reason] of [
  ['a draft', { isDraft: true }, /draft/],
  ['a merged one', { state: 'MERGED' }, /MERGED/],
  ['a conflict', { mergeable: 'CONFLICTING' }, /conflicts/],
  ['an undry review', { comments: [comment(review('tasks')), comment(qa())] }, /not dry/],
  [
    'a review of an older commit',
    { comments: [comment(review('dry', 'aaaaaaa')), comment(qa())] },
    /review is of an older/,
  ],
  ['a failed QA run', { comments: [comment(review()), comment(qa('fail'))] }, /QA did not pass/],
  [
    'QA on an older commit',
    { comments: [comment(review()), comment(qa('pass', '', 'bbbbbbb'))] },
    /QA ran on an older/,
  ],
  ['red CI', { statusCheckRollup: [check('FAILURE')] }, /CI web: FAILURE/],
  ['cancelled CI', { statusCheckRollup: [check('CANCELLED')] }, /CI web: CANCELLED/],
])
  test(`${name} fails the gate`, () => assert.match(gate(pr(over), []).failures.join(), reason))

test('a file the base changed since fails the gate', () => {
  assert.match(
    gate(pr(), ['src/a.ts', 'src/b.ts']).failures.join(),
    /main changed the same files since: src\/a\.ts$/,
  )
})

for (const [name, over, reason] of [
  ['an unreviewed one', { comments: [comment(qa())] }, /no agent reviewed/],
  ['untried QA steps', { comments: [comment(review())] }, /nobody ran its QA/],
  ['a lockfile', { paths: ['pnpm-lock.yaml'] }, /dependencies/],
  ['a migration', { paths: ['db/migrations/1/migration.sql'] }, /migration/],
  ['CI that only skipped', { statusCheckRollup: [check('SKIPPED')] }, /no CI check passed/],
  ['no CI at all', { statusCheckRollup: [] }, /no CI check passed/],
])
  test(`${name} needs the owner`, () => {
    const { failures, ownerCalls } = gate(pr(over), [])
    assert.deepEqual(failures, [])
    assert.match(ownerCalls.join(), reason)
  })

test("a stranger's comment is no review", () => {
  const forged = [comment(review(), 'NONE'), comment(qa(), 'CONTRIBUTOR')]
  assert.equal(gate(pr({ comments: forged }), []).ownerCalls.length, 2)
})

test('a re-run replaces the run it repeats, whichever comes first', () => {
  const old = check('FAILURE')
  const rerun = check('SUCCESS', '2026-01-01T11:00:00Z')
  assert.deepEqual(gate(pr({ statusCheckRollup: [old, rerun] }), []), clean)
  assert.deepEqual(gate(pr({ statusCheckRollup: [rerun, old] }), []), clean)
  assert.equal(
    ciPending(pr({ statusCheckRollup: [old, check(null, '2026-01-01T11:00:00Z')] })),
    true,
  )
})

test('a commit status counts beside check runs', () => {
  const status = (state) => ({ context: 'deploy', state, startedAt: '2026-01-01T10:00:00Z' })
  assert.equal(ciPending(pr({ statusCheckRollup: [status('PENDING')] })), true)
  assert.match(
    gate(pr({ statusCheckRollup: [status('ERROR')] }), []).failures.join(),
    /CI deploy: ERROR/,
  )
  assert.deepEqual(gate(pr({ statusCheckRollup: [status('SUCCESS')] }), []), clean)
})

test('a pull request is settled once no agent label but the hand-back is on it', () => {
  const labelled = (state, ...names) => ({ state, labels: names.map((name) => ({ name })) })
  assert.equal(settled(labelled('OPEN', 'agent:shepherd')), false)
  assert.equal(settled(labelled('OPEN', 'agent:reviewing', 'agent:handed-back')), false)
  assert.equal(settled(labelled('OPEN', 'agent:handed-back', 'bug')), true)
  assert.equal(settled(labelled('MERGED', 'agent:shepherding')), true)
})

const finding = (id, over = {}) => ({
  id,
  lens: 'Audit',
  title: `Title of ${id}`,
  rank: 'Should fix',
  what: 'What',
  problem: 'Problem',
  fix: 'Fix',
  skip: 'Cost',
  where: ['src/a.ts:1'],
  evidence: 'read by hand',
  ...over,
})
const planned = (ids, files, risk = 'bug fix') => ({
  title: `PR for ${ids}`,
  ids,
  files,
  risk,
  checks: ['It works'],
})
const plan = (over = {}) => ({
  repo: 'o/r',
  date: '2026-01-01',
  intro: 'Intro.',
  prs: [],
  followUps: [],
  ...over,
})

test('every finding sits in exactly one place', () => {
  const findings = [finding('A1'), finding('A2'), finding('A3', { mergedInto: 'A1' })]
  const prs = [planned(['A1'], ['a'])]
  assert.match(problems(findings, plan({ prs })).join(), /^A2: in no pull request/)
  const leftover = { ids: ['A2'], reason: 'Small.', track: 'leftover' }
  assert.deepEqual(problems(findings, plan({ prs, followUps: [leftover] })), [])
  const twice = plan({ prs, followUps: [{ ...leftover, ids: ['A1', 'A2'] }] })
  assert.match(problems(findings, twice).join(), /^A1: in pull request 1 and follow-up/)
})

test('a finding with a missing part is named', () => {
  const prs = [planned(['A1', 'D1', 'X1', 'S1'], ['a'])]
  const findings = [
    finding('A1', { evidence: ' ' }),
    finding('D1', { lens: 'Duplication' }),
    finding('X1', {
      lens: 'Architecture',
      extra: { Strength: 'Strong', 'Dependency category': 'in-process' },
    }),
    finding('S1', { lens: 'Security' }),
  ]
  const found = problems(findings, plan({ prs })).join('\n')
  for (const part of [
    /A1: no evidence/,
    /D1: no extra "Copy to keep"/,
    /X1: no before and after/,
    /S1: .*advisory/,
  ])
    assert.match(found, part)
})

test('a pull request waits for earlier ones that share a file or an owner-merged risk', () => {
  const prs = schedule([
    planned(['A1'], ['src/a.ts']),
    planned(['A2'], ['src/b.ts'], 'migration'),
    planned(['A3'], ['src/']),
    planned(['A4'], ['lib/c.ts'], 'migration'),
    planned(['A5'], ['src-other/a.ts']),
  ])
  assert.deepEqual(
    prs.map((p) => p.waitsFor),
    [[], [], [1, 2], [2], []],
  )
  assert.deepEqual(
    prs.map((p) => p.ownerMerges),
    [false, true, false, true, false],
  )
})

const large = {
  ids: ['A2'],
  reason: 'Needs a design.',
  track: 'sub-issue',
  title: 'refactor: one module',
  question: 'Which?',
  options: ['This one.', 'That one.'],
  done: 'It is one.',
}

test('the parent issue links each large task and folds in each small one', () => {
  const findings = ['A1', 'A2', 'A3', 'A4', 'A5'].map((id) => finding(id))
  const body = issueBody(
    findings,
    plan({
      prs: [
        { ...planned(['A1'], ['a']), pr: 7, merged: true },
        { ...planned(['A6'], ['b']), dropped: 'It no longer holds.' },
        { ...planned(['A7'], ['a']), pr: 9 },
        planned(['A8'], ['c']),
      ],
      notes: ['QA nobody could run on #7.'],
      followUps: [
        large,
        { ids: ['A3'], reason: 'Same work.', track: 'ticket', ticket: '#509' },
        { ids: ['A4'], reason: 'Small.', track: 'leftover' },
        { ids: ['A5'], reason: 'On purpose.', track: 'declined' },
      ],
    }),
  )
  assert.match(body, /^- \[x\] 1 · PR for A1 · #7$/m)
  assert.match(body, /^- 2 · PR for A6 · dropped: It no longer holds\.$/m)
  assert.match(body, /^- \[ \] 3 · PR for A7 · #9$/m)
  assert.match(body, /^- \[ \] 4 · PR for A8$/m)
  assert.match(body, /^- \[ \] QA nobody could run on #7\.$/m)
  assert.match(body, /^- SUB-ISSUE-A2 · A2\. Needs a design\.$/m)
  assert.match(body, /^- #509 · A3\. Same work\.$/m)
  assert.match(
    body,
    /^- \[ \] \*\*A4\*\* Title of A4\. Small\.\n {2}<details>.*\n\n {2}\*\*A4 · Should fix\*\*$/m,
  )
  assert.match(body, /^- \*\*A5\*\* Title of A5\. On purpose\.$/m)
  const unnumbered = plan({ prs: [{ ...planned(['A1'], ['a']), merged: true }] })
  assert.match(problems([finding('A1')], unnumbered).join(), /merged, but has no pr number/)
})

test('a sub-issue carries the whole finding, so it stands without the report', () => {
  const own = finding('A2', {
    problem: ['Lead.', 'point <one'],
    before: 'flowchart LR\n  a-->b',
    after: 'flowchart LR\n  c',
    rechecked: true,
  })
  const twin = finding('D1', { mergedInto: 'A2', title: 'Same thing twice' })
  const { title, body } = subIssue(large, [own, twin], plan())
  assert.equal(title, 'refactor: one module')
  const order = [
    'Needs a design.',
    '## Decision',
    'Which?',
    '## Problem',
    'Lead.\n\n- Point <one',
    'a-->b',
    '## Fix',
    'It is one.',
    '## Background',
    'src/a.ts:1',
    'D1, Same thing twice',
    're-checked by the reviewer',
  ]
  const at = order.map((part) => body.indexOf(part.replace('<', '&lt;')))
  assert.ok(!at.includes(-1), `missing ${order[at.indexOf(-1)]}`)
  assert.deepEqual(
    at,
    at.toSorted((a, b) => a - b),
  )
  assert.ok(!body.includes('<details>'))
  assert.match(body, /> - \*\*Recommended:\*\* This one\.\n> - \*\*Or:\*\* That one\./)
  const found = (over) => problems([own, twin], plan({ followUps: [{ ...large, ...over }] })).join()
  assert.equal(found({}), '')
  assert.match(
    problems([{ ...own, fix: 'x'.repeat(301) }, twin], plan({ followUps: [large] })).join(),
    /A2: fix has a piece over 300/,
  )
  assert.match(found({ question: '' }), /A2: no question/)
  assert.match(found({ reason: 'x'.repeat(201) }), /A2: reason is over 200/)
  assert.match(found({ options: ['One'] }), /A2: needs two options/)
  assert.match(found({ options: ['One', 'x'.repeat(161)] }), /A2: an option is over 160/)
})

test('finding text cannot vanish as HTML, and stays on its line', () => {
  const text = card(finding('A1', { what: 'takes `a | b`\nand <T> but `Map<K>`' }), [])
  assert.ok(text.includes('**What this is:** Takes `a | b` and &lt;T> but `Map<K>`\n'), text)
})

test('finding text cannot end the report script or use replacement patterns', () => {
  const template = readFileSync(
    new URL('../skills/engineering/weekly-review/template.html', import.meta.url),
    'utf8',
  )
  const html = reportHtml(template, [finding('A1', { fix: "</script><b>$& $'" })], plan())
  assert.equal(html.split('</script>').length, template.split('</script>').length)
  assert.ok(html.includes("\\u003c/script>\\u003cb>$& $'"))
})

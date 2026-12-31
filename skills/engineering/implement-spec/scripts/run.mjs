#!/usr/bin/env node
// Opens a spec's run and keeps its state, so the lead never edits a table by hand.
// usage: run.mjs <spec> open                         fetch the spec and its sub-issues, make the run folder, print the status
//        run.mjs <spec> status                       each sub-issue, what it waits on, and the frontier
//        run.mjs <spec> set <i> <state> [--try <n>] [--note <text>]
//        run.mjs <spec> note <section> <text>        one line under a heading of ledger.md
//        run.mjs <spec> notes <i>                    the ledger's lines that name sub-issue <i> as #<i>
//        run.mjs <spec> times                        minutes each sub-issue spent in each state
// The run folder is ${XDG_CACHE_HOME:-~/.cache}/implement-spec/<owner>-<repo>/spec-<spec>/. `open` prints it first.
// The done set is read from git and the labels on each call, so a lost state.json loses no landing.
// exit 0: done. exit 1: refused, prints why. exit 2: bad usage.
import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

const STATES = ['waiting', 'building', 'verifying', 'merging', 'landed', 'escalated']
const SECTIONS = ['Facts and decisions', 'Carry-over', 'Collisions', 'Failed approaches', 'Fix round', 'For the pull request']
// /create-spec's sub-issue template. A brief that lacks one gets a shape first.
const BRIEF = ['What to build', 'Shape for this step', 'Not in this step', 'Unhappy paths', 'Acceptance criteria']

const stop = (code, text) => {
  console.error(text)
  process.exit(code)
}
const run = (command, ...args) => {
  const { status, stdout, stderr, error } = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 28 })
  if (status !== 0) stop(1, `${command} ${args.slice(0, 3).join(' ')}: ${error?.message ?? stderr.trim()}`)
  return stdout.trim()
}
const json = (...args) => JSON.parse(run('gh', ...args))

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { try: { type: 'string' }, note: { type: 'string' } },
})
const [spec, action, ...rest] = positionals
if (!/^\d+$/.test(spec ?? '') || !['open', 'status', 'set', 'note', 'notes', 'times'].includes(action))
  stop(2, 'usage: run.mjs <spec> open|status|set|note|notes|times …')

const repo = json('repo', 'view', '--json', 'nameWithOwner,defaultBranchRef')
const name = repo.nameWithOwner
const folder = join(
  process.env.XDG_CACHE_HOME || join(homedir(), '.cache'),
  'implement-spec',
  name.replace('/', '-'),
  `spec-${spec}`,
)
const at = (file) => join(folder, file)
const load = (file, empty) => (existsSync(at(file)) ? JSON.parse(readFileSync(at(file), 'utf8')) : empty)

const BLOCKERS = `query($owner: String!, $name: String!, $spec: Int!) {
  repository(owner: $owner, name: $name) { issue(number: $spec) { blockedBy(first: 100) { nodes {
    number state labels(first: 100) { nodes { name } }
    closedByPullRequestsReferences(first: 100, includeClosedPrs: true) { nodes { merged } }
  } } } }
}`

// A spec closed by hand left no code on the default branch. Any other issue is done once it is closed.
function unmet(subIssues) {
  const [owner, short] = name.split('/')
  const { data } = json('api', 'graphql', '-f', `query=${BLOCKERS}`, '-f', `owner=${owner}`, '-f', `name=${short}`, '-F', `spec=${spec}`)
  return data.repository.issue.blockedBy.nodes.flatMap((b) => {
    if (subIssues.includes(b.number)) return []
    if (b.state === 'OPEN') return `#${b.number} is still open`
    const isSpec = b.labels.nodes.some((l) => l.name === 'issue:spec')
    const merged = b.closedByPullRequestsReferences.nodes.some((p) => p.merged)
    return isSpec && !merged ? `#${b.number} is closed with no merged pull request` : []
  })
}

function open() {
  mkdirSync(at('issues'), { recursive: true })
  const fetch = (i) => {
    const issue = json('issue', 'view', String(i), '--json', 'number,title,body,labels,blockedBy')
    writeFileSync(at(`issues/${i}.md`), `${issue.body}\n`)
    const kind = issue.labels.some((l) => l.name === 'issue:HITL') ? 'HITL' : 'AFK'
    const missing = kind === 'AFK' ? BRIEF.filter((h) => !new RegExp(`^## ${h}\\s*$`, 'm').test(issue.body)) : []
    return {
      number: issue.number,
      title: issue.title,
      kind,
      missing,
      blockedBy: (issue.blockedBy?.nodes ?? []).map((b) => b.number),
    }
  }
  const root = fetch(spec)
  const numbers = JSON.parse(run('gh', 'api', '--paginate', '--slurp', `repos/${name}/issues/${spec}/sub_issues?per_page=100`))
    .flat()
    .map((s) => s.number)
  const waits = unmet(numbers)
  if (waits.length) stop(1, `spec #${spec} cannot start:\n${waits.join('\n')}`)
  const subs = numbers.map(fetch)
  // A spec with no AFK sub-issue is its own, behind every HITL one.
  if (!subs.some((s) => s.kind === 'AFK'))
    subs.push({ ...root, kind: 'AFK', missing: [], blockedBy: subs.map((s) => s.number) })
  writeFileSync(at('graph.json'), JSON.stringify(subs, null, 2))
  if (!existsSync(at('ledger.md')))
    writeFileSync(at('ledger.md'), `# Ledger: spec #${spec}\n\n${SECTIONS.map((s) => `## ${s}\n`).join('\n')}`)
  console.log(`run folder: ${folder}`)
}

function doneSet(subs) {
  const base = repo.defaultBranchRef.name
  const messages = run('git', 'log', `origin/${base}..HEAD`, '--format=%B%x00').split('\0')
  const closed = new Set(
    messages.map((m) => new RegExp(`Closes ${name}#(\\d+)$`).exec(m.trim())?.[1]).filter(Boolean).map(Number),
  )
  const isDone = ({ number, kind }) =>
    kind === 'AFK'
      ? closed.has(number)
      : json('issue', 'view', String(number), '--json', 'labels').labels.some((l) => l.name === 'issue:HITL-done')
  return new Set(subs.filter(isDone).map((s) => s.number))
}

function status() {
  const subs = load('graph.json') ?? stop(1, `no graph.json in ${folder}: run open first`)
  const states = load('state.json', {})
  const done = doneSet(subs)
  const known = new Set(subs.map((s) => s.number))
  const waits = (s) => s.blockedBy.filter((b) => known.has(b) && !done.has(b))
  for (const s of subs) {
    const { state = 'waiting', attempt = 1, note = '' } = states[s.number] ?? {}
    const cells = [
      `#${s.number}`,
      s.kind,
      done.has(s.number) ? 'done' : state,
      done.has(s.number) ? '' : `try ${attempt}`,
      waits(s).length ? `waits on ${waits(s).map((b) => `#${b}`).join(' ')}` : '',
      s.missing.length ? `brief lacks: ${s.missing.join(', ')}` : '',
      s.title,
      note,
    ]
    console.log(cells.filter(Boolean).join(' | '))
  }
  const frontier = subs.filter((s) => !done.has(s.number) && !waits(s).length)
  console.log(`done: ${done.size} of ${subs.length}`)
  console.log(`frontier: ${frontier.map((s) => `#${s.number} ${s.kind}`).join(', ') || 'empty'}`)
}

function set([issue, state]) {
  if (!/^\d+$/.test(issue ?? '') || !STATES.includes(state)) stop(2, `set <i> <${STATES.join('|')}>`)
  const states = load('state.json', {})
  const was = states[issue] ?? {}
  states[issue] = { state, attempt: Number(values.try ?? was.attempt ?? 1), note: values.note ?? '' }
  writeFileSync(at('state.json'), JSON.stringify(states, null, 2))
  appendFileSync(at('events.jsonl'), `${JSON.stringify({ at: Date.now(), issue: Number(issue), ...states[issue] })}\n`)
}

function note([section, ...words]) {
  if (!SECTIONS.includes(section) || !words.length) stop(2, `note <${SECTIONS.join('|')}> <text>`)
  const text = readFileSync(at('ledger.md'), 'utf8')
  const head = `## ${section}\n`
  const start = text.indexOf(head)
  const next = start < 0 ? -1 : text.indexOf('\n## ', start + head.length)
  const before = start < 0 ? `${text.trimEnd()}\n\n${head}` : text.slice(0, next < 0 ? undefined : next)
  const after = start < 0 || next < 0 ? '' : text.slice(next)
  const gap = before.endsWith(head) ? '\n' : ''
  writeFileSync(at('ledger.md'), `${before.trimEnd()}\n${gap}- ${words.join(' ')}\n${after}`)
}

function notes([issue]) {
  // A line that starts an entry, and the indented lines that go on with it.
  const entries = readFileSync(at('ledger.md'), 'utf8').split(/\n(?=- |## )/)
  console.log(entries.filter((e) => e.startsWith('- ') && new RegExp(`#${issue}\\b`).test(e)).join('\n').trim())
}

function times() {
  const events = readFileSync(at('events.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  const minutes = {}
  for (const [k, e] of events.entries()) {
    if (e.state === 'landed') continue
    const until = events.slice(k + 1).find((later) => later.issue === e.issue)?.at ?? Date.now()
    const row = (minutes[e.issue] ??= {})
    row[e.state] = (row[e.state] ?? 0) + (until - e.at) / 60_000
  }
  for (const [issue, row] of Object.entries(minutes))
    console.log(`#${issue} | ${Object.entries(row).map(([s, m]) => `${s} ${Math.round(m)}m`).join(' | ')}`)
}

if (action === 'open') open()
if (action === 'open' || action === 'status') status()
if (action !== 'open' && !existsSync(folder)) stop(1, `no run folder ${folder}: run open first`)
if (action === 'set') set(rest)
if (action === 'note') note(rest)
if (action === 'notes') notes(rest)
if (action === 'times') times()

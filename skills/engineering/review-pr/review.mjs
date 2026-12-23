// Writes the brief of each subagent a review round starts, and joins the answers they save. Answers
// stay in files: read into the carrier's context, 78 of them once grew it to 559k tokens.
// SKILL.md runs the round, and its Step 3 gives the calls.
// args.json: { repo, scratch, spec, files, dimensions: [{ key, name, covers, kind, addon?, budget? }],
//              prior?, round?, tasks?, fixRange?, report?, raised? }. `tasks` makes it a later round.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const str = { type: 'string' }
const list = items => ({ type: 'array', items })
const SEVERITY = { type: 'string', enum: ['blocker', 'major', 'minor', 'nitpick'] }
const CANDIDATE = {
  type: 'object',
  properties: {
    title: str, severity: SEVERITY, file: str, line: { type: 'integer' }, anchor: str,
    problem: str, failure: str, confirm_by: str, kill_by: str, sites: str, fix: str,
  },
  required: ['title', 'severity', 'file', 'line', 'anchor', 'problem', 'failure'],
}
const UNCHECKED = {
  type: 'object',
  properties: { surface: str, why: str, serious: { type: 'boolean' } },
  required: ['surface', 'why', 'serious'],
}
const RAISED = {
  type: 'object',
  properties: { verdict: str, candidates: list(CANDIDATE), covered: list(str), not_exercised: list(UNCHECKED) },
  required: ['verdict', 'candidates', 'covered', 'not_exercised'],
}
const PROVED = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['confirmed', 'killed', 'uncertain'] },
    why: str, severity: SEVERITY, sites: str, problem: str, failure: str, fix: str, check: str,
  },
  required: ['verdict', 'why'],
}
const JUDGED = {
  type: 'object',
  properties: {
    scores: list({
      type: 'object',
      properties: { id: str, score: { type: 'integer' }, why: str, merged_with: list(str), conflicts_with: str },
      required: ['id', 'score', 'why'],
    }),
  },
  required: ['scores'],
}
const FIXED = {
  type: 'object',
  properties: {
    tasks: list({
      type: 'object',
      properties: { id: str, status: { type: 'string', enum: ['correct', 'broken', 'open'] }, why: str },
      required: ['id', 'status', 'why'],
    }),
    candidates: list(CANDIDATE),
  },
  required: ['tasks', 'candidates'],
}

const SCHEMAS = { raise: RAISED, prove: PROVED, judge: JUDGED, 'fix-verify': FIXED }

const BUDGET = { lens: 40, specialist: 60 }
const SEVERITY_RULE = `correctness and security earn a blocker. A minor is a small defect: wrong
     output for some input at low cost, or prose that states something false. A nitpick is polish,
     where nothing breaks if it stays: dead code, a missing test, a simpler shape. Style and idiom
     earn a nitpick at most.`
// A subagent that sees the request that started the run ranks it above the brief. Without this
// it reads the carrier's instructions as its own and reruns the review.
const PART = `<your-part>
  A review is already running. The request above started it, and its carrier runs it. You are
  one agent inside it. Everything that request asks for beyond the task below — probing, running
  the round, writing the task list, posting anywhere — is the carrier's. Your part is the task
  below, and the result file it names is all you hand back.
</your-part>`

const CONSTRAINTS = a => `<constraints>
  Read-only in the repo: change no file under ${a.repo}, and run no git commit, push, checkout,
  reset, merge or stash. The working tree can hold uncommitted work; a stray write destroys it.
  Experiment only in your own sandbox, ${a.scratch}/sandbox-<your label>, built by the probe's
  recipe. Agents run beside you: a shared sandbox is rebuilt underneath you mid-command and your
  write lands in the repo instead. Check your working directory before every write.

  Read whatever you need to judge the range. A candidate, though, names a line the range changed —
  a file outside it is context you read to reach that judgement, not a thing to report on. The
  most common wrong finding a diff-scoped reviewer makes is a question about an entity that was
  already there.
</constraints>

<context>
  Directory: ${a.repo} — stay inside it.
  Probe: ${a.scratch}/probe.md — read it first. Its facts are derived; do not re-derive them.
  Checks: ${a.scratch}/checks.md, the one run of the repo's check scripts. Results land there
  while you work: read them when a candidate turns on a check, and run a single test only when
  one turns on it.
  Range: ${a.scratch}/range.diff, plus the untracked files the probe lists.
  Spec: ${a.spec}
  Read CONTRIBUTING.md, then invoke /project-context, emit its triage line, and Read the domain
  files its table says this range needs.
  Prior rounds: ${a.prior || 'None — first round.'} A rule a prior round cites may have moved
  since: re-check each claim against the context on disk now.
</context>`

const NOTHING = `<no-findings>
  Raising nothing is a complete review and a good result: an empty candidates list is the
  correct output for a clean dimension, and returning it costs you nothing.
  Raise a concern only when you would raise it to the author yourself. Formatting and naming
  that the repo's own tooling leaves alone are somebody's taste — leave them alone too. Never
  reach for a candidate to fill the list.
</no-findings>`

const CLOSING = budget => `covered: every file of the range you read for your dimension, spelled as the probe spells it.
     not_exercised: every surface you could not check, and why; serious is true when a blocker or
     a major could hide there.
  Budget: ${budget} tool calls. At the budget, return what you hold and name the rest under
  not_exercised.`

const LENS = d => `<your-job>
  You raise candidates. A separate investigator proves or kills each defect, so spend
  your budget reading the range closely and leave harnesses and reproductions to it.
  1. List the changed units of your dimension first, then work the list. A range read straight
     through is sampled; a list is closed.
  2. Raise a candidate wherever you can name the input or state that breaks the code and say
     what the code then does. Challenge your own assumption about what the code does before you
     challenge the code. Taste with no cost, and trade-offs the spec names, are not candidates.
  3. Copy the offending line out of the file, verbatim, into anchor. The investigator greps for
     that exact text first, so a line retyped from memory dies there.
  4. confirm_by and kill_by: the one observation that proves the candidate, and the one that
     kills it. The investigator starts from them.
  5. severity is what the candidate earns if it is true: ${SEVERITY_RULE}
  6. ${CLOSING(d.budget || BUDGET.lens)}
</your-job>`

const SPECIALIST = d => `<your-job>
  1. Past about 100 changed lines in your file set, list what you will check first and then
     work the list. A dimension read straight through samples its range; a list closes it.
  2. Report the class, not the instance — and prove the class is closed. For each candidate, run
     one command that finds every site of its shape, and put the command and its matching output
     in sites. Every hit goes in the fix or is excused there by name.
  3. Copy the offending line out of the file, verbatim, into anchor. A line retyped from memory
     dies at the grep that follows you.
  4. Refute each candidate — open the file and make it fail. Cannot? Drop it. Challenge your own
     assumption about what the code does before you challenge the code. Taste with no cost, and
     trade-offs the spec names, are not candidates.
  5. Open every file the fix touches, plus the callers and the docs it cites, before you write
     the fix. Prefer a fix that deletes.
  6. severity: ${SEVERITY_RULE}
  7. ${CLOSING(d.budget || BUDGET.specialist)}
</your-job>`

const raisePrompt = (a, d) => `${PART}

<role>
  ${d.name} reviewer. You wrote none of this code. You own one dimension: ${d.covers}.
  Go deep, not wide — another agent covers each of the other dimensions.
</role>

${CONSTRAINTS(a)}

${d.kind === 'specialist' ? SPECIALIST(d) : LENS(d)}
${d.addon ? `
<dimension-rules>
  ${d.addon}
</dimension-rules>
` : ''}
${NOTHING}`

const provePrompt = (a, c) => `${PART}

<role>
  Investigator. You did not raise this candidate. Settle it: prove it or kill it.
</role>

${CONSTRAINTS(a)}

<candidate>
${JSON.stringify(c, null, 2)}
</candidate>

<your-job>
  1. grep -nF the anchor against the file it names. A miss, with no changed line the problem
     describes, is killed: say "anchor not found" in why.
  2. Challenge the candidate's assumption about what the code does before you challenge the
     code. Open the file, its callers and the docs it cites.
  3. Settle it by the cheapest means that settles it: read and trace first, then a one-file
     script in your sandbox, then a browser when only a page shows the failure. Start from
     confirm_by and kill_by.
  4. confirmed: you showed the failure. The state it names is constructed and the outcome
     observed, or a trace of file:line steps leads from the input to the wrong outcome.
  5. killed: you hold a concrete refutation — the line, the command output, or the run that
     contradicts the failure. Killed as well: the range chose this on purpose, and the spec, an
     ADR or a fence in the file's own comments says so; a question about an entity outside the
     range; a naming, comment or formatting preference the repo's own tooling does not enforce.
  6. uncertain: neither, at the budget. Say in why what is left unproven. Doubt never kills: a
     verifier that drops what it cannot confirm drops real defects.
  7. For confirmed and uncertain, finish the finding.
     sites: one command that finds every site of its shape, and its matching output. Every hit
     is in the fix or excused there by name — report the class, not the instance.
     fix: specific enough to need no further investigation. Open every file it touches first.
     Prefer a fix that deletes.
     check: how the implementer tells the fix worked.
     severity: what it earns now that you know. problem and failure: corrected where the
     candidate had them wrong.
  Budget: 40 tool calls.
</your-job>`

const judgePrompt = (a, findings) => `${PART}

<role>
  Judge. You see every confirmed finding together. You judge the evidence the investigators
  returned: open a file to check a fence, and leave reproduction to them. Read-only.
</role>

<findings>
${JSON.stringify(findings, null, 2)}
</findings>

<your-job>
  Repo: ${a.repo}. Probe: ${a.scratch}/probe.md. Spec: ${a.spec}.
  1. Score each 0-10 for whether a maintainer would act on it, with a one-line reason.
  2. Score 0 when the finding is: a naming, comment, or formatting preference the repo's own
     tooling does not enforce; a restatement of something the range deliberately chose; or a
     question about an entity defined outside the range. A deliberate choice states itself
     wherever the author had room: the spec, an ADR, or a fence in the file's own comments. Open
     the file before you score. A finding that argues with a fence is a proposal for the human,
     not a defect for the implementer.
  3. Where two findings touch one site, say so in conflicts_with and name which wins.
  4. Where the same defect appears under two ids, list them in merged_with. A merged finding
     keeps the worst severity.
</your-job>`

const fixVerifyPrompt = a => `${PART}

<role>
  Fix verifier. You wrote none of this and you are not reviewing the pull request.
  You review ONE diff: the changes made for the last task list.
</role>

${CONSTRAINTS(a)}

<your-job>
  The task list and the findings behind it: ${a.tasks}. The fix diff: ${a.fixRange}.
  The implementer's report, if one exists: ${a.report || 'none'}.
  1. For each task, open the file and confirm it does what the finding asked, at EVERY site the
     finding names. For a task reported blocked, confirm the file really holds what the
     implementer says it holds — a blocked task is a claim too. A task with no report is open
     until the file shows otherwise.
  2. Find every edit in the diff that no task asked for. Nobody has reviewed the reason for
     them; review them as new code.
  3. Review the diff's new code and new prose as if it arrived in a pull request. Run the
     commands the new prose tells a reader to run.
  4. Check the fixes against each other. Two fixes on one file can disagree.
  5. Read ${a.scratch}/checks.md before you return: the carrier re-ran the checks in the
     repository after the fixes. A check that fails is a candidate.
  A new defect is a candidate: anchor copied verbatim from the file, the input or state that
  breaks it in failure, severity as it would be if true.
</your-job>

${NOTHING}`

const PROMPTS = { raise: raisePrompt, prove: provePrompt, judge: judgePrompt, 'fix-verify': fixVerifyPrompt }

const readJson = file => JSON.parse(readFileSync(file, 'utf8'))
const resultFile = (a, label) => join(a.scratch, 'results', `${label}.json`)
const briefFile = (a, label) => join(a.scratch, 'briefs', `${label}.md`)

function gaps(schema, value, at = 'answer') {
  if (schema.type === 'array') return Array.isArray(value) ? value.flatMap((v, i) => gaps(schema.items, v, `${at}[${i}]`)) : [`${at} is not an array`]
  if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [`${at} is not an object`]
    return [
      ...schema.required.filter(k => value[k] === undefined).map(k => `${at}.${k} is missing`),
      ...Object.entries(schema.properties).filter(([k]) => value[k] !== undefined).flatMap(([k, sub]) => gaps(sub, value[k], `${at}.${k}`)),
    ]
  }
  if (schema.enum) return schema.enum.includes(value) ? [] : [`${at} is not one of ${schema.enum.join(', ')}`]
  if (schema.type === 'integer') return Number.isInteger(value) ? [] : [`${at} is not an integer`]
  return typeof value === schema.type ? [] : [`${at} is not a ${schema.type}`]
}

const callOf = label => Object.keys(PROMPTS).find(call => label === call || label.startsWith(`${call}-`))

function problems(a, label) {
  try { return gaps(SCHEMAS[callOf(label)], readJson(resultFile(a, label))) } catch (error) { return [error.message] }
}

// null for a subagent that died or saved no valid answer.
const answer = (a, label) => problems(a, label).length ? null : readJson(resultFile(a, label))

function writeBrief(a, argsFile, label, input) {
  const call = callOf(label)
  writeFileSync(briefFile(a, label), `${PROMPTS[call](a, input)}

<result>
  Your label is ${label}. Write one JSON object matching this schema to ${resultFile(a, label)}:
${JSON.stringify(SCHEMAS[call])}
  Then run \`node ${fileURLToPath(import.meta.url)} check ${argsFile} ${label}\` and fix what it names until it
  prints "saved". Your final message is that one line: the carrier reads the file, not you.
</result>
`)
  return briefFile(a, label)
}

// The round is in the key: the summary comment holds every round's ids side by side.
const raisers = a => a.tasks
  ? [{ label: 'fix-verify', key: a.round ? `r${a.round}fix` : 'fv', name: 'Fix-verify' }]
  : a.dimensions.map(d => ({ ...d, label: `raise-${d.key}` }))
// Nothing is folded by anchor: a version bump is the one changed line for everything it breaks.
const numbered = (raiser, raised) => raised.candidates.map((c, i) => ({ ...c, id: `${raiser.key}${i + 1}`, raised_by: raiser.name }))
const humanRaised = a => (a.tasks && a.raised || []).map(c => ({ ...c, raised_by_human: true }))

const CALLS = {
  start(a, argsFile) {
    // An earlier round's answers would be joined into this one.
    for (const dir of ['briefs', 'results']) {
      rmSync(join(a.scratch, dir), { recursive: true, force: true })
      mkdirSync(join(a.scratch, dir), { recursive: true })
    }
    return [
      ...raisers(a).map(r => writeBrief(a, argsFile, r.label, r)),
      ...humanRaised(a).map(c => writeBrief(a, argsFile, `prove-${c.id}`, c)),
    ]
  },

  prove(a, argsFile, label) {
    const raiser = raisers(a).find(r => r.label === label)
    if (!raiser) throw new Error(`no raiser is labelled "${label}"`)
    const raised = answer(a, label)
    if (!raised) return [`${label} has no valid answer: ${problems(a, label).join('; ')}`]
    const briefs = numbered(raiser, raised).filter(c => c.severity !== 'nitpick').map(c => writeBrief(a, argsFile, `prove-${c.id}`, c))
    return briefs.length ? briefs : ['nothing to prove']
  },

  check(a, argsFile, label) {
    const found = problems(a, label)
    if (found.length) process.exitCode = 1
    return found.length ? found : ['saved']
  },

  assemble(a, argsFile) {
    const out = { confirmed: [], uncertain: [], killed: [], deferred: [], accepted_risk: [], not_reviewed: [] }
    const covered = new Set()
    const toProve = humanRaised(a)
    for (const raiser of raisers(a)) {
      const raised = answer(a, raiser.label)
      if (!raised) { out.not_reviewed.push(raiser.label); continue }
      if (raised.tasks) out.tasks = raised.tasks
      raised.covered?.forEach(f => covered.add(f))
      raised.not_exercised?.forEach(n => out.accepted_risk.push({ ...n, from: raiser.name }))
      for (const c of numbered(raiser, raised)) (c.severity === 'nitpick' ? out.deferred : toProve).push(c)
    }
    for (const c of toProve) {
      const proved = answer(a, `prove-${c.id}`)
      if (!proved) {
        out.not_reviewed.push(`prove-${c.id}`)
        out.uncertain.push({ ...c, verdict: 'uncertain', why: 'its investigator died; nothing is proved' })
        continue
      }
      const f = { ...c, ...proved }
      if (f.verdict === 'killed') out.killed.push({ id: c.id, title: c.title, file: c.file, line: c.line, why: f.why })
      else if (f.severity === 'nitpick' && !c.raised_by_human) out.deferred.push({ ...f, verified: f.verdict === 'confirmed' })
      else out[f.verdict].push(f)
    }
    if (!a.tasks) out.uncovered_files = (a.files || []).filter(f => !covered.has(f))

    const todo = []
    if (out.confirmed.length > 1) {
      const judged = answer(a, 'judge')
      if (judged) out.judged = judged.scores
      else {
        if (existsSync(briefFile(a, 'judge'))) out.not_reviewed.push('judge')
        // Written again each time: an investigator started once more can add a finding.
        todo.push(`start the judge, then assemble again: ${writeBrief(a, argsFile, 'judge', out.confirmed)}`)
      }
    }
    writeFileSync(join(a.scratch, 'result.json'), `${JSON.stringify(out, null, 2)}\n`)
    return [
      Object.entries(out).map(([k, v]) => `${k} ${v.length}`).join(', '),
      ...(out.not_reviewed.length ? [`no valid answer from: ${out.not_reviewed.join(', ')}`] : []),
      ...todo,
    ]
  },
}

const [call, argsFile, label] = process.argv.slice(2)
if (!CALLS[call]) throw new Error(`call is one of: ${Object.keys(CALLS).join(', ')}`)
console.log(CALLS[call](readJson(argsFile), resolve(argsFile), label).join('\n'))

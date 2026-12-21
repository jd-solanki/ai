// The brief and the result shape of each subagent a review round starts. SKILL.md runs the round.
// Usage: node review.mjs <raise|prove|judge|fix-verify> <args.json> [<dimension key>|<input.json>]
// args.json: { repo, scratch, spec, files, dimensions: [{ key, name, covers, kind, addon?, budget? }],
//              prior?, tasks?, fixRange?, report? }
import { readFileSync } from 'node:fs'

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
  the workflow, writing the task list, posting anywhere — is the carrier's. Your part is the task
  below, and your structured result is all you hand back.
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


const PROMPTS = {
  raise: (a, key) => {
    const d = a.dimensions.find(d => d.key === key)
    if (!d) throw new Error(`no dimension with key "${key}" in args.dimensions`)
    return raisePrompt(a, d)
  },
  prove: (a, file) => provePrompt(a, JSON.parse(readFileSync(file, 'utf8'))),
  judge: (a, file) => judgePrompt(a, JSON.parse(readFileSync(file, 'utf8'))),
  'fix-verify': a => fixVerifyPrompt(a),
}

const [call, argsFile, input] = process.argv.slice(2)
if (!PROMPTS[call]) throw new Error(`call is one of: ${Object.keys(PROMPTS).join(', ')}`)
process.stdout.write(`${PROMPTS[call](JSON.parse(readFileSync(argsFile, 'utf8')), input)}

<result>
  Your final message is one JSON object matching this schema, and nothing else:
${JSON.stringify(SCHEMAS[call])}
</result>
`)

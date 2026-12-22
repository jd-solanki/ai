#!/usr/bin/env node
// Checks a /create-spec draft before it is filed: every ID has an owner, every criterion names its
// check, and every issue carries the sections its template requires.
// usage: check-draft.mjs <draft.md>
//   reads  the draft: issues in filing order, each opening on its title as a `# ` heading; the
//          first is the spec, the rest its sub-issues. A sub-issue with `## What the human does`
//          is HITL, any other AFK.
// exit 0: prints `ok` and the counts. exit 1: prints one line per problem. exit 2: bad usage.
import { readFileSync, realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const SPEC_SECTIONS = [
  'Problem',
  'Solution',
  'User stories',
  'Decisions',
  'Technical shape',
  'Verification',
  'Out of scope',
]
const AFK_SECTIONS = [
  'Where this fits',
  'What to build',
  'Shape for this step',
  'Not in this step',
  'Unhappy paths',
  'Acceptance criteria',
]
const HITL_SECTIONS = ['What the human does']
const FENCE = /^\s*(```|~~~)/
const CHECKBOX = /^\s*[-*]\s+\[[ xX]\]\s+/

/** Splits the draft on `# ` headings outside code fences. */
export function splitIssues(text) {
  const issues = []
  let fenced = false
  for (const line of text.split('\n')) {
    if (FENCE.test(line)) fenced = !fenced
    if (!fenced && /^# \S/.test(line)) {
      issues.push({ title: line.slice(2).trim(), lines: [] })
    } else if (issues.length > 0) {
      issues.at(-1).lines.push(line)
    }
  }
  return issues
}

/** Maps each `## ` heading outside code fences to the lines under it, up to the next one. */
export function sections(lines) {
  const map = new Map()
  let current
  let fenced = false
  for (const line of lines) {
    if (FENCE.test(line)) fenced = !fenced
    const heading = !fenced && /^## (.+)$/.exec(line)
    if (heading) {
      current = heading[1].trim()
      map.set(current, [])
    } else if (current) {
      map.get(current).push(line)
    }
  }
  return map
}

/** Joins each checkbox with the indented lines that continue it. */
function checkboxes(lines) {
  const items = []
  for (const line of lines) {
    if (CHECKBOX.test(line)) items.push(line.replace(CHECKBOX, '').trim())
    else if (items.length > 0 && /^\s+\S/.test(line)) items[items.length - 1] += ` ${line.trim()}`
    else if (line.trim() === '' || /^\S/.test(line)) items.push(null)
  }
  return items.filter((item) => item !== null)
}

/** `3`, `3-5` or `3–5` as the numbers they name. */
function expand(from, to) {
  const end = to === undefined ? Number(from) : Number(to)
  const ids = []
  for (let n = Number(from); n <= end; n++) ids.push(n)
  return ids
}

/** The IDs an `Owns:` line names: `stories 1, 3-4 · D2 · V1–V3` gives S1, S3, S4, D2, V1, V2, V3. */
export function parseOwns(line) {
  const owns = new Set()
  const at = line.indexOf('Owns:')
  if (at === -1) return owns
  for (const segment of line.slice(at + 'Owns:'.length).split('·')) {
    if (/^\s*stor(y|ies)\b/i.test(segment)) {
      for (const [, from, to] of segment.matchAll(/(\d+)(?:\s*[-–]\s*(\d+))?/g)) {
        for (const n of expand(from, to)) owns.add(`S${n}`)
      }
      continue
    }
    for (const [, kind, from, to] of segment.matchAll(/\b([DV])(\d+)(?:\s*[-–]\s*[DV]?(\d+))?/g)) {
      for (const n of expand(from, to)) owns.add(`${kind}${n}`)
    }
  }
  return owns
}

/** The story, decision and verification IDs a spec defines, with its own problems. */
function readSpec(issue, subIssueCount, afkCount) {
  const problems = []
  const map = sections(issue.lines)
  for (const name of SPEC_SECTIONS) {
    if (!map.has(name)) problems.push(`missing section "## ${name}"`)
  }
  if (subIssueCount > 0 && !map.has('Sub-issues')) problems.push('missing section "## Sub-issues"')
  if (afkCount > 1 && !issue.lines.some((line) => /^#{2,4} Shared names\b/.test(line))) {
    problems.push('missing the "Shared names" table that steps share')
  }

  const ids = []
  const define = (id) => {
    if (ids.includes(id)) problems.push(`defines ${id} twice`)
    ids.push(id)
  }
  for (const line of map.get('User stories') ?? []) {
    const story = /^(\d+)\.\s/.exec(line)
    if (story) define(`S${story[1]}`)
  }
  for (const line of map.get('Decisions') ?? []) {
    if (!/^[-*]\s/.test(line)) continue
    const decision = /^[-*]\s+(?:\*\*)?D(\d+)\b/.exec(line)
    if (decision) define(`D${decision[1]}`)
    else problems.push(`decision without a D ID: "${line.slice(2, 60).trim()}"`)
  }
  let owner = false
  for (const line of map.get('Verification') ?? []) {
    if (/^\*\*Owner\b/.test(line)) owner = true
    if (owner || !CHECKBOX.test(line)) continue
    const item = line.replace(CHECKBOX, '')
    const check = /^(?:\*\*)?V(\d+)\b/.exec(item)
    if (check) define(`V${check[1]}`)
    else if (!/\bCloses\b/.test(item)) {
      problems.push(`agent check without a V ID: "${item.slice(0, 60).trim()}"`)
    }
  }
  return { ids, problems }
}

function readSubIssue(issue, defined) {
  const problems = []
  const hitl = sections(issue.lines).has('What the human does')
  const header = issue.lines.find((line) => line.trim() !== '') ?? ''
  if (!/^Part of #\S+/.test(header)) {
    problems.push('first line is not "Part of #<spec> · branch spec/<spec> · Owns: …"')
  }
  if (!hitl && !header.includes('Owns:')) problems.push('header line has no "Owns:"')
  const owns = parseOwns(header)
  for (const id of owns) {
    if (!defined.includes(id)) problems.push(`owns ${id}, which the spec does not define`)
  }

  const map = sections(issue.lines)
  for (const name of hitl ? HITL_SECTIONS : AFK_SECTIONS) {
    if (!map.has(name)) problems.push(`missing section "## ${name}"`)
  }
  if (!hitl && map.has('Acceptance criteria')) {
    const criteria = checkboxes(map.get('Acceptance criteria'))
    if (criteria.length === 0) problems.push('"## Acceptance criteria" has no checkbox')
    for (const criterion of criteria) {
      if (!/\bCheck:\s*\S/.test(criterion)) {
        problems.push(`criterion without "Check:": "${criterion.slice(0, 60)}"`)
      }
    }
  }
  return { hitl, owns, problems }
}

/** Every problem in the draft, as `<issue>: <problem>` lines. */
export function problems(text) {
  const issues = splitIssues(text)
  if (issues.length === 0) return ['draft: no issue opens on a "# <title>" line']
  const [spec, ...subIssues] = issues
  const afkCount = subIssues.filter((issue) => !sections(issue.lines).has('What the human does')).length
  const { ids, problems: specProblems } = readSpec(spec, subIssues.length, afkCount)
  const lines = specProblems.map((problem) => `spec: ${problem}`)

  const owned = new Set()
  subIssues.forEach((issue, index) => {
    const result = readSubIssue(issue, ids)
    for (const id of result.owns) owned.add(id)
    const label = `sub-issue ${index + 1} (${result.hitl ? 'HITL' : 'AFK'}) "${issue.title}"`
    for (const problem of result.problems) lines.push(`${label}: ${problem}`)
  })
  if (subIssues.length > 0) {
    const unowned = ids.filter((id) => !owned.has(id))
    if (unowned.length > 0) lines.push(`spec: no sub-issue owns ${unowned.join(', ')}`)
  }
  return lines
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const path = process.argv[2]
  if (!path) {
    console.error('usage: check-draft.mjs <draft.md>')
    process.exit(2)
  }
  const text = readFileSync(path, 'utf8')
  const found = problems(text)
  if (found.length > 0) {
    for (const line of found) console.log(line)
    process.exit(1)
  }
  console.log(`ok: the spec and ${splitIssues(text).length - 1} sub-issues`)
}

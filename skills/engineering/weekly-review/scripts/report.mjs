#!/usr/bin/env node
// Checks a weekly review's findings and plan, then writes the report and the issues to file.
// usage: report.mjs <run-dir>
//   reads   <run-dir>/findings/*.json and <run-dir>/plan.json, in the shapes SKILL.md gives
//   writes  <run-dir>/report.html, <run-dir>/issue.md and <run-dir>/sub-issues/<id>.md
// exit 1: prints one line per problem and writes nothing.
import { globSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Each lens, with the `extra` labels its findings must carry.
const LENSES = {
  Audit: [],
  Duplication: ['Copy to keep'],
  'Built-ins': ['Use instead'],
  Types: ['Source type'],
  Config: [],
  Organisation: ['Smell'],
  Architecture: ['Strength', 'Dependency category'],
}
const RANKS = ['Must fix', 'Should fix', 'Nice to have']
const FIELDS = ['title', 'what', 'problem', 'fix', 'skip', 'evidence']
const RISKS = [
  'no behaviour change',
  'bug fix',
  'visible UI change',
  'feature removal',
  'rewrite',
  'dependencies',
  'migration',
  'security',
]
/** The risks the owner merges, and only one pull request of each is open at a time. */
const OWNER_MERGES = ['dependencies', 'migration', 'security']
const TRACKS = ['sub-issue', 'ticket', 'leftover', 'declined']

/** What opens a large task's issue, and how long each part may be to be read at a glance. */
const GLANCE = { title: 80, reason: 200, question: 100, done: 160 }
const OPTION_MAX = 160
/** The longest sentence or point in a large task's finding: past it, the issue is a wall of text. */
const POINT_MAX = 300

/** Gives a lens's diagram the classes it marks modules with. */
const styled = (diagram) =>
  `${diagram}\n  classDef deep fill:#0f172a,color:#f8fafc,stroke:#475569,stroke-width:2px\n  classDef leak stroke:#dc2626,stroke-width:2px`

/** A path ending in `/` covers everything under it. */
const samePath = (a, b) =>
  a === b || (a.endsWith('/') && b.startsWith(a)) || (b.endsWith('/') && a.startsWith(b))

/** Adds each pull request's number, who merges it, and the earlier ones it must land after. */
export function schedule(prs) {
  return prs.map((pr, i) => ({
    ...pr,
    n: i + 1,
    ownerMerges: OWNER_MERGES.includes(pr.risk),
    waitsFor: prs.slice(0, i).flatMap((earlier, j) => {
      const sharesFile = pr.files.some((a) => earlier.files.some((b) => samePath(a, b)))
      const sharesSlot = pr.risk === earlier.risk && OWNER_MERGES.includes(pr.risk)
      return sharesFile || sharesSlot ? [j + 1] : []
    }),
  }))
}

export function problems(findings, plan) {
  const found = []
  const ids = new Set()
  for (const f of findings) {
    const name = f.id ?? `"${f.title}"`
    if (!f.id) found.push(`${name}: no id`)
    if (ids.has(f.id)) found.push(`${name}: id used twice`)
    ids.add(f.id)
    if (!(f.lens in LENSES)) {
      found.push(`${name}: lens "${f.lens}" is not a report section; a security finding goes to an advisory`)
      continue
    }
    if (!RANKS.includes(f.rank)) found.push(`${name}: rank "${f.rank}"`)
    for (const key of FIELDS) if (![f[key] ?? ''].flat().join('').trim()) found.push(`${name}: no ${key}`)
    if (!f.where?.length) found.push(`${name}: no where`)
    for (const label of LENSES[f.lens]) if (!f.extra?.[label]) found.push(`${name}: no extra "${label}"`)
    if (f.lens === 'Architecture' && !(f.before && f.after)) found.push(`${name}: no before and after diagrams`)
  }

  for (const key of ['repo', 'date', 'intro']) if (!plan[key]) found.push(`plan: no ${key}`)
  const homes = new Map()
  const place = (list, home) => {
    for (const id of list) {
      if (!ids.has(id)) found.push(`${home}: no finding ${id}`)
      homes.set(id, [...(homes.get(id) ?? []), home])
    }
  }
  plan.prs.forEach((pr, i) => {
    const home = `pull request ${i + 1}`
    place(pr.ids, home)
    if (!pr.title) found.push(`${home}: no title`)
    if (!RISKS.includes(pr.risk)) found.push(`${home}: risk "${pr.risk}"`)
    if (!pr.files?.length) found.push(`${home}: no files`)
    if (!pr.checks?.length) found.push(`${home}: no reviewer checks`)
  })
  for (const item of plan.followUps) {
    const home = `follow-up ${item.ids.join(', ')}`
    place(item.ids, home)
    if (!item.reason) found.push(`${home}: no reason`)
    if (!TRACKS.includes(item.track)) found.push(`${home}: track "${item.track}"`)
    if (item.track === 'ticket' && !item.ticket) found.push(`${home}: no ticket`)
    if (item.track === 'sub-issue') {
      for (const [key, max] of Object.entries(GLANCE)) {
        if (!item[key]) found.push(`${home}: no ${key}`)
        else if (item[key].length > max) found.push(`${home}: ${key} is over ${max} characters`)
      }
      if (item.ids.length !== 1) found.push(`${home}: a sub-issue holds one finding; merge the others into it`)
      const f = findings.find((other) => other.id === item.ids[0]) ?? {}
      for (const key of ['what', 'problem', 'fix', 'skip', 'evidence'])
        if ([f[key] ?? ''].flat().some((point) => point.length > POINT_MAX))
          found.push(`${f.id}: ${key} has a piece over ${POINT_MAX} characters; split it into points`)
      if (item.options?.length !== 2) found.push(`${home}: needs two options, the recommended one first`)
      for (const option of item.options ?? [])
        if (option.length > OPTION_MAX) found.push(`${home}: an option is over ${OPTION_MAX} characters`)
    }
  }
  for (const f of findings) {
    const places = homes.get(f.id) ?? []
    if (f.mergedInto) {
      if (!ids.has(f.mergedInto)) found.push(`${f.id}: merged into ${f.mergedInto}, which does not exist`)
      if (places.length) found.push(`${f.id}: merged into ${f.mergedInto}, and also in ${places.join(' and ')}`)
    } else if (places.length !== 1) {
      found.push(`${f.id}: in ${places.length ? places.join(' and ') : 'no pull request and not a follow-up'}`)
    }
  }
  return found
}

/** One paragraph of issue text. Outside code, a bare `<` starts HTML and the rest vanishes. */
const paragraph = (text) =>
  [text]
    .flat()
    .map((point) => point[0].toUpperCase() + point.slice(1))
    .join(' ')
    .replace(/\s*\n\s*/g, ' ')
    .split(/(`+[^`].*?`+)/)
    .map((part, i) => (i % 2 ? part : part.replaceAll('<', '&lt;')))
    .join('')

/**
 * A finding as issue text. Labelled paragraphs, not a table: GitHub squeezes a table's label column
 * to a few letters beside long text.
 */
export function card(f, findings) {
  const also = findings.filter((other) => other.mergedInto === f.id)
  const checked = f.rechecked ? 'Re-checked by the reviewer' : 'Reported by a subagent, not re-checked'
  const parts = [
    ['What this is', f.what],
    ['Problem', f.problem],
    ['Fix', f.fix],
    ...Object.entries(f.extra ?? {}),
    ['If we skip it', f.skip],
    ...also.map((other) => ['Also reported as', `${other.id}: ${other.title}`]),
    [`Evidence (${checked.toLowerCase()})`, f.evidence],
  ]
  return [
    `**${f.id} · ${f.rank}**`,
    ...parts.flatMap(([label, text]) => ['', `**${label}:** ${paragraph(text)}`]),
    '',
    '**Where:**',
    '',
    ...f.where.map((w) => `- \`${w}\``),
  ].join('\n')
}

/** A lead sentence, then its points as a list. */
const prose = (text) => {
  const [lead, ...points] = [text].flat()
  return [paragraph(lead), '', ...(points.length ? [...points.map((point) => `- ${paragraph(point)}`), ''] : [])]
}

/**
 * One large task, most important first: the decision, why it matters, what changes, then the
 * background. Everything stays visible, so headings carry the order.
 */
export function subIssue(item, findings, plan) {
  const f = findings.find((other) => other.id === item.ids[0])
  const also = findings.filter((other) => other.mergedInto === f.id)
  const diagram = (label, source) => (source ? [`**${label}:**`, '', '```mermaid', styled(source), '```', ''] : [])
  const [recommended, other] = item.options
  const body = [
    item.reason,
    '',
    '## Decision',
    '',
    '> [!IMPORTANT]',
    `> **${item.question}**`,
    '>',
    `> - **Recommended:** ${recommended}`,
    `> - **Or:** ${other}`,
    '',
    '## Problem',
    '',
    ...prose(f.problem),
    ...diagram('Now', f.before),
    '### If we skip it',
    '',
    ...prose(f.skip),
    '## Fix',
    '',
    ...prose(f.fix),
    ...diagram('After', f.after),
    '### Done when',
    '',
    item.done,
    '',
    '## Background',
    '',
    '### What this is',
    '',
    ...prose(f.what),
    '### Where',
    '',
    ...f.where.map((w) => `- \`${w}\``),
    '',
    '### Evidence',
    '',
    ...prose(f.evidence),
    '### Notes',
    '',
    `- **Rank:** ${f.rank}`,
    ...Object.entries(f.extra ?? {}).map(([label, text]) => `- **${label}:** ${paragraph(text)}`),
    ...also.map((twin) => `- **Also reported as:** ${twin.id}, ${paragraph(twin.title)}`),
    `- **Checked:** ${f.rechecked ? 're-checked by the reviewer' : 'reported by a subagent, not re-checked'}. Read on ${plan.date}: check it against today's code before building.`,
    '',
  ].join('\n')
  return { title: item.title, body }
}

/** The parent issue: the run's lasting record, and the way to every pull request and issue it made. */
export function issueBody(findings, plan) {
  const byId = (id) => findings.find((f) => f.id === id)
  const named = (item) => item.ids.map((id) => `**${id}** ${byId(id).title}`).join('; ')
  const prs = schedule(plan.prs)
  const waiting = prs.filter((pr) => pr.waitsFor.length)
  const tracked = (track) => plan.followUps.filter((item) => item.track === track)
  const folded = (item) => [
    '  <details><summary>Details</summary>',
    '',
    ...item.ids.flatMap((id) => [...card(byId(id), findings).split('\n').map((line) => `  ${line}`), '']),
    '  </details>',
  ]
  const section = (heading, lines) => (lines.length ? [`## ${heading}`, '', ...lines, ''] : [])
  return [
    plan.intro,
    '',
    ...(waiting.length
      ? [
          '```mermaid',
          'flowchart LR',
          ...waiting.flatMap((pr) => pr.waitsFor.map((n) => `  p${n}["PR ${n}"] --> p${pr.n}["PR ${pr.n}"]`)),
          '```',
          '',
        ]
      : []),
    ...section(
      'Pull requests',
      prs.map((pr) =>
        [
          `- [ ] ${pr.n} · ${pr.title} (${pr.ids.join(', ')})`,
          pr.waitsFor.length && `after ${pr.waitsFor.join(', ')}`,
          pr.ownerMerges && 'owner merges',
        ]
          .filter(Boolean)
          .join(' · '),
      ),
    ),
    // GitHub shows a referenced issue's title and state, so a line here adds only why it waits.
    ...section('Follow-ups', [
      ...tracked('sub-issue').map((item) => `- SUB-ISSUE-${item.ids[0]} · ${item.ids.join(', ')}. ${item.reason}`),
      ...tracked('ticket').flatMap((item) => [`- ${item.ticket} · ${item.ids.join(', ')}. ${item.reason}`, ...folded(item)]),
    ]),
    ...section(
      'Leftovers',
      tracked('leftover').flatMap((item) => [
        `- [ ] ${named(item)}. ${item.reason}`,
        ...folded(item),
      ]),
    ),
    ...section(
      'Declined',
      tracked('declined').map((item) => `- ${named(item)}. ${item.reason}`),
    ),
  ].join('\n')
}

export function reportHtml(template, findings, plan) {
  const data = { ...plan, prs: schedule(plan.prs),
    findings: findings.map((f) => ({ ...f, before: f.before && styled(f.before), after: f.after && styled(f.after) })), lenses: Object.keys(LENSES), ranks: RANKS }
  // `<` would let a quoted `</script>` end the block early.
  const json = JSON.stringify(data).replaceAll('<', '\\u003c')
  const slot = 'null /* report.mjs fills this in */'
  if (!template.includes(slot)) throw new Error('template.html has no data slot')
  return template.replace(slot, () => json)
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  const dir = process.argv[2]
  if (!dir) {
    console.error('usage: report.mjs <run-dir>')
    process.exit(64)
  }
  const read = (file) => JSON.parse(readFileSync(join(dir, file), 'utf8'))
  const findings = globSync('findings/*.json', { cwd: dir }).sort().flatMap(read)
  const plan = read('plan.json')
  const found = problems(findings, plan)
  if (found.length) {
    found.forEach((p) => console.error(p))
    process.exit(1)
  }
  const template = readFileSync(join(import.meta.dirname, '..', 'template.html'), 'utf8')
  writeFileSync(join(dir, 'report.html'), reportHtml(template, findings, plan))
  writeFileSync(join(dir, 'issue.md'), issueBody(findings, plan))
  // Emptied first: a task the user dropped from the plan must not be filed from an older run.
  rmSync(join(dir, 'sub-issues'), { recursive: true, force: true })
  mkdirSync(join(dir, 'sub-issues'))
  for (const item of plan.followUps.filter((i) => i.track === 'sub-issue')) {
    const { title, body } = subIssue(item, findings, plan)
    writeFileSync(join(dir, 'sub-issues', `${item.ids[0]}.md`), `<!-- title: ${title} -->\n\n${body}`)
  }
  console.log(`${findings.length} findings, ${plan.prs.length} pull requests`)
  console.log(join(dir, 'report.html'))
  console.log(join(dir, 'issue.md'))
  console.log(join(dir, 'sub-issues'))
}

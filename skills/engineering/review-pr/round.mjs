#!/usr/bin/env node
// The GitHub half of a review round: `begin` reads the pull request into the scratchpad, `finish`
// posts what the round found and saves it. SKILL.md says when to call each and what report.json holds.
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { probe } from './probe.mjs'

const HELP = `Usage: node round.mjs begin <PR number> [--repo <dir>] [--check <command>]...
       node round.mjs finish <PR number> [--repo <dir>]

begin   Run it at the pull request's head, checked out. Reads the pull request, probes the range,
        and writes spec.md, args.json and round.json to the scratchpad it prints; in a later round
        tasks.md, tasks.json and summary.md too.
finish  Reads report.json and result.json from the scratchpad, posts the threads, the replies and
        the summary comment, saves the round, and deletes the sandboxes. It posts nothing until
        everything it reads is sound, and a second call never posts a thread or a reply twice.`

const MARKER = '<!-- review-pr:summary -->'
const MARK = { blocker: '🔴', major: '🟠', minor: '🟡', nitpick: '⚪' }
const CAP = { blocker: 5, major: 7, minor: 9 }
const LAST_ROUND = 3
const SECTIONS = { unproven: '❓ Unproven', nitpicks: '⏭️ Nitpicks', killed: '🗑️ Killed', died: '⚓ Died at the Anchor grep', unchecked: '🙈 Unchecked' }
const STATE = { correct: 'fixed', broken: 'broken', open: 'open' }

const read = file => readFileSync(file, 'utf8')
const readJson = file => JSON.parse(read(file))
const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)
const lf = text => (text ?? '').replaceAll('\r\n', '\n')
const now = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z')
// The timeout is for an unattended run: a git or gh that waits on the network or a password prompt never returns.
const run = (cwd, file, args, input) => execFileSync(file, args, { cwd, input, encoding: 'utf8', maxBuffer: 1 << 30, timeout: 120_000, stdio: ['pipe', 'pipe', 'inherit'] })
const git = (repo, ...args) => run(repo, 'git', args).trim()
const api = (repo, path, method, body) => JSON.parse(run(repo, 'gh', ['api', path, ...(method ? ['-X', method, '--input', '-'] : ['--paginate', '--slurp'])], body && JSON.stringify(body)))
const pages = (repo, path) => api(repo, path).flat()
const ticked = text => text.match(/`([\w-]+)`/)?.[1]
const names = (text, id) => text.includes(`\`${id}\``)

const QUERY = `query($owner: String!, $name: String!, $n: Int!, $endCursor: String) {
  viewer { login }
  repository(owner: $owner, name: $name) { pullRequest(number: $n) {
    title body headRefOid baseRefName
    closingIssuesReferences(first: 20) { nodes { number title body subIssues(first: 100) { nodes { number title body } } } }
    reviewThreads(first: 100, after: $endCursor) { pageInfo { hasNextPage endCursor } nodes {
      id isResolved path line originalLine comments(first: 50) { nodes { databaseId url body author { login } } }
    } }
  } }
}`

function paths(repo, pr) {
  const slug = JSON.parse(run(repo, 'gh', ['repo', 'view', '--json', 'nameWithOwner'])).nameWithOwner
  const target = join(slug.replace('/', '-'), String(pr))
  return {
    slug,
    scratch: join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'review-pr', target),
    saved: join(process.env.XDG_DATA_HOME || join(homedir(), '.local/share'), 'review-pr/rounds', target),
  }
}

// The summary comment is the record between rounds: each section's items, as they stand.
export function parseSummary(body) {
  const text = lf(body)
  const items = block => (block ?? '').split(/^(?=- )/m).filter(i => i.startsWith('- ')).map(i => i.slice(2).trimEnd())
  const record = { tasks: items(text.match(/^### .*Tasks \(.*\n([\s\S]*?)(?=^<details>|^<sub>|^### |$(?![\s\S]))/m)?.[1]) }
  for (const [key, name] of Object.entries(SECTIONS)) {
    const at = text.search(new RegExp(`<summary>\\S+ ${name.slice(name.indexOf(' ') + 1)} \\(`))
    record[key] = at < 0 ? [] : items(text.slice(at, text.indexOf('</details>', at)))
  }
  return {
    ...record,
    rounds: Number(text.match(/Reviews \((\d+)/)?.[1] ?? 0),
    commit: text.match(/Last reviewed commit: `?([0-9a-f]{7,40})/)?.[1],
  }
}

export function renderSummary({ record, verdict, score, reason, round, head, minutes }) {
  const done = record.tasks.filter(t => t.startsWith('[x]')).length
  const mark = verdict === 'ended' ? '🛑' : done === record.tasks.length ? '✅' : '☑️'
  const action = verdict === 'ended' ? 'Review ended: a human decides'
    : score === 10 ? 'Merge' : score >= 8 ? 'Merge after small fixes' : score >= 6 ? 'Address feedback first' : score >= 4 ? 'Needs rework' : 'Major rethink needed'
  const list = items => items.map(i => `- ${i}`).join('\n')
  const details = Object.entries(SECTIONS).filter(([key]) => record[key].length)
    .map(([key, name]) => `<details><summary>${name} (${record[key].length})</summary>\n\n${list(record[key])}\n\n</details>`)
  return [
    `${MARKER}\n<!-- review-pr:verdict ${verdict} -->\n## 🔍 Review: ${score}/10 — ${action}`,
    reason,
    `### ${mark} Tasks (${done}/${record.tasks.length} done)`,
    list(record.tasks),
    details.join('\n'),
    `<sub>Reviews (${round}) · Last reviewed commit: ${head.slice(0, 8)} · Took ${minutes}m</sub>`,
  ].filter(Boolean).join('\n\n') + '\n'
}

function begin(repo, pr, checks) {
  const started = now()
  const { slug, scratch } = paths(repo, pr)
  const [owner, name] = slug.split('/')
  const replies = JSON.parse(run(repo, 'gh', ['api', 'graphql', '--paginate', '--slurp', '-f', `query=${QUERY}`, '-f', `owner=${owner}`, '-f', `name=${name}`, '-F', `n=${pr}`]))
  const me = replies[0].data.viewer.login
  const pull = replies[0].data.repository.pullRequest
  const threads = replies.flatMap(r => r.data.repository.pullRequest.reviewThreads.nodes)

  const head = git(repo, 'rev-parse', 'HEAD')
  if (head !== pull.headRefOid) throw new Error(`the checkout is at ${head.slice(0, 8)}, the pull request at ${pull.headRefOid.slice(0, 8)}: run gh pr checkout ${pr} --detach`)
  git(repo, 'fetch', '--quiet', 'origin', pull.baseRefName)
  const mergeBase = git(repo, 'merge-base', 'FETCH_HEAD', 'HEAD')

  const comments = pages(repo, `repos/${slug}/issues/${pr}/comments?per_page=100`)
  const summary = comments.find(c => c.user.login === me && c.body.startsWith(MARKER))
  const last = summary && parseSummary(summary.body)
  if (last && !last.commit) throw new Error('the summary comment names no reviewed commit: a human settles where this round starts')
  const base = last ? git(repo, 'rev-parse', '--verify', `${last.commit}^{commit}`) : mergeBase

  mkdirSync(scratch, { recursive: true })
  for (const file of ['report.json', 'result.json', 'posted.json', 'tasks.md', 'tasks.json', 'summary.md']) rmSync(join(scratch, file), { force: true })
  const { files } = probe({ repo, scratch, base, checks, later: Boolean(last) && existsSync(join(scratch, 'probe.md')) })
  const issue = i => `# Issue ${i.number}: ${i.title}\n\n${lf(i.body)}`
  writeFileSync(join(scratch, 'spec.md'), [`# Pull request: ${pull.title}\n\n${lf(pull.body)}`, ...pull.closingIssuesReferences.nodes.flatMap(i => [i, ...i.subIssues.nodes]).map(issue)].join('\n\n'))

  const round = (last?.rounds ?? 0) + 1
  const args = { repo, scratch, spec: join(scratch, 'spec.md'), files, round }
  const out = [`Round ${round} of #${pr}, ${files.length} files, ${base.slice(0, 8)}..${head.slice(0, 8)}. Scratchpad: ${scratch}`]
  if (last) {
    const tasks = openTasks(last, threads.filter(t => t.comments.nodes[0].author?.login === me))
    writeJson(join(scratch, 'tasks.json'), tasks)
    writeFileSync(join(scratch, 'tasks.md'), `# Task list of round ${round}\n\n${tasks.map(taskText).join('\n\n')}\n`)
    writeFileSync(join(scratch, 'summary.md'), lf(summary.body))
    Object.assign(args, {
      tasks: join(scratch, 'tasks.md'),
      fixRange: `${join(scratch, 'range.diff')}, which is \`git diff ${base}\`; \`git log ${base.slice(0, 8)}..\` says why`,
      report: 'the claim and the replies under each task',
      prior: `Everything ${join(scratch, 'summary.md')} lists is settled, and so is what the pull request body discloses as chosen, unless its text is false now.`,
    })
    out.push(`Tasks: ${tasks.map(t => `${t.id} (${t.claim})`).join(', ') || 'none'}`)
    const said = comments.filter(c => c.updated_at > summary.updated_at && !c.body.startsWith('<!-- '))
    out.push(...said.map(c => `\nComment by ${c.user.login} since the last review:\n${lf(c.body)}`))
  }
  writeJson(join(scratch, 'args.json'), args)
  writeJson(join(scratch, 'round.json'), { repo: slug, target: String(pr), round, head, base, mergeBase, started, checked: checks.length > 0, summaryId: summary?.id ?? null })
  console.log(out.join('\n'))
}

// A task is a thread of ours the summary does not hold as done. A QA run's thread is in no summary yet.
export function openTasks(record, threads) {
  let qa = Math.max(0, ...record.tasks.map(t => Number(t.match(/`qa(\d+)`/)?.[1] ?? 0)))
  return threads.flatMap(({ id: thread, isResolved, path, line, originalLine, comments: { nodes: [first, ...replies] } }) => {
    const item = record.tasks.find(t => new RegExp(`discussion_r${first.databaseId}\\b`).test(t))
    if (item?.startsWith('[x]')) return []
    const heading = lf(first.body).split('\n').find(Boolean) ?? ''
    const severity = Object.keys(MARK).find(s => (item ?? heading).includes(MARK[s]))
    return [{
      id: item ? ticked(item) : (severity && ticked(heading)) || `qa${++qa}`,
      severity: severity ?? 'minor',
      file: path, line: line ?? originalLine,
      title: heading.replace(/[*#]/g, '').trim(),
      claim: isResolved ? 'done' : replies.length ? 'blocked' : 'open',
      thread, comment: first.databaseId, url: first.url,
      body: lf(first.body), replies: replies.map(r => `${r.author?.login}: ${lf(r.body)}`),
    }]
  })
}

const taskText = t => [
  `## \`${t.id}\` · ${t.severity} · ${t.file}:${t.line}`,
  `${t.url}\nThe implementer claims: ${t.claim}`,
  t.body,
  ...t.replies.map(r => `Reply by ${r}`),
].join('\n\n')

// GitHub refuses a whole review for one comment on a line outside the diff.
function anchorLines(repo, mergeBase) {
  const lines = {}
  let file
  for (const l of git(repo, '-c', 'core.quotePath=false', 'diff', '--no-ext-diff', '--no-color', '--src-prefix=a/', '--dst-prefix=b/', mergeBase, 'HEAD').split('\n')) {
    if (l.startsWith('+++ ')) file = l.slice(6)
    const hunk = l.match(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/)
    if (hunk) (lines[file] ??= []).push([Number(hunk[1]), Number(hunk[1]) + Number(hunk[2] ?? 1) - 1])
  }
  return ({ file: f, line }) => {
    const near = (lines[f] ?? []).filter(([from, to]) => to >= from).map(([from, to]) => Math.min(Math.max(line, from), to))
    return near.sort((x, y) => Math.abs(x - line) - Math.abs(y - line))[0]
  }
}

function finish(repo, pr) {
  const { slug, scratch, saved } = paths(repo, pr)
  const at = file => join(scratch, file)
  const state = readJson(at('round.json'))
  const result = readJson(at('result.json'))
  const report = readJson(at('report.json'))
  const { score, reason, tasks: fresh = [], replies = {}, declined = [], titles = {}, settled = [] } = report
  const worked = existsSync(at('tasks.json')) ? readJson(at('tasks.json')) : []
  const record = parseSummary(existsSync(at('summary.md')) ? read(at('summary.md')) : '')
  const wrong = []

  for (const text of settled) {
    const holds = Object.keys(SECTIONS).filter(key => record[key].some(i => i.includes(text)))
    if (!holds.length) wrong.push(`settled names nothing in the summary: ${text}`)
    for (const key of holds) record[key] = record[key].filter(i => !i.includes(text))
  }
  for (const key of Object.keys(SECTIONS)) for (const item of report[key] ?? []) if (!record[key].includes(item)) record[key].push(item)

  const line = (t, box, status, url) => `[${box}] ${MARK[t.severity]} \`${t.id}\` · \`${t.file}:${t.line}\` · ${t.title} · ${status} · [thread](${url})`
  const owed = []
  for (const t of worked) {
    const verified = result.tasks?.find(r => r.id === t.id)?.status
    if (!verified && !declined.includes(t.id)) { wrong.push(`result.json has no status for the task ${t.id}`); continue }
    const status = declined.includes(t.id) ? 'declined' : STATE[verified]
    const box = ['fixed', 'declined'].includes(status) ? 'x' : ' '
    if (box === ' ') replies[t.id] ? owed.push(t) : wrong.push(`replies needs ${t.id}: what is still wrong, for its thread`)
    const i = record.tasks.findIndex(x => x.includes(`discussion_r${t.comment}`))
    if (i < 0) record.tasks.push(line({ ...t, title: titles[t.id] ?? t.title }, box, status, t.url))
    else record.tasks[i] = record.tasks[i].replace(/^\[.\]/, `[${box}]`).replace(/ · (open|fixed|declined|broken) · (?!.* · (open|fixed|declined|broken) · )/, ` · ${status} · `)
  }

  const anchor = fresh.length ? anchorLines(repo, state.mergeBase) : null
  for (const t of fresh) {
    for (const key of ['id', 'severity', 'file', 'line', 'title', 'body']) if (!t[key]) wrong.push(`task ${t.id ?? '?'} lacks ${key}`)
    if (!MARK[t.severity]) wrong.push(`task ${t.id}: severity is one of ${Object.keys(MARK).join(', ')}`)
    if (record.tasks.some(x => ticked(x) === t.id)) wrong.push(`task ${t.id}: an earlier round has that id`)
    if (!anchor(t)) wrong.push(`task ${t.id}: ${t.file} has no line in the pull request's diff to hang a thread on`)
    for (const key of ['unproven', 'nitpicks']) record[key] = record[key].filter(i => ticked(i) !== t.id)
  }

  // Everything the round returned stands somewhere a human can see it.
  const told = JSON.stringify([record, fresh])
  for (const f of [...result.confirmed, ...result.uncertain]) if (!names(told, f.id) && !fresh.some(t => t.id === f.id)) wrong.push(`${f.id} is ${f.verdict} and stands nowhere: make it a task, name it in the one it folds into, or list it`)
  for (const [key, found] of [['nitpicks', result.deferred], ['killed', result.killed]])
    for (const f of found) if (!names(told, f.id) && !fresh.some(t => t.id === f.id)) record[key].push(`\`${f.id}\` · \`${f.file}:${f.line}\` · ${f.title}`)

  const left = [...record.tasks.filter(t => !t.startsWith('[x]')), ...fresh.map(t => MARK[t.severity])]
  const verdict = left.length ? (state.round >= LAST_ROUND ? 'ended' : 'tasks') : record.unproven.length ? 'ended' : 'dry'
  if (!Number.isInteger(score) || score < 0 || score > 10) wrong.push('score is a whole number from 0 to 10')
  if (!reason && score !== 10) wrong.push('reason says what holds the score below 10')
  for (const [severity, cap] of Object.entries(CAP)) if (score > cap && left.some(t => t.includes(MARK[severity]))) wrong.push(`an open ${severity} caps the score at ${cap}`)
  const checks = read(at('checks.md'))
  if (state.checked && !checks.includes('All checks landed.')) wrong.push('the checks are still running: wait for "All checks landed." in checks.md')
  const red = checks.split('\n').filter(l => /^- `.*`: exit (?!0,)/.test(l))
  if (verdict === 'dry' && red.length && !report.checks) wrong.push(`a dry round needs every check at exit 0. Make it a task, or say in "checks" why it does not count: ${red.join('; ')}`)
  if (wrong.length) throw new Error(`nothing was posted:\n- ${wrong.join('\n- ')}`)

  const pull = `repos/${slug}/pulls/${pr}`
  if (JSON.parse(run(repo, 'gh', ['api', pull])).head.sha !== state.head) throw new Error('nothing was posted: the head moved since begin, so this round reviewed an old commit')
  const posted = existsSync(at('posted.json')) ? readJson(at('posted.json')) : { links: {}, replied: [] }
  if (fresh.some(t => !posted.links[t.id])) {
    const comments = fresh.map(t => ({ path: t.file, line: anchor(t), side: 'RIGHT', body: `${MARK[t.severity]} \`${t.id}\` · ${t.severity} · \`${t.file}:${t.line}\`\n\n${t.body}` }))
    const review = api(repo, `${pull}/reviews`, 'POST', { commit_id: state.head, event: 'COMMENT', comments })
    for (const c of pages(repo, `${pull}/reviews/${review.id}/comments?per_page=100`)) posted.links[ticked(c.body)] = c.html_url
    writeJson(at('posted.json'), posted)
  }
  for (const t of fresh) record.tasks.push(line(t, ' ', 'open', posted.links[t.id]))
  for (const t of owed.filter(o => !posted.replied.includes(o.id))) {
    api(repo, `${pull}/comments/${t.comment}/replies`, 'POST', { body: replies[t.id] })
    if (t.claim === 'done') run(repo, 'gh', ['api', 'graphql', '-f', 'query=mutation($id: ID!) { unresolveReviewThread(input: { threadId: $id }) { thread { id } } }', '-f', `id=${t.thread}`])
    posted.replied.push(t.id)
    writeJson(at('posted.json'), posted)
  }

  const ended = now()
  const body = renderSummary({ record, verdict, score, reason, round: state.round, head: state.head, minutes: Math.round((Date.parse(ended) - Date.parse(state.started)) / 60000) })
  const comment = state.summaryId
    ? api(repo, `repos/${slug}/issues/comments/${state.summaryId}`, 'PATCH', { body })
    : api(repo, `repos/${slug}/issues/${pr}/comments`, 'POST', { body })
  // A second call edits this comment rather than posting another.
  writeJson(at('round.json'), { ...state, summaryId: comment.id })

  const folder = join(saved, `round-${state.round}`)
  mkdirSync(folder, { recursive: true })
  const verified = (result.tasks ?? []).map(t => `- \`${t.id}\` · ${t.status}: ${t.why}`).join('\n')
  writeFileSync(join(folder, 'report.md'), [body, verified && `## What the verifier saw\n\n${verified}`, `## Checks\n\n${report.checks ?? ''}\n${checks}`, ...fresh.map(t => `## ${t.id}\n\n${t.body}`)].filter(Boolean).join('\n\n'))
  for (const file of ['result.json', 'args.json']) copyFileSync(at(file), join(folder, file))
  const { mergeBase: _, summaryId: __, checked: ___, ...facts } = state
  writeJson(join(folder, 'round.json'), { ...facts, ended, score, verdict, transcripts: report.transcripts ?? null, ...report.round })
  for (const entry of readdirSync(scratch)) if (entry.startsWith('sandbox-')) rmSync(join(scratch, entry), { recursive: true, force: true })
  console.log(`${verdict}, ${score}/10, ${left.length} open. ${comment.html_url}\nSaved to ${folder}`)
}

// An installed skill's folder is a symlink, which Node resolves in import.meta.url but not in argv.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values, positionals: [call, pr] } = parseArgs({ allowPositionals: true, options: { repo: { type: 'string', default: '.' }, check: { type: 'string', multiple: true }, help: { type: 'boolean' } } })
  const repo = resolve(values.repo)
  try {
    if (values.help || !['begin', 'finish'].includes(call) || !/^\d+$/.test(pr ?? '')) console.log(HELP)
    else if (call === 'begin') begin(repo, pr, values.check ?? [])
    else finish(repo, pr)
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}

#!/usr/bin/env node
// Waits for planned pull requests, and merges one that passes every check.
// usage: prs.mjs wait <owner/repo> <number>...
//   Returns once no agent works on one of them, or one is merged or closed.
//   exit 0: prints each such pull request.   5: still working after 55 minutes; run it again.
// usage: prs.mjs land <owner/repo> <number> [--owner-approved]
//   Waits for CI, then squash-merges the head it checked.
//   exit 0: merged.   2: a check failed.   3: needs the owner's yes, which --owner-approved records.
//        5: CI still running after 45 minutes.
import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { basename } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

// Anyone can comment on a public pull request, so a marker counts only from someone with access.
const TRUSTED = ['OWNER', 'MEMBER', 'COLLABORATOR']
const LOCKFILES = ['pnpm-lock.yaml', 'package-lock.json', 'yarn.lock', 'bun.lock', 'Cargo.lock', 'go.sum', 'uv.lock', 'poetry.lock', 'composer.lock', 'Gemfile.lock']
const PASSED = ['SUCCESS', 'NEUTRAL']

/** The newest run of each check: GitHub lists a re-run beside the run it replaces. */
function latestChecks(rollup) {
  const latest = new Map()
  for (const check of rollup) {
    const key = `${check.workflowName ?? ''}/${check.name ?? check.context}`
    if (!latest.has(key) || (check.startedAt ?? '') >= (latest.get(key).startedAt ?? '')) latest.set(key, check)
  }
  return [...latest.values()].map((check) => ({
    name: check.name ?? check.context,
    result: check.context
      ? ['PENDING', 'EXPECTED'].includes(check.state) ? 'PENDING' : check.state
      : check.status === 'COMPLETED' ? check.conclusion : 'PENDING',
  }))
}

export const ciPending = (pr) => latestChecks(pr.statusCheckRollup).some((c) => c.result === 'PENDING')

/**
 * @param pr what `gh pr view --json` gives, with every changed path in `paths`
 * @param baseChanged the paths the base branch changed since the pull request left it
 * @returns what stops the merge (`failures`), and what only the owner may wave through (`ownerCalls`)
 */
export function gate(pr, baseChanged) {
  const failures = []
  const ownerCalls = []
  const marker = (name) =>
    pr.comments.filter((c) => TRUSTED.includes(c.authorAssociation) && c.body.includes(`<!-- ${name} -->`)).at(-1)?.body
  const onHead = (body, label) => {
    const sha = new RegExp(`${label} commit: ([0-9a-f]{7,40})`).exec(body)?.[1]
    return Boolean(sha) && pr.headRefOid.startsWith(sha)
  }

  if (pr.state !== 'OPEN') failures.push(`it is ${pr.state}`)
  if (pr.isDraft) failures.push('it is a draft')
  if (pr.mergeable === 'CONFLICTING') failures.push('it conflicts with its base')

  const review = marker('review-pr:summary')
  if (!review) ownerCalls.push('no agent reviewed it')
  else if (!review.includes('<!-- review-pr:verdict dry -->')) failures.push('its review is not dry')
  else if (!onHead(review, 'Last reviewed')) failures.push('its review is of an older commit')

  const qa = marker('verify-pr:report')
  const qaSteps = /^## QA steps$([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(pr.body)?.[1] ?? ''
  if (!qa) {
    if (/^- \[[ x]\]/m.test(qaSteps)) ownerCalls.push('nobody ran its QA steps')
  } else if (!qa.includes('<!-- verify-pr:verdict pass -->')) failures.push('its QA did not pass')
  else if (!onHead(qa, 'Last verified')) failures.push('its QA ran on an older commit')
  else {
    // /verify-pr counts a blocked scenario as no failure, since it expects a human to merge.
    const blocked = qa.match(/^- 🚧.*$/gm) ?? []
    ownerCalls.push(...blocked.map((line) => `QA blocked: ${line.slice(5, 240)}`))
  }

  const checks = latestChecks(pr.statusCheckRollup)
  for (const c of checks)
    if (!PASSED.includes(c.result) && c.result !== 'SKIPPED') failures.push(`CI ${c.name}: ${c.result}`)
  // Also the moment after a draft turns ready, when CI has not registered yet.
  if (!checks.some((c) => PASSED.includes(c.result))) ownerCalls.push('no CI check passed on it: none ran')

  // CI ran against the base of its own start, so a later change to the same file was never tested with it.
  const overlap = pr.paths.filter((path) => baseChanged.includes(path))
  if (overlap.length) failures.push(`${pr.baseRefName} changed the same files since: ${overlap.join(', ')}`)

  if (pr.paths.some((path) => LOCKFILES.includes(basename(path)))) ownerCalls.push('it changes dependencies')
  if (pr.paths.some((path) => /(^|\/)migrations?\//.test(path))) ownerCalls.push('it holds a database migration')
  return { failures, ownerCalls }
}

/** No agent holds it: every `agent:*` label but the one that hands it back names work under way. */
export const settled = (pr) =>
  pr.state !== 'OPEN' || !pr.labels.some(({ name }) => name.startsWith('agent:') && name !== 'agent:handed-back')

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
const view = (repo, n, fields) => JSON.parse(gh('pr', 'view', n, '-R', repo, '--json', fields))
const lines = (text) => text.split('\n').filter(Boolean)

async function wait(repo, numbers) {
  const deadline = Date.now() + 55 * 60_000
  let before = new Set()
  while (Date.now() < deadline) {
    const now = new Map()
    for (const n of numbers) {
      try {
        const pr = view(repo, n, 'state,isDraft,labels')
        if (settled(pr)) now.set(n, `#${n} ${pr.state}${pr.isDraft ? ' draft' : ''} ${pr.labels.map((l) => l.name).join(' ')}`)
      } catch {
        // A failed API call says nothing about the pull request: poll again.
      }
    }
    // Twice in a row, because a hand-off between agents leaves a moment with no label.
    const done = [...now].filter(([n]) => before.has(n))
    if (done.length) {
      done.forEach(([, line]) => console.log(line))
      return 0
    }
    before = new Set(now.keys())
    await sleep(20_000)
  }
  console.log(`still working: ${numbers.join(', ')}`)
  return 5
}

async function land(repo, n, ownerApproved) {
  const load = () =>
    view(repo, n, 'state,isDraft,mergeable,body,comments,headRefOid,baseRefName,statusCheckRollup')
  const deadline = Date.now() + 45 * 60_000
  let pr = load()
  while (pr.state === 'OPEN' && ciPending(pr)) {
    if (Date.now() > deadline) {
      console.log(`#${n}: CI still running`)
      return 5
    }
    await sleep(20_000)
    pr = load()
  }
  pr.paths = lines(gh('api', '--paginate', `repos/${repo}/pulls/${n}/files?per_page=100`, '--jq', '.[].filename'))
  const baseChanged = lines(
    gh('api', `repos/${repo}/compare/${pr.headRefOid}...${encodeURIComponent(pr.baseRefName)}`, '--jq', '.files[].filename'),
  )
  const { failures, ownerCalls } = gate(pr, baseChanged)
  failures.forEach((f) => console.log(`#${n} FAILED: ${f}`))
  ownerCalls.forEach((c) => console.log(`#${n} OWNER: ${c}`))
  if (failures.length) return 2
  if (ownerCalls.length && !ownerApproved) return 3
  gh('pr', 'merge', n, '-R', repo, '--squash', '--delete-branch', '--match-head-commit', pr.headRefOid)
  const merged = view(repo, n, 'state,mergeCommit')
  console.log(`#${n} ${merged.state} ${merged.mergeCommit?.oid ?? ''}`)
  return merged.state === 'MERGED' ? 0 : 2
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  const [command, repo, ...rest] = process.argv.slice(2)
  const numbers = rest.filter((arg) => /^\d+$/.test(arg))
  if (command === 'wait' && numbers.length) process.exitCode = await wait(repo, numbers)
  else if (command === 'land' && numbers.length === 1)
    process.exitCode = await land(repo, numbers[0], rest.includes('--owner-approved'))
  else {
    console.error('usage: prs.mjs wait <owner/repo> <number>... | land <owner/repo> <number> [--owner-approved]')
    process.exitCode = 64
  }
}

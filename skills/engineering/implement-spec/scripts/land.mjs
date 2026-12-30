#!/usr/bin/env node
// Lands one verified sub-issue on the spec branch as one commit, and pushes it.
// usage: land.mjs <run folder> <sub-issue number> <branch>     from the spec branch's worktree
//   reads  report-<i>.md `status` and `tests`, verdict-<i>.md `verdict`, `tree` and `locked_changed`, all front
//          matter, gate-<tree>.json as gate.mjs wrote it, and body-<i>.txt, the commit's body
//   writes land-<i>.log, what git and the repository's hooks printed
// exit 0: landed. exit 1: refused, prints why, and the spec branch is as it was. exit 2: bad usage.
import { spawnSync } from 'node:child_process'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const LABELS = ['Decisions:', 'Deviations from the spec:', 'Failed approaches:']
const INSTALLS = {
  'pnpm-lock.yaml': ['pnpm', 'install', '--frozen-lockfile'],
  'package-lock.json': ['npm', 'ci'],
  'yarn.lock': ['yarn', 'install', '--immutable'],
  'bun.lock': ['bun', 'install', '--frozen-lockfile'],
}

const [folder, issue, branch] = process.argv.slice(2)
if (!folder || !/^\d+$/.test(issue ?? '') || !branch) {
  console.error('usage: land.mjs <run folder> <sub-issue number> <branch>')
  process.exit(2)
}
const log = join(folder, `land-${issue}.log`)
writeFileSync(log, '')

class Refused extends Error {}
const refuse = (why) => {
  throw new Refused(why)
}
const attempt = (command, ...args) => {
  const { status, stdout, stderr, error } = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 28 })
  const output = `${stdout ?? ''}${stderr ?? ''}${error?.message ?? ''}`.trim()
  appendFileSync(log, `$ ${command} ${args.join(' ').slice(0, 200)}\n${output}\n\n`)
  return { ok: status === 0, out: (stdout ?? '').trim(), output }
}
const run = (command, ...args) => {
  const { ok, out, output } = attempt(command, ...args)
  return ok ? out : refuse(`${command} ${args[0]}: ${output.slice(-600)}`)
}
const git = (...args) => run('git', ...args)
const read = (name) => {
  try {
    return readFileSync(join(folder, name), 'utf8')
  } catch {
    return refuse(`no ${name} in ${folder}`)
  }
}

/** `key: value` lines. Agents write a list as `[a, b]` or as `- a` lines under its key. */
function frontMatter(name) {
  const fields = {}
  let key
  for (const line of (/^---\n([\s\S]*?)\n---/.exec(read(name))?.[1] ?? '').split('\n')) {
    const [, field, value] = /^(\w+):\s*(.*?)\s*$/.exec(line) ?? []
    const item = /^\s*- (.*?)\s*$/.exec(line)?.[1]
    if (field) fields[(key = field)] = /^\[.*\]$/.test(value) ? value.slice(1, -1).split(/\s*,\s*/).filter(Boolean) : value
    else if (item) fields[key] = [...(fields[key] || []), item]
  }
  return fields
}

function isGreen(tree) {
  try {
    return JSON.parse(readFileSync(join(folder, `gate-${tree}.json`), 'utf8')).exits.every((exit) => exit === 0)
  } catch {
    return false
  }
}

/** The acceptance tests of every sub-issue that landed on this spec branch, as their commits list them. */
function lockedPaths() {
  const base = JSON.parse(run('gh', 'repo', 'view', '--json', 'defaultBranchRef')).defaultBranchRef.name
  const messages = git('log', `origin/${base}..HEAD`, '--format=%B')
  const lists = messages.matchAll(/^Locked tests:\n((?:- .*\n?)+)/gm)
  return [...new Set([...lists].flatMap(([, list]) => list.trim().split('\n').map((l) => l.slice(2))))]
}

function land() {
  const spec = git('branch', '--show-current')
  if (!/^spec\/\d+$/.test(spec)) refuse(`run it from the spec branch's worktree, not from ${spec || 'a detached HEAD'}`)
  if (git('status', '--porcelain')) refuse('the worktree has uncommitted changes, or another landing is running')
  git('fetch', '--quiet', 'origin')
  if (Number(git('rev-list', '--count', `HEAD..origin/${spec}`))) refuse(`${spec} is behind origin/${spec}`)

  const { status, tests } = frontMatter(`report-${issue}.md`)
  if (status !== 'done') refuse(`report-${issue}.md says ${status || 'no status'}, not done`)
  if (!Array.isArray(tests)) refuse(`report-${issue}.md names no \`tests\` list`)
  const { verdict, tree, locked_changed: allowed = [] } = frontMatter(`verdict-${issue}.md`)
  if (verdict !== 'pass') refuse(`verdict-${issue}.md says ${verdict || 'no verdict'}, not pass`)
  if (tree !== git('rev-parse', `${branch}^{tree}`)) refuse(`${branch} changed since its verdict`)
  if (!isGreen(tree)) refuse(`no steady green gate for the tree of ${branch}: see gate-${tree}.json, or run gate.mjs on it`)
  const absent = tests.filter((path) => !attempt('git', 'cat-file', '-e', `${branch}:${path}`).ok)
  if (absent.length) refuse(`report-${issue}.md names tests that ${branch} lacks: ${absent.join(', ')}`)
  const locked = lockedPaths()
  const touched = locked.length ? git('diff', '--name-only', '--no-renames', `${spec}...${branch}`, '--', ...locked) : ''
  const unasked = touched.split('\n').filter((path) => path && !allowed.includes(path))
  if (unasked.length) refuse(`changes locked tests that the verdict does not allow: ${unasked.join(', ')}`)

  const { title, url } = JSON.parse(run('gh', 'issue', 'view', issue, '--json', 'title,url'))
  const body = read(`body-${issue}.txt`).trim()
  const missing = LABELS.filter((label) => !body.includes(`\n${label}`))
  if (missing.length) refuse(`body-${issue}.txt lacks ${missing.join(', ')}`)
  const message = join(folder, `commit-${issue}.txt`)
  const parts = [
    title,
    // Commit linters cap a line at 100.
    body.replace(/(?!.{1,100}$)(.{1,100})\s/gm, '$1\n'),
    // `/review-pr` reads these paths to spot an edited locked test.
    ['Locked tests:', ...(tests.length ? tests.map((path) => `- ${path}`) : ['none'])].join('\n'),
    `Closes ${url.split('/').slice(3, 5).join('/')}#${issue}`,
  ]
  writeFileSync(message, `${parts.join('\n\n')}\n`)

  try {
    if (!attempt('git', 'merge', '--squash', '--quiet', branch).ok)
      refuse(`conflicts with what landed since: ${git('diff', '--name-only', '--diff-filter=U').replaceAll('\n', ', ') || `see ${log}`}`)
    const staged = git('diff', '--cached', '--name-only').split('\n')
    if (!staged[0]) refuse(`${branch} changes nothing on ${spec}`)
    for (const [lockfile, install] of Object.entries(INSTALLS)) if (staged.includes(lockfile)) run(...install)

    // The full checks passed on this exact tree, so the hook's would only repeat them.
    const checked = isGreen(git('write-tree'))
    if (checked) git('hook', 'run', '--ignore-missing', 'commit-msg', '--', message)
    git('commit', '--quiet', '-F', message, ...(checked ? ['--no-verify'] : []))
    if (!attempt('git', 'push', '--quiet', 'origin', spec).ok) refuse(`landed here, but not pushed. Run: git push origin ${spec}`)
    return `landed ${git('rev-parse', '--short', 'HEAD')} ${title} (${checked ? "the gate's own tree, so no check ran twice" : 'hooks passed'})`
  } catch (error) {
    // Only what this landing staged: the worktree was clean when it began.
    git('reset', '--hard', '--quiet', 'HEAD')
    throw error
  }
}

try {
  console.log(land())
} catch (error) {
  if (!(error instanceof Refused)) throw error
  console.log(`refused: ${error.message}\nlog: ${log}`)
  process.exitCode = 1
}

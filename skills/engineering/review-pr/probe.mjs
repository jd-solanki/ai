#!/usr/bin/env node
// The facts of a review round that commands settle, written once so no agent re-derives them.
// SKILL.md's Step 1 says what the carrier adds by judgement.
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { appendFileSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const HELP = `Usage: node probe.mjs --repo <dir> --scratch <dir> --base <commit> [--check <command>]... [--later]
       node probe.mjs --repo <dir> --scratch <dir> --sandbox <label>

  --repo <dir>       The working tree under review.
  --scratch <dir>    The round's scratchpad.
  --base <commit>    Where the range starts: the merge-base, or for a later round the last
                     review's commit. The range ends at the working tree, uncommitted work included.
  --check <command>  A check script to run once, in the repo, in the background. Repeatable.
  --later            A later round: append its section to probe.md, and leave the rendered-surface
                     and dependents facts as the first round settled them.
  --sandbox <label>  Build <scratch>/sandbox-<label> afresh: the working tree's source, installed
                     from the package store. Prints its path.
  --self-test        Check the probe on a throwaway repository.

Writes range.diff and probe.md, deletes every sandbox-* folder, and returns at once. The checks
run one after another, after an install when the repo has no node_modules; each one appends its
exit code and time to checks.md as it lands, and its output goes to logs/.`

// package manager: [install in the repo, install in a sandbox from the package store]
const INSTALL = {
  pnpm: ['pnpm install --frozen-lockfile', 'pnpm install --offline --frozen-lockfile'],
  npm: ['npm ci', 'npm ci --offline'],
  yarn: ['yarn install --immutable', 'yarn install --immutable'],
  bun: ['bun install --frozen-lockfile', 'bun install --frozen-lockfile'],
}
const LOCKFILES = { 'pnpm-lock.yaml': 'pnpm', 'package-lock.json': 'npm', 'yarn.lock': 'yarn', 'bun.lock': 'bun', 'bun.lockb': 'bun' }
const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']
const RENDERED = /\.(vue|css)$|(^|\/)(components|pages)\//
const ALL_LANDED = 'All checks landed.'

const git = (repo, ...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 1 << 30 })
const lines = text => text.split('\n').filter(Boolean)
const json = text => { try { return JSON.parse(text) } catch { return {} } }

function packageManager(repo) {
  if (!existsSync(join(repo, 'package.json'))) return null
  const named = json(readFileSync(join(repo, 'package.json'), 'utf8')).packageManager?.split('@')[0]
  if (INSTALL[named]) return named
  const lockfile = Object.keys(LOCKFILES).find(f => existsSync(join(repo, f)))
  return lockfile ? LOCKFILES[lockfile] : 'npm'
}

function bumpedDependencies(repo, base, files) {
  const names = new Set()
  for (const file of files.filter(f => /(^|\/)package\.json$/.test(f))) {
    let before = {}
    try { before = json(git(repo, 'show', `${base}:${file}`)) } catch { /* new in the range */ }
    const after = existsSync(join(repo, file)) ? json(readFileSync(join(repo, file), 'utf8')) : {}
    for (const field of DEPENDENCY_FIELDS) {
      const was = before[field] ?? {}, now = after[field] ?? {}
      for (const name of new Set([...Object.keys(was), ...Object.keys(now)])) if (was[name] !== now[name]) names.add(name)
    }
  }
  // shortcut: reads catalog entries off the diff's lines, not a YAML parse; enough for one name per line.
  if (files.includes('pnpm-workspace.yaml')) {
    for (const line of lines(git(repo, 'diff', base, '--', 'pnpm-workspace.yaml'))) {
      const m = line.match(/^[+-]\s+['"]?(@?[\w.-]+(?:\/[\w.-]+)?)['"]?:\s*['"]?[\^~<>=]*\d/)
      if (m) names.add(m[1])
    }
  }
  return [...names].sort((x, y) => x.localeCompare(y))
}

function importers(repo, name) {
  const specifiers = [`'${name}'`, `'${name}/`, `"${name}"`, `"${name}/`].flatMap(s => ['-e', s])
  try {
    return lines(git(repo, 'grep', '--untracked', '-l', '-F', ...specifiers, '--', '.', ':!*package.json', ':!*lock*', ':!pnpm-workspace.yaml'))
  } catch { return [] }
}

// Copies the source alone: a copied node_modules costs its full size per sandbox, and seven of them
// once filled 5 GB. In Node, because macOS's rsync refuses --ignore-missing-args.
function sandbox({ repo, scratch, label }) {
  if (!/^[\w-]+$/.test(label)) throw new Error(`a sandbox label is letters, digits and dashes: ${label}`)
  repo = resolve(repo)
  const dir = join(resolve(scratch), `sandbox-${label}`)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  for (const file of git(repo, 'ls-files', '-coz', '--exclude-standard').split('\0').filter(Boolean)) {
    // A tracked file the working tree deleted is still listed, and a submodule is listed as a folder.
    const from = join(repo, file), to = join(dir, file)
    const stat = lstatSync(from, { throwIfNoEntry: false })
    if (!stat || stat.isDirectory()) continue
    mkdirSync(dirname(to), { recursive: true })
    if (stat.isSymbolicLink()) symlinkSync(readlinkSync(from), to)
    else copyFileSync(from, to)
  }
  const pm = packageManager(repo)
  if (pm) {
    const { status, stdout, stderr } = spawnSync(INSTALL[pm][1], { cwd: dir, shell: true, encoding: 'utf8', maxBuffer: 1 << 30 })
    if (status !== 0) throw new Error(`the source is at ${dir}, but \`${INSTALL[pm][1]}\` failed there:\n${`${stdout}${stderr}`.split('\n').slice(-30).join('\n').trim()}`)
  }
  return dir
}

const sandboxRecipe = (repo, scratch) => `Each agent builds its own, never a shared one:

    node ${fileURLToPath(import.meta.url)} --repo ${repo} --scratch ${scratch} --sandbox <its label>`

export function probe({ repo, scratch, base, checks = [], later = false }) {
  repo = resolve(repo)
  scratch = resolve(scratch)
  mkdirSync(join(scratch, 'logs'), { recursive: true })
  for (const entry of readdirSync(scratch)) if (entry.startsWith('sandbox-')) rmSync(join(scratch, entry), { recursive: true, force: true })

  const head = git(repo, 'rev-parse', 'HEAD').trim()
  const untracked = lines(git(repo, 'ls-files', '--others', '--exclude-standard'))
  const files = [...new Set([...lines(git(repo, 'diff', '--name-only', base)), ...untracked])].sort((x, y) => x.localeCompare(y))
  writeFileSync(join(scratch, 'range.diff'), git(repo, 'diff', base))
  const pm = packageManager(repo)

  const range = [
    `- Repo: ${repo}`,
    `- Head: ${head}`,
    `- Range: \`git diff ${base}\`, at ${scratch}/range.diff, plus the untracked files below.`,
    '',
    '```text',
    git(repo, 'diff', '--stat', base).trimEnd() || '(no tracked change)',
    '```',
    '',
    `Status: ${lines(git(repo, 'status', '--short')).map(l => `\`${l.trim()}\``).join(', ') || 'clean'}`,
    `Untracked: ${untracked.join(', ') || 'none'}`,
    '',
    '### Files in the range',
    '',
    ...files.map(f => `- ${f}`),
  ]
  const checkLine = checks.length
    ? `The one run of the checks, in the repo: results land in ${scratch}/checks.md as each finishes, ending with "${ALL_LANDED}" Read them there; do not run them again.`
    : 'No check was started.'

  if (later) {
    appendFileSync(join(scratch, 'probe.md'), `\n## Later round, ${new Date().toISOString()}\n\n${range.join('\n')}\n\n${checkLine}\n\nSandboxes deleted; the recipe stands.\n`)
  } else {
    const rendered = files.filter(f => RENDERED.test(f))
    const bumped = bumpedDependencies(repo, base, files)
    writeFileSync(join(scratch, 'probe.md'), [
      '# Probe',
      '',
      ...range,
      '',
      '## Checks',
      '',
      checkLine,
      '',
      '## Sandbox recipe',
      '',
      sandboxRecipe(repo, scratch),
      '',
      '## Rendered surfaces',
      '',
      rendered.length
        ? `Hit: ${rendered.join(', ')}. The review has a Rendered surface dimension. Settled.`
        : 'No hit. The review has no Rendered surface dimension. Settled.',
      '',
      '## Dependents',
      '',
      ...(bumped.length
        ? bumped.map(name => `- \`${name}\` is imported by: ${importers(repo, name).join(', ') || 'no file'}`)
        : ['The range bumps no dependency.']),
      '',
    ].join('\n'))
  }

  writeFileSync(join(scratch, 'checks.md'), `# Checks\n\nStarted ${new Date().toISOString()}, in ${repo}.\n\n`)
  if (checks.length) {
    const install = pm && !existsSync(join(repo, 'node_modules')) ? INSTALL[pm][0] : null
    const job = JSON.stringify({ repo, scratch, commands: [...(install ? [install] : []), ...checks] })
    spawn(process.execPath, [fileURLToPath(import.meta.url), '--run-checks', job], { detached: true, stdio: 'ignore' }).unref()
  }
  return { head, files }
}

function runChecks({ repo, scratch, commands }) {
  const report = join(scratch, 'checks.md')
  commands.forEach((command, i) => {
    const log = join(scratch, 'logs', `check-${i + 1}.log`)
    const fd = openSync(log, 'w')
    const started = Date.now()
    const { status, signal } = spawnSync(command, { cwd: repo, shell: true, stdio: ['ignore', fd, fd] })
    const seconds = Math.round((Date.now() - started) / 1000)
    const exit = status ?? `killed by ${signal}`
    const output = status === 0 ? '' : readFileSync(log, 'utf8').split('\n').slice(-30).join('\n').trimEnd()
    const tail = output && `\n\n\`\`\`text\n${output}\n\`\`\``
    appendFileSync(report, `- \`${command}\`: exit ${exit}, ${seconds}s, log ${log}${tail}\n`)
  })
  appendFileSync(report, `\n${ALL_LANDED}\n`)
}

async function selfTest() {
  const dir = mkdtempSync(join(tmpdir(), 'review-pr-probe-self-test-'))
  const repo = join(dir, 'repo'), scratch = join(dir, 'scratch')
  const write = (file, text) => { mkdirSync(join(repo, file, '..'), { recursive: true }); writeFileSync(join(repo, file), text) }
  const assert = (ok, what) => { if (!ok) throw new Error(`self-test failed: ${what} (left in ${dir})`) }
  try {
    mkdirSync(join(repo, 'node_modules'), { recursive: true })
    write('.gitignore', 'node_modules\n')
    write('package.json', JSON.stringify({ packageManager: 'pnpm@10.0.0', dependencies: { left: '1.0.0', kept: '1.0.0' } }))
    write('pnpm-lock.yaml', '')
    write('pnpm-workspace.yaml', 'catalog:\n  cat-dep: 1.0.0\n')
    write('src/a.js', "import left from 'left'\n")
    write('src/pad.js', "import pad from 'left-pad'\n")
    git(repo, 'init', '-q')
    git(repo, 'add', '-A')
    git(repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'base')
    const base = git(repo, 'rev-parse', 'HEAD').trim()
    write('package.json', JSON.stringify({ packageManager: 'pnpm@10.0.0', dependencies: { left: '2.0.0', kept: '1.0.0' } }))
    write('pnpm-workspace.yaml', 'catalog:\n  cat-dep: 2.0.0\n')
    write('src/b.js', 'import sub from "cat-dep/sub"\n')
    write('app/components/Button.vue', '<template />\n')
    mkdirSync(join(scratch, 'sandbox-old'), { recursive: true })

    probe({ repo, scratch, base, checks: ['node -e "process.exit(3)"', 'node -e "console.log(1)"'] })
    const md = readFileSync(join(scratch, 'probe.md'), 'utf8')
    assert(!existsSync(join(scratch, 'sandbox-old')), 'an old sandbox survives')
    assert(md.includes('- app/components/Button.vue'), 'an untracked file is missing from the range')
    assert(md.includes('Hit: app/components/Button.vue'), 'a rendered surface is missed')
    assert(md.includes('`left` is imported by: src/a.js\n'), 'a package.json bump has the wrong importers')
    assert(md.includes('`cat-dep` is imported by: src/b.js'), 'a catalog bump is missed')
    assert(!md.includes('`kept`'), 'an unchanged dependency counts as bumped')
    rmSync(join(repo, 'package.json'))
    symlinkSync('app/components', join(repo, 'link'))
    const box = sandbox({ repo, scratch, label: 'x-1' })
    assert(readFileSync(join(box, 'src/b.js'), 'utf8').includes('cat-dep'), 'a sandbox misses an untracked file')
    assert(readlinkSync(join(box, 'link')) === 'app/components', 'a sandbox link leads out of it')
    assert(!existsSync(join(box, 'package.json')) && !existsSync(join(box, 'node_modules')), 'a sandbox holds a deleted or an ignored file')
    assert(readFileSync(join(scratch, 'range.diff'), 'utf8').includes('2.0.0'), 'range.diff misses the change')

    const checks = join(scratch, 'checks.md')
    for (let i = 0; i < 100 && !readFileSync(checks, 'utf8').includes(ALL_LANDED); i++) await new Promise(r => setTimeout(r, 100))
    const landed = readFileSync(checks, 'utf8')
    assert(landed.includes(ALL_LANDED), 'the checks never landed')
    assert(landed.includes('exit 3') && landed.includes('exit 0'), 'a check result is missing')
    assert(!landed.includes('pnpm install --frozen-lockfile'), 'it installs where node_modules exists')

    probe({ repo, scratch, base: git(repo, 'rev-parse', 'HEAD').trim(), later: true })
    const again = readFileSync(join(scratch, 'probe.md'), 'utf8')
    assert(again.startsWith(md) && again.includes('## Later round'), 'a later round rewrites the first probe')
    rmSync(dir, { recursive: true, force: true })
    console.log('self-test passed')
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}

// An installed skill's folder is a symlink, which Node resolves in import.meta.url but not in argv.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--run-checks') runChecks(JSON.parse(process.argv[3]))
  else {
    const { values: a } = parseArgs({
      options: {
        repo: { type: 'string' }, scratch: { type: 'string' }, base: { type: 'string' },
        check: { type: 'string', multiple: true }, later: { type: 'boolean' }, sandbox: { type: 'string' },
        'self-test': { type: 'boolean' }, help: { type: 'boolean' },
      },
    })
    if (a['self-test']) await selfTest()
    else if (a.sandbox && a.repo && a.scratch) {
      try { console.log(sandbox({ repo: a.repo, scratch: a.scratch, label: a.sandbox })) } catch (error) {
        console.error(error.message)
        process.exitCode = 1
      }
    }
    else if (a.help || !a.repo || !a.scratch || !a.base) console.log(HELP)
    else {
      const { head, files } = probe({ repo: a.repo, scratch: a.scratch, base: a.base, checks: a.check ?? [], later: a.later })
      console.log(`Probed ${files.length} files to ${head.slice(0, 7)}: ${resolve(a.scratch)}/probe.md. Checks land in checks.md.`)
    }
  }
}

// Skill dependencies, read from `metadata.requires` and `metadata.optional` in each SKILL.md.
//   node requires.mjs check                     lint this repo's published skills
//   node requires.mjs install <project> [--dry-run]   add every required skill a project lacks
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'

// shortcut: reads only the `- skill:` / `source:` list shape under `metadata:`, swap for a YAML parser if the shape grows.
/** @returns {{ requires: {skill: string, source?: string}[], optional: {skill: string, source?: string}[] }} */
export function parseDeps(markdown) {
  const deps = { requires: [], optional: [] }
  const frontmatter = /^---\n([\s\S]*?)\n---/.exec(markdown)?.[1] ?? ''
  let inMetadata = false
  /** @type {{skill: string, source?: string}[] | undefined} */
  let list
  for (const line of frontmatter.split('\n')) {
    if (/^\S/.test(line)) {
      inMetadata = line.startsWith('metadata:')
      list = undefined
      continue
    }
    if (!inMetadata) continue
    const key = /^ {2}(\w+):\s*$/.exec(line)?.[1]
    if (key) {
      list = key === 'requires' || key === 'optional' ? deps[key] : undefined
      continue
    }
    if (/^ {2}\S/.test(line)) list = undefined
    if (!list) continue
    const item = /^ {4}- skill:\s*(\S+)\s*$/.exec(line)
    const source = /^ {6}source:\s*(\S+)\s*$/.exec(line)
    if (item) list.push({ skill: unquote(item[1]) })
    else if (source && list.length) list[list.length - 1].source = unquote(source[1])
  }
  return deps
}

const unquote = (/** @type {string} */ value) => value.replace(/^["']|["']$/g, '')

// A `/name` call, not a path segment like `src/name` or a URL.
export function calledSkills(/** @type {string} */ markdown) {
  return new Set([...markdown.matchAll(/(?<![\w./-])\/([a-z][a-z0-9-]+)\b/g)].map((m) => m[1]))
}

/** @param {string} dir @param {(path: string) => boolean} test */
function filesUnder(dir, test) {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .map((path) => join(dir, path))
    .filter((path) => statSync(path).isFile() && test(path))
}

/** @param {string} root @returns {Record<string, { source: string }>} */
function lockSkills(root) {
  const lock = join(root, 'skills-lock.json')
  return existsSync(lock) ? JSON.parse(readFileSync(lock, 'utf8')).skills : {}
}

// Every published skill's deps match the skills its files call. Returns one line per problem.
export function check(/** @type {string} */ root) {
  const skillFiles = filesUnder(join(root, 'skills'), (p) => basename(p) === 'SKILL.md')
  const published = new Map(skillFiles.map((file) => [basename(dirname(file)), file]))
  const installed = lockSkills(root)
  const known = new Set([...published.keys(), ...Object.keys(installed)])
  /** @type {string[]} */
  const problems = []

  for (const [name, file] of published) {
    const dir = dirname(file)
    if (relative(join(root, 'skills'), dir).startsWith('internal/')) continue // never installed elsewhere
    const deps = parseDeps(readFileSync(file, 'utf8'))
    const declared = new Map([...deps.requires, ...deps.optional].map((dep) => [dep.skill, dep]))
    const where = relative(root, file)

    for (const dep of declared.values()) {
      const own = published.get(dep.skill)
      if (!dep.source && !own) problems.push(`${where}: ${dep.skill} is not published here, give its source`)
      if (!dep.source && own?.includes('/skills/internal/') && deps.requires.includes(dep))
        problems.push(`${where}: ${dep.skill} is internal, so it cannot be required`)
      const lockSource = installed[dep.skill]?.source
      if (dep.source && lockSource && dep.source !== lockSource)
        problems.push(`${where}: ${dep.skill} comes from ${lockSource}, not ${dep.source}`)
    }

    const calls = new Set(
      filesUnder(dir, (p) => p.endsWith('.md')).flatMap((p) => [...calledSkills(readFileSync(p, 'utf8'))]),
    )
    for (const call of calls) {
      if (call !== name && known.has(call) && !declared.has(call))
        problems.push(`${where}: calls /${call}, add it to metadata.requires or metadata.optional`)
    }
  }
  return problems
}

// Which installed skill folders a project links, as skills CLI agent names.
function agentsOf(/** @type {string} */ project) {
  return [
    ['.agents/skills', 'universal'],
    ['.claude/skills', 'claude-code'],
  ]
    .filter(([dir]) => existsSync(join(project, dir)))
    .map(([, agent]) => agent)
}

// Required skills the project lacks, grouped by source. A dep with no source shares its dependent's.
export function missing(/** @type {string} */ project) {
  const lock = lockSkills(project)
  const own = existsSync(join(project, 'skills'))
    ? new Set(filesUnder(join(project, 'skills'), (p) => basename(p) === 'SKILL.md').map((p) => basename(dirname(p))))
    : new Set()
  /** @type {Map<string, Set<string>>} */
  const bySource = new Map()
  for (const [name, entry] of Object.entries(lock)) {
    const file = join(project, '.agents/skills', name, 'SKILL.md')
    if (!existsSync(file)) continue
    for (const dep of parseDeps(readFileSync(file, 'utf8')).requires) {
      if (lock[dep.skill] || own.has(dep.skill)) continue
      const source = dep.source ?? entry.source
      bySource.set(source, (bySource.get(source) ?? new Set()).add(dep.skill))
    }
  }
  return bySource
}

function install(/** @type {string} */ project, /** @type {boolean} */ dryRun) {
  const agents = agentsOf(project)
  const asked = new Set()
  // Loop: a newly added skill can require more.
  for (let todo = missing(project); todo.size; todo = missing(project)) {
    let progressed = false
    for (const [source, names] of todo) {
      const fresh = [...names].filter((name) => !asked.has(`${source}:${name}`))
      if (!fresh.length) continue
      fresh.forEach((name) => asked.add(`${source}:${name}`))
      progressed = true
      const args = ['dlx', 'skills@latest', 'add', source, '-s', ...fresh, '-a', ...agents, '-y']
      console.log(`pnpm ${args.join(' ')}`)
      if (!dryRun) execFileSync('pnpm', args, { cwd: project, stdio: 'inherit' })
    }
    if (dryRun || !progressed) break
  }
  const left = [...missing(project)].flatMap(([source, names]) => [...names].map((n) => `${source}:${n}`))
  if (!dryRun && left.length) {
    console.error(`Still missing, the source does not hold them: ${left.join(', ')}`)
    process.exitCode = 1
  }
}

if (import.meta.main) {
  const [command, project, flag] = process.argv.slice(2)
  if (command === 'check') {
    const problems = check(resolve(import.meta.dirname, '../../..'))
    problems.forEach((p) => console.error(p))
    process.exitCode = problems.length ? 1 : 0
  } else if (command === 'install' && project) {
    install(resolve(project), flag === '--dry-run')
  } else {
    console.error('Usage: node requires.mjs check | install <project> [--dry-run]')
    process.exitCode = 2
  }
}

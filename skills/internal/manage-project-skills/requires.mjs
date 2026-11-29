// Skill dependencies, read from `metadata.requires` and `metadata.optional` in each SKILL.md.
//   node requires.mjs check                            lint this repo's published skills
//   node requires.mjs install <project> [--dry-run]    add every required skill a project lacks
import { execFileSync } from 'node:child_process'
import { existsSync, globSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

/** @typedef {{ skill: string, source?: string }} Dep */

// shortcut: reads only the `- skill:` / `source:` list shape under `metadata:`, swap for a YAML parser if the shape grows.
// A shape it cannot read fails `check` loudly, as calls left undeclared.
/** @returns {{ requires: Dep[], optional: Dep[] }} */
export function parseDeps(/** @type {string} */ markdown) {
  const deps = { requires: [], optional: [] }
  const frontmatter = /^---\n([\s\S]*?)\n---/.exec(markdown)?.[1] ?? ''
  let inMetadata = false
  /** @type {Dep[] | undefined} */
  let list
  for (const line of frontmatter.split('\n')) {
    if (/^\S/.test(line)) {
      inMetadata = line.startsWith('metadata:')
      list = undefined
      continue
    }
    if (!inMetadata) continue
    if (/^ {2}\S/.test(line)) {
      const key = /^ {2}(requires|optional):\s*$/.exec(line)?.[1]
      list = key && deps[key]
      continue
    }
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

/** @returns {Record<string, { source: string }>} */
function lockSkills(/** @type {string} */ root) {
  const lock = join(root, 'skills-lock.json')
  return existsSync(lock) ? JSON.parse(readFileSync(lock, 'utf8')).skills : {}
}

// Every published skill's deps match the skills its files call. Returns one line per problem.
export function check(/** @type {string} */ root) {
  const skills = join(root, 'skills')
  // An internal skill is never installed elsewhere, so it neither declares nor is declared.
  const published = new Map(
    globSync('*/*/SKILL.md', { cwd: skills, exclude: ['internal/**'] }).map((file) => [
      dirname(file).split('/')[1],
      file,
    ]),
  )
  const installed = lockSkills(root)
  const known = new Set([...published.keys(), ...Object.keys(installed)])
  /** @type {string[]} */
  const problems = []

  for (const [name, file] of published) {
    const deps = parseDeps(readFileSync(join(skills, file), 'utf8'))
    const declared = new Map([...deps.requires, ...deps.optional].map((dep) => [dep.skill, dep]))
    const where = join('skills', file)

    for (const dep of declared.values()) {
      if (!dep.source && !published.has(dep.skill))
        problems.push(`${where}: ${dep.skill} is not published here, give its source`)
      const lockSource = installed[dep.skill]?.source
      if (dep.source && lockSource && dep.source !== lockSource)
        problems.push(`${where}: ${dep.skill} comes from ${lockSource}, not ${dep.source}`)
    }

    const docs = globSync('**/*.md', { cwd: join(skills, dirname(file)) })
    for (const doc of docs) {
      for (const call of calledSkills(readFileSync(join(skills, dirname(file), doc), 'utf8'))) {
        if (call !== name && known.has(call) && !declared.has(call)) {
          problems.push(`${where}: calls /${call}, add it to metadata.requires or metadata.optional`)
          declared.set(call, { skill: call }) // report each call once
        }
      }
    }
  }
  return problems
}

// The skills CLI agent behind each folder a project installs skills into.
const AGENT_DIRS = [
  ['.agents/skills', 'universal'],
  ['.claude/skills', 'claude-code'],
]

// The SKILL.md a project's agents load for `name`, from any agent folder.
const skillFile = (/** @type {string} */ project, /** @type {string} */ name) =>
  AGENT_DIRS.map(([dir]) => join(project, dir, name, 'SKILL.md')).find((file) => existsSync(file))

// Required skills the project lacks, grouped by source. A dep with no source shares its dependent's.
export function missing(/** @type {string} */ project) {
  /** @type {Map<string, Set<string>>} */
  const bySource = new Map()
  for (const [name, entry] of Object.entries(lockSkills(project))) {
    const file = skillFile(project, name)
    if (!file) continue
    for (const dep of parseDeps(readFileSync(file, 'utf8')).requires) {
      if (skillFile(project, dep.skill)) continue
      const source = dep.source ?? entry.source
      bySource.set(source, (bySource.get(source) ?? new Set()).add(dep.skill))
    }
  }
  return bySource
}

function install(/** @type {string} */ project, /** @type {boolean} */ dryRun) {
  const agents = AGENT_DIRS.filter(([dir]) => existsSync(join(project, dir))).map(([, agent]) => agent)
  const asked = new Set()
  // Loop: a newly added skill can require more.
  for (let todo = missing(project); todo.size; todo = missing(project)) {
    /** @type {[string, string[]][]} */
    const fresh = [...todo]
      .map(([source, names]) => /** @type {[string, string[]]} */ ([source, [...names].filter((n) => !asked.has(`${source}:${n}`))]))
      .filter(([, names]) => names.length)
    if (!fresh.length) {
      const left = [...todo].flatMap(([source, names]) => [...names].map((n) => `${source}:${n}`))
      console.error(`Still missing, the source does not hold them: ${left.join(', ')}`)
      process.exitCode = 1
      return
    }
    for (const [source, names] of fresh) {
      names.forEach((n) => asked.add(`${source}:${n}`))
      const args = ['dlx', 'skills@latest', 'add', source, '-s', ...names, '-a', ...agents, '-y']
      console.log(`pnpm ${args.join(' ')}`)
      if (!dryRun) execFileSync('pnpm', args, { cwd: project, stdio: 'inherit' })
    }
    if (dryRun) return
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { 'dry-run': { type: 'boolean' } },
  })
  const [command, project] = positionals
  if (command === 'check') {
    const problems = check(resolve(import.meta.dirname, '../../..'))
    problems.forEach((p) => console.error(p))
    if (problems.length) process.exitCode = 1
  } else if (command === 'install' && project) {
    install(resolve(project), values['dry-run'] ?? false)
  } else {
    console.error('Usage: node requires.mjs check | install <project> [--dry-run]')
    process.exitCode = 2
  }
}

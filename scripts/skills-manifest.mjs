// Derives what the skills CLI shows from the folder layout, which the CLI itself ignores.
//   node scripts/skills-manifest.mjs           write the files, print each one it changed
//   node scripts/skills-manifest.mjs --check   change nothing, exit 1 when a file is stale
import {
  existsSync,
  globSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const MANIFEST = '.claude-plugin/marketplace.json'
const UNLISTED = new Set(['internal'])

export function manifest(/** @type {string} */ root) {
  const skills = join(root, 'skills')
  const categories = readdirSync(skills, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !UNLISTED.has(entry.name))
    .map((entry) => entry.name)
    .sort()
  const plugins = categories
    .map((category) => ({
      name: category,
      source: './',
      strict: false,
      skills: readdirSync(join(skills, category))
        .filter((name) => existsSync(join(skills, category, name, 'SKILL.md')))
        .sort()
        .map((name) => `./skills/${category}/${name}`),
    }))
    .filter((plugin) => plugin.skills.length)
  return `${JSON.stringify({ name: 'jd-solanki-skills', owner: { name: 'JD Solanki' }, plugins }, null, 2)}\n`
}

// The skills CLI has no folder exclude; this flag is the only thing that keeps a skill out of installs.
export function markInternal(/** @type {string} */ markdown) {
  const match = /^---\n([\s\S]*?)\n---/.exec(markdown)
  if (!match) throw new Error('no frontmatter')
  const lines = match[1].split('\n')
  const metadata = lines.indexOf('metadata:')
  if (metadata === -1) lines.push('metadata:', '  internal: true')
  else {
    let end = metadata + 1
    while (end < lines.length && /^\s/.test(lines[end])) end++
    const internal = lines.slice(metadata + 1, end).findIndex((line) => /^ {2}internal:/.test(line))
    if (internal === -1) lines.splice(metadata + 1, 0, '  internal: true')
    else lines[metadata + 1 + internal] = '  internal: true'
  }
  return `---\n${lines.join('\n')}\n---${markdown.slice(match[0].length)}`
}

/** @returns {Map<string, string>} each stale file's path from `root`, with its wanted content */
export function stale(/** @type {string} */ root) {
  const wanted = new Map([[MANIFEST, manifest(root)]])
  for (const file of globSync('skills/internal/*/SKILL.md', { cwd: root }))
    wanted.set(file, markInternal(readFileSync(join(root, file), 'utf8')))
  const read = (/** @type {string} */ file) =>
    existsSync(join(root, file)) ? readFileSync(join(root, file), 'utf8') : ''
  return new Map([...wanted].filter(([file, content]) => read(file) !== content))
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  const root = resolve(import.meta.dirname, '..')
  const files = stale(root)
  if (process.argv.includes('--check')) {
    files.forEach((_, file) =>
      console.error(`${file} is stale, run: node scripts/skills-manifest.mjs`),
    )
    if (files.size) process.exitCode = 1
  } else {
    for (const [file, content] of files) {
      mkdirSync(dirname(join(root, file)), { recursive: true })
      writeFileSync(join(root, file), content)
      console.log(file)
    }
  }
}

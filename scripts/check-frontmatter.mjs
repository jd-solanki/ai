// The skills CLI skips a skill whose frontmatter it cannot read and only warns, so an install
// silently lacks it. This reads every SKILL.md the way the CLI does, with the same `yaml` parser.
//   node scripts/check-frontmatter.mjs   exit 1 with one line per problem
import { globSync, readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { parseDocument } from 'yaml'

/** @returns {string[]} what keeps the CLI from installing this skill under `dirName` */
export function frontmatterProblems(/** @type {string} */ markdown, /** @type {string} */ dirName) {
  const match = /^﻿?---\r?\n([\s\S]*?)\r?\n---/.exec(markdown)
  if (!match) return ['no frontmatter block']
  const doc = parseDocument(match[1])
  if (doc.errors.length) return [`YAML: ${doc.errors[0].message.split('\n')[0]}`]
  const data = doc.toJS()
  /** @type {string[]} */
  const problems = []
  for (const key of ['name', 'description'])
    if (typeof data?.[key] !== 'string' || !data[key].trim()) problems.push(`missing \`${key}\``)
  // Agent Skills spec: the name matches the folder, which /link-skills and installs both use.
  if (typeof data?.name === 'string' && data.name !== dirName)
    problems.push(`name \`${data.name}\` differs from its folder \`${dirName}\``)
  return problems
}

export function check(/** @type {string} */ root) {
  return globSync('skills/**/SKILL.md', { cwd: root }).flatMap((file) =>
    frontmatterProblems(readFileSync(join(root, file), 'utf8'), basename(dirname(file))).map(
      (problem) => `${file}: ${problem}`,
    ),
  )
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  const problems = check(resolve(import.meta.dirname, '..'))
  problems.forEach((p) => console.error(p))
  if (problems.length) {
    console.error('Quote any value holding ": " or starting with a YAML indicator character.')
    process.exitCode = 1
  }
}

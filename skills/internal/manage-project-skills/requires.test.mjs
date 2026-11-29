import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { calledSkills, missing, parseDeps } from './requires.mjs'

const skill = `---
name: a
metadata:
  credits:
    skill: x
    url: "https://example.com"
  requires:
    - skill: bravo
    - skill: prototype
      source: mattpocock/skills
  optional:
    - skill: "setup-landscape"
other: 1
---

Run \`/bravo\`, then /prototype. Not src/c or https://x.dev/d.
`

void test('parseDeps reads requires and optional under metadata', () => {
  assert.deepEqual(parseDeps(skill), {
    requires: [{ skill: 'bravo' }, { skill: 'prototype', source: 'mattpocock/skills' }],
    optional: [{ skill: 'setup-landscape' }],
  })
})

void test('calledSkills skips path segments and URLs', () => {
  assert.deepEqual([...calledSkills(skill)].sort(), ['bravo', 'prototype'])
})

for (const agentDir of ['.agents/skills', '.claude/skills']) {
  void test(`missing lists required skills absent from ${agentDir}, by source`, (t) => {
    const project = mkdtempSync(join(tmpdir(), 'requires-'))
    t.after(() => rmSync(project, { recursive: true }))
    mkdirSync(join(project, agentDir, 'a'), { recursive: true })
    mkdirSync(join(project, agentDir, 'prototype'))
    writeFileSync(join(project, agentDir, 'a/SKILL.md'), skill)
    writeFileSync(join(project, agentDir, 'prototype/SKILL.md'), '')
    const lock = { skills: { a: { source: 'jd-solanki/ai' } } }
    writeFileSync(join(project, 'skills-lock.json'), JSON.stringify(lock))
    assert.deepEqual(missing(project), new Map([['jd-solanki/ai', new Set(['bravo'])]]))
  })
}

import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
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

void test('missing lists required skills absent from the lock, by source', () => {
  const project = mkdtempSync(join(tmpdir(), 'requires-'))
  mkdirSync(join(project, '.agents/skills/a'), { recursive: true })
  writeFileSync(join(project, '.agents/skills/a/SKILL.md'), skill)
  const lock = { skills: { a: { source: 'jd-solanki/ai' } } }
  writeFileSync(join(project, 'skills-lock.json'), JSON.stringify(lock))
  assert.deepEqual(
    missing(project),
    new Map([
      ['jd-solanki/ai', new Set(['bravo'])],
      ['mattpocock/skills', new Set(['prototype'])],
    ]),
  )
})

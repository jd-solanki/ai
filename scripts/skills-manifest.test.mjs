import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { manifest, markInternal, stale } from './skills-manifest.mjs'

void test('markInternal adds a metadata block when there is none', () => {
  assert.equal(
    markInternal('---\nname: a\n---\n\nBody\n'),
    '---\nname: a\nmetadata:\n  internal: true\n---\n\nBody\n',
  )
})

void test('markInternal joins an existing metadata block', () => {
  const md = '---\nname: a\nmetadata:\n  requires:\n    - skill: b\nother: 1\n---\nBody'
  assert.equal(
    markInternal(md),
    '---\nname: a\nmetadata:\n  internal: true\n  requires:\n    - skill: b\nother: 1\n---\nBody',
  )
})

void test('markInternal turns a false flag on and leaves a true one alone', () => {
  const on = '---\nname: a\nmetadata:\n  internal: true\n---\n'
  assert.equal(markInternal('---\nname: a\nmetadata:\n  internal: false\n---\n'), on)
  assert.equal(markInternal(on), on)
})

void test('markInternal ignores an internal key outside metadata', () => {
  const md = '---\nname: a\nmetadata:\n  x: 1\nfoo:\n  internal: false\n---\n'
  assert.equal(
    markInternal(md),
    '---\nname: a\nmetadata:\n  internal: true\n  x: 1\nfoo:\n  internal: false\n---\n',
  )
})

void test('markInternal refuses a file with no frontmatter', () => {
  assert.throws(() => markInternal('# no frontmatter'))
})

void test('manifest lists categories and skills, the incubator included, skipping internal skills and non-skills', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'skills-manifest-'))
  t.after(() => rmSync(root, { recursive: true }))
  for (const dir of ['b-cat/z', 'b-cat/y', 'a-cat/x', 'in-progress/w', 'internal/v'])
    mkdirSync(join(root, 'skills', dir), { recursive: true })
  mkdirSync(join(root, 'skills/b-cat/not-a-skill'))
  mkdirSync(join(root, 'skills/empty-cat'))
  for (const dir of ['b-cat/z', 'b-cat/y', 'a-cat/x', 'in-progress/w', 'internal/v'])
    writeFileSync(join(root, 'skills', dir, 'SKILL.md'), '---\nname: s\n---\n')

  const { plugins } = JSON.parse(manifest(root))
  assert.deepEqual(
    plugins.map((/** @type {{ name: string, skills: string[] }} */ p) => [p.name, p.skills]),
    [
      ['a-cat', ['./skills/a-cat/x']],
      ['b-cat', ['./skills/b-cat/y', './skills/b-cat/z']],
      ['in-progress', ['./skills/in-progress/w']],
    ],
  )
  assert.deepEqual([...stale(root).keys()].sort(), [
    '.claude-plugin/marketplace.json',
    'skills/internal/v/SKILL.md',
  ])
})

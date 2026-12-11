import assert from 'node:assert/strict'
import { test } from 'node:test'
import { frontmatterProblems } from './check-frontmatter.mjs'

void test('a valid skill has no problems, folded descriptions included', () => {
  assert.deepEqual(
    frontmatterProblems('---\nname: a\ndescription: >\n  Does a.\n---\nBody', 'a'),
    [],
  )
})

void test('an unquoted ": " inside a value is a YAML error', () => {
  const [problem] = frontmatterProblems('---\nname: a\ndescription: Use when: always\n---\n', 'a')
  assert.match(problem, /^YAML: /)
})

void test('a duplicate key is a YAML error', () => {
  const [problem] = frontmatterProblems('---\nname: a\nname: b\ndescription: x\n---\n', 'a')
  assert.match(problem, /^YAML: /)
})

void test('missing or empty name and description are reported', () => {
  assert.deepEqual(frontmatterProblems('---\ndescription: "  "\n---\n', 'a'), [
    'missing `name`',
    'missing `description`',
  ])
})

void test('a name that differs from its folder is reported', () => {
  assert.deepEqual(frontmatterProblems('---\nname: b\ndescription: x\n---\n', 'a'), [
    'name `b` differs from its folder `a`',
  ])
})

void test('a file with no frontmatter is reported', () => {
  assert.deepEqual(frontmatterProblems('# Title', 'a'), ['no frontmatter block'])
})

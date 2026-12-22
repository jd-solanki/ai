import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { removeWorktrees } from '../src/session.ts'

const clone = realpathSync(mkdtempSync(join(tmpdir(), 'software-factory-worktrees-')))
after(() => rmSync(clone, { recursive: true }))
const git = (...args: string[]) => execFileSync('git', ['-C', clone, ...args])
const worktree = (name: string) => join(clone, '.claude/worktrees', name)

test("removeWorktrees removes a merged pull request's worktrees, and keeps one with unsaved work or a live session", async () => {
  git('init', '-q')
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'first')
  for (const name of ['review-pr-12', 'verify-pr-12', 'implement-12', 'review-pr-112'])
    git('worktree', 'add', '-q', '--detach', worktree(name))
  const lock = (name: string, pid?: number) =>
    git(
      'worktree',
      'lock',
      '--reason',
      `claude session ${name} (pid ${pid} start x)`,
      worktree(name),
    )
  // Its process has exited, as one ended with its tab has.
  lock('review-pr-12', spawnSync('true').pid)
  lock('implement-12', process.pid)
  writeFileSync(join(worktree('verify-pr-12'), 'unsaved.txt'), '')

  const { ok, output } = await removeWorktrees(clone, [
    'review-pr-12',
    'verify-pr-12',
    'implement-12',
    'shepherd-pr-12',
  ])

  assert.equal(existsSync(worktree('review-pr-12')), false)
  assert.ok(existsSync(join(worktree('verify-pr-12'), 'unsaved.txt')))
  assert.ok(existsSync(worktree('implement-12')))
  assert.ok(existsSync(worktree('review-pr-112')))
  assert.equal(ok, false)
  assert.match(output, /verify-pr-12.*modified or untracked/)
  assert.match(output, /locked/)
  assert.deepEqual(await removeWorktrees(clone, ['review-pr-12']), { ok: true, output: '' })
})

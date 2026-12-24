// /implement-spec's landing script, tested here because a skill folder ships whole to every install.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const LAND = join(import.meta.dirname, '../skills/engineering/implement-spec/scripts/land.mjs')
const TITLE = 'feat(list): add rows'
const BODY = `A person adds many rows at once, so one form per row was the slow part.

Decisions:
- The form keeps its rows in one list, and this line is long, and this line is long, and it wraps.
- ${'word '.repeat(30).trim()}

Deviations from the spec: none

Failed approaches: none
`

/** A spec branch with a remote, one built sub-issue on `spec-7-8`, and its files in a run folder. */
function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'land-test-'))
  t.after(() => rmSync(root, { recursive: true }))
  const [repo, folder, bin, remote] = ['repo', 'run', 'bin', 'remote.git'].map((name) =>
    join(root, name),
  )
  for (const dir of [repo, folder, bin]) mkdirSync(dir)
  const git = (...args) =>
    execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: 'pipe' }).trim()
  const executable = (path, text) => {
    writeFileSync(path, `#!/bin/sh\n${text}\n`)
    chmodSync(path, 0o755)
  }
  const commit = (name, text, message) => {
    writeFileSync(join(repo, name), text)
    git('add', '-A')
    git('commit', '-q', '--no-verify', '-m', message)
    return git('rev-parse', 'HEAD')
  }
  executable(
    join(bin, 'gh'),
    `echo '{"title":"${TITLE}","url":"https://github.com/acme/app/issues/8"}'`,
  )
  execFileSync('git', ['init', '-q', '--bare', remote])
  git('init', '-q', '-b', 'spec/7')
  git('config', 'user.name', 't')
  git('config', 'user.email', 't@example.com')
  git('remote', 'add', 'origin', remote)
  commit('list.txt', 'one\n', 'chore: first')
  git('push', '-q', 'origin', 'spec/7')
  // Each hook run adds a line, so a test can tell a skipped hook from one that passed.
  const ran = join(repo, '.git/hooks-ran')
  writeFileSync(ran, '')
  mkdirSync(join(repo, '.git/test-hooks'))
  const hook = (name, body) =>
    executable(join(repo, '.git/test-hooks', name), `echo ${name} >> ${ran}\n${body}`)
  hook('pre-commit', '')
  hook('commit-msg', 'grep -q "^feat" "$1"')
  git('config', 'core.hooksPath', '.git/test-hooks')

  git('switch', '-q', '-c', 'spec-7-8')
  const testsCommit = commit('rows.test.txt', 'expects rows\n', 'test: lock')
  commit('rows.txt', 'rows\n', 'feat: rows')
  const save = (name, text) => writeFileSync(join(folder, name), text)
  save('shape-8.md', `---\ntests_commit: ${testsCommit}\nlocked: [rows.test.txt]\n---\n`)
  save('report-8.md', '---\nstatus: done\n---\n')
  save('body-8.txt', BODY)
  save('verdict-8.md', `---\nverdict: pass\ntree: ${git('rev-parse', 'HEAD^{tree}')}\n---\n`)
  git('switch', '-q', 'spec/7')
  return {
    git,
    commit,
    hook,
    save,
    folder,
    testsCommit,
    ran: () => readFileSync(ran, 'utf8').trim().split('\n'),
    /** Another landing, pushed since the verdict. */
    landOther: (name, text) => {
      commit(name, text, 'feat: other')
      git('push', '-q', 'origin', 'spec/7')
    },
    land: () =>
      spawnSync('node', [LAND, folder, '8', 'spec-7-8'], {
        cwd: repo,
        encoding: 'utf8',
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
      }),
  }
}

test('land squashes a verified branch into one pushed commit, and skips the checks the verdict already holds', (t) => {
  const { git, land, ran } = setup(t)
  const { status, stdout } = land()
  assert.equal(status, 0, stdout)
  assert.match(stdout, /^landed [0-9a-f]+ feat\(list\): add rows \(the verdict's own tree/)
  git('fetch', '-q', 'origin')
  const message = git('log', '-1', '--format=%B', 'origin/spec/7')
  assert.ok(message.startsWith(`${TITLE}\n\nA person adds many rows`))
  assert.ok(message.endsWith('Locked tests:\n- rows.test.txt\n\nCloses acme/app#8'))
  assert.ok(message.split('\n').every((line) => line.length <= 100))
  assert.equal(message.replace(/\s+/g, ' ').includes(BODY.trim().replace(/\s+/g, ' ')), true)
  assert.deepEqual(ran(), ['commit-msg'])
})

test('land runs the hooks when another landing changed the tree since the verdict', (t) => {
  const { landOther, land, ran } = setup(t)
  landOther('other.txt', 'x\n')
  const { status, stdout } = land()
  assert.equal(status, 0, stdout)
  assert.match(stdout, /hooks passed/)
  assert.deepEqual(ran(), ['pre-commit', 'commit-msg'])
})

test('land reads a locked list in either style agents write it', (t) => {
  const { save, git, land, testsCommit } = setup(t)
  save(
    'shape-8.md',
    `---\ntests_commit: ${testsCommit}\nlocked:\n  - rows.test.txt\nstatus: ready\n---\n`,
  )
  assert.equal(land().status, 0)
  assert.match(git('log', '-1', '--format=%B'), /Locked tests:\n- rows.test.txt/)
})

test('land keeps the commit when the push fails, and says how to finish', (t) => {
  const { git, land } = setup(t)
  git('remote', 'set-url', '--push', 'origin', '/nowhere')
  const { status, stdout } = land()
  assert.equal(status, 1)
  assert.match(stdout, /landed here, but not pushed. Run: git push origin spec\/7/)
  assert.match(git('log', '-1', '--format=%B'), /Closes acme\/app#8/)
})

test('land refuses, and leaves the spec branch as it was', async (t) => {
  const cases = {
    'a conflict': [
      ({ landOther }) => landOther('rows.txt', 'different\n'),
      /conflicts with what landed since: rows.txt/,
    ],
    'a failing hook': [
      ({ landOther, hook }) => {
        landOther('other.txt', 'x\n')
        hook('pre-commit', 'echo tests are red; exit 1')
      },
      /tests are red/,
    ],
    'a changed locked test': [
      ({ git, commit }) => {
        git('switch', '-q', 'spec-7-8')
        commit('rows.test.txt', 'expects less\n', 'test: weaken')
        git('switch', '-q', 'spec/7')
      },
      /a locked test changed since [0-9a-f]+: rows.test.txt/,
    ],
    'a failed verdict': [
      ({ save }) => save('verdict-8.md', '---\nverdict: fail\n---\n'),
      /says fail, not pass/,
    ],
    'a blocked report': [
      ({ save }) => save('report-8.md', '---\nstatus: blocked\n---\n'),
      /says blocked, not done/,
    ],
    'a body with a part missing': [
      ({ save }) => save('body-8.txt', BODY.replace('Decisions:', '')),
      /body-8.txt lacks Decisions:/,
    ],
    'a missing file': [({ folder }) => rmSync(join(folder, 'verdict-8.md')), /no verdict-8.md/],
    'uncommitted work': [
      ({ git }) => git('rm', '-q', '--cached', 'list.txt'),
      /uncommitted changes/,
    ],
    'a title the commit rules refuse': [
      ({ hook }) => hook('commit-msg', 'echo bad subject; exit 1'),
      /bad subject/,
    ],
  }
  for (const [name, [arrange, expected]] of Object.entries(cases))
    await t.test(name, (t) => {
      const repo = setup(t)
      arrange(repo)
      const state = () => [repo.git('rev-parse', 'HEAD'), repo.git('status', '--porcelain')]
      const before = state()
      const { status, stdout } = repo.land()
      assert.equal(status, 1, stdout)
      assert.match(stdout, expected)
      assert.deepEqual(state(), before)
    })
})

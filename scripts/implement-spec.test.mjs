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
    `echo '{"title":"${TITLE}","url":"https://github.com/acme/app/issues/8","defaultBranchRef":{"name":"main"}}'`,
  )
  execFileSync('git', ['init', '-q', '--bare', remote])
  git('init', '-q', '-b', 'spec/7')
  git('config', 'user.name', 't')
  git('config', 'user.email', 't@example.com')
  git('remote', 'add', 'origin', remote)
  commit('list.txt', 'one\n', 'chore: first')
  git('push', '-q', 'origin', 'spec/7', 'spec/7:main')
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
  commit('rows.test.txt', 'expects rows\n', 'test: rows')
  commit('rows.txt', 'rows\n', 'feat: rows')
  const save = (name, text) => writeFileSync(join(folder, name), text)
  save('report-8.md', '---\nstatus: done\ntests: [rows.test.txt]\n---\n')
  save('body-8.txt', BODY)
  /** What gate.mjs and the verifier leave for the branch as it is now. */
  const judge = (more = '', exits = [0]) => {
    const tree = git('rev-parse', 'spec-7-8^{tree}')
    save(`gate-${tree}.json`, JSON.stringify({ exits }))
    save('verdict-8.md', `---\nverdict: pass\ntree: ${tree}\n${more}---\n`)
  }
  judge()
  git('switch', '-q', 'spec/7')
  return {
    git,
    commit,
    hook,
    save,
    folder,
    judge,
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

test('land squashes a verified branch into one pushed commit, and skips the checks the gate already ran', (t) => {
  const { git, land, ran } = setup(t)
  const { status, stdout } = land()
  assert.equal(status, 0, stdout)
  assert.match(stdout, /^landed [0-9a-f]+ feat\(list\): add rows \(the gate's own tree/)
  git('fetch', '-q', 'origin')
  const message = git('log', '-1', '--format=%B', 'origin/spec/7')
  assert.ok(message.startsWith(`${TITLE}\n\nA person adds many rows`))
  assert.ok(message.endsWith('Locked tests:\n- rows.test.txt\n\nCloses acme/app#8'))
  assert.ok(message.split('\n').every((line) => line.length <= 100))
  assert.equal(message.replace(/\s+/g, ' ').includes(BODY.trim().replace(/\s+/g, ' ')), true)
  assert.deepEqual(ran(), ['commit-msg'])
})

test('land runs the hooks when another landing changed the tree since the gate', (t) => {
  const { landOther, land, ran } = setup(t)
  landOther('other.txt', 'x\n')
  const { status, stdout } = land()
  assert.equal(status, 0, stdout)
  assert.match(stdout, /hooks passed/)
  assert.deepEqual(ran(), ['pre-commit', 'commit-msg'])
})

test('land reads a list in either style agents write it', (t) => {
  const { save, git, land } = setup(t)
  save('report-8.md', '---\ntests:\n  - rows.test.txt\nstatus: done\n---\n')
  assert.equal(land().status, 0)
  assert.match(git('log', '-1', '--format=%B'), /Locked tests:\n- rows.test.txt/)
})

/** An earlier landing locks a test, and the branch then changes it. */
function changeLocked({ git, commit }) {
  commit(
    'older.test.txt',
    'holds\n',
    'feat: older\n\nLocked tests:\n- older.test.txt\n\nCloses acme/app#6',
  )
  git('push', '-q', 'origin', 'spec/7')
  git('switch', '-q', 'spec-7-8')
  git('merge', '-q', '--no-verify', '-m', 'merge', 'spec/7')
  commit('older.test.txt', 'holds less\n', 'test: weaken')
  git('switch', '-q', 'spec/7')
}

test('land lets a locked test change only when the verdict names it', (t) => {
  const repo = setup(t)
  changeLocked(repo)
  repo.judge('locked_changed: [older.test.txt]\n')
  const { status, stdout } = repo.land()
  assert.equal(status, 0, stdout)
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
    'a locked test that the verdict does not name': [
      (repo) => {
        changeLocked(repo)
        repo.judge()
      },
      /changes locked tests that the verdict does not allow: older.test.txt/,
    ],
    'a branch that changed since its verdict': [
      ({ git, commit }) => {
        git('switch', '-q', 'spec-7-8')
        commit('rows.txt', 'other\n', 'fix: late')
        git('switch', '-q', 'spec/7')
      },
      /changed since its verdict/,
    ],
    'a red gate': [({ judge }) => judge('', [1]), /no steady green gate/],
    'an unsteady gate': [({ judge }) => judge('', [1, 0]), /no steady green gate/],
    'a test that is not there': [
      ({ save }) => save('report-8.md', '---\nstatus: done\ntests: [gone.test.txt]\n---\n'),
      /names tests that spec-7-8 lacks: gone.test.txt/,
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

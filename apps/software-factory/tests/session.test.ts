import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { after, test } from 'node:test'
import {
  claudeArgs,
  type Launch,
  launchFor,
  sessionCommand,
  startSession,
  type WebhookPayload,
} from '../src/session.ts'

const repository = { name: 'app', full_name: 'acme/app' }
const labeled = { action: 'labeled', sender: { login: 'octocat' }, repository }
function subject(...labels: string[]) {
  return {
    number: 12,
    title: 'Kiosk pairing',
    html_url: 'https://github.com/acme/app/issues/12',
    labels: labels.map((name) => ({ name })),
  }
}
function launch(event: string, label: string, work: Partial<WebhookPayload>) {
  const launched = launchFor(event, { ...labeled, label: { name: label }, ...work })
  assert.ok('token' in launched, JSON.stringify(launched))
  return launched
}
const flag = (args: string[], name: string) => args[args.indexOf(name) + 1]
const skillCall = (launched: Launch) =>
  claudeArgs(launched).at(-1)?.split(' <factory-instructions>')[0]
const prompt = (launched: Launch) =>
  /<factory-instructions>(.*)<\/factory-instructions>$/.exec(
    claudeArgs(launched).at(-1) ?? '',
  )?.[1] ?? ''
const implement = () => launch('issues', 'agent:implement', { issue: subject('issue:spec') })
const review = () => launch('pull_request', 'agent:review', { pull_request: subject() })
const fix = () => launch('pull_request', 'agent:fix', { pull_request: subject() })
const upgrade = () =>
  launch('pull_request', 'agent:upgrade', { pull_request: subject('⬆️ Renovate') })
const verify = () => launch('pull_request', 'agent:verify', { pull_request: subject() })

test('claudeArgs starts the trigger label skill in an interactive session of its own', () => {
  const args = claudeArgs(implement())
  assert.ok(!args.includes('--bg'))
  assert.equal(flag(args, '--name'), 'agent:implement app#12')
  assert.equal(flag(args, '--worktree'), 'implement-spec-12')
  assert.equal(flag(args, '--model'), 'opus')
  assert.equal(JSON.parse(flag(args, '--settings') ?? '').worktree.baseRef, 'fresh')
  assert.equal(flag(args, '--permission-mode'), 'auto')
  assert.equal(skillCall(implement()), '/implement-spec https://github.com/acme/app/issues/12')
  assert.equal(skillCall(review()), '/review-pr https://github.com/acme/app/issues/12')
  assert.equal(skillCall(fix()), '/implement https://github.com/acme/app/issues/12')
  assert.equal(skillCall(verify()), '/verify-pr https://github.com/acme/app/issues/12')
})

test('launchFor names the session for the trigger label and work item', () => {
  assert.equal(review().name, 'agent:review app#12')
  assert.equal(upgrade().name, 'agent:upgrade app#12')
})

test("launchFor labels the run tab with its trigger's emoji, the work item number and title", () => {
  assert.equal(implement().tabLabel, '🏗️ #12 Kiosk pairing')
  assert.equal(review().tabLabel, '🔍 #12 Kiosk pairing')
  assert.equal(upgrade().tabLabel, '⬆️ #12 Kiosk pairing')
  assert.equal(verify().tabLabel, '🧪 #12 Kiosk pairing')
  const pullRequest = { ...subject(), title: 'Kiosk\x1b[2J pairing\n' }
  assert.equal(
    launch('pull_request', 'agent:fix', { pull_request: pullRequest }).tabLabel,
    '🩹 #12 Kiosk[2J pairing',
  )
})

test('launchFor starts nothing for a label event that is not a trigger', () => {
  const skip = (event: string, payload: WebhookPayload) => launchFor(event, payload)
  assert.deepEqual(skip('ping', { repository }), { skip: 'Not a label applied to a work item' })
  assert.deepEqual(
    skip('issues', {
      ...labeled,
      action: 'unlabeled',
      label: { name: 'agent:implement' },
      issue: subject('issue:spec'),
    }),
    { skip: 'Not a label applied to a work item' },
  )
  assert.deepEqual(
    skip('issues', { ...labeled, label: { name: 'agent:review' }, issue: subject() }),
    { skip: 'Not a trigger label for issues' },
  )
  assert.deepEqual(
    skip('issues', { ...labeled, label: { name: 'agent:implement' }, issue: subject() }),
    { skip: 'Work item lacks issue:spec' },
  )
  assert.deepEqual(
    skip('pull_request', { ...labeled, label: { name: 'agent:upgrade' }, pull_request: subject() }),
    { skip: 'Work item lacks ⬆️ Renovate' },
  )
})

test('launchFor runs review at higher effort than implementation', () => {
  const rank = ['low', 'medium', 'high', 'xhigh', 'max']
  const effort = (launched: Launch) => rank.indexOf(flag(claudeArgs(launched), '--effort') ?? '')
  assert.ok(effort(review()) > effort(implement()))
})

test('launchFor tells each session who to mention and leaves the hand-off to the factory', () => {
  assert.match(prompt(implement()), /@octocat applied agent:implement/)
  assert.match(
    prompt(implement()),
    /goes in what your skill writes on https:\/\/github.com\/acme\/app\/issues\/12, mentioning them\. Post nothing there beyond what your skill and these instructions write\.$/,
  )
  assert.match(prompt(review()), /keeping every Closes line/)
  assert.match(prompt(fix()), /or that you cannot fix, gets a reply saying why/)
  for (const launched of [implement(), review(), fix(), upgrade(), verify()]) {
    assert.doesNotMatch(prompt(launched), /label|ready for review/)
    // Auto mode does not count the system prompt as a request.
    assert.ok(!claudeArgs(launched).includes('--append-system-prompt'))
  }
  const allowed = (launched: Launch) =>
    JSON.parse(flag(claudeArgs(launched), '--settings') ?? '').permissions.allow
  assert.deepEqual(allowed(review()), ['Bash(gh pr edit:*)'])
  assert.deepEqual(allowed(upgrade()), [])
  assert.deepEqual(allowed(verify()), [
    'Bash(gh pr edit:*)',
    'Bash(gh api -X DELETE repos/*/issues/comments/*)',
  ])
})

test('launchFor names a worktree per skill and work item, and carries the trigger grants', () => {
  assert.equal(review().worktree, 'review-pr-12')
  assert.deepEqual(review().allow, ['Bash(gh pr edit:*)'])
  assert.deepEqual(upgrade().allow, [])
})

test('launchFor claims a work item with the working label of its trigger', () => {
  assert.equal(implement().claim.at(-1), 'agent:implementing')
  assert.equal(upgrade().claim.at(-1), 'agent:upgrading')
  assert.equal(verify().claim.at(-1), 'agent:verifying')
})

test('claudeArgs has each run-ending hook report to the factory server under the run token', () => {
  const launched = review()
  const hooks = JSON.parse(flag(claudeArgs(launched), '--settings') ?? '').hooks
  for (const hook of ['Stop', 'StopFailure', 'SessionEnd'])
    assert.equal(
      hooks[hook][0].hooks[0].command,
      `curl -sS --data-binary @- http://localhost:3456/runs/${launched.token}/${hook}`,
    )
  assert.notEqual(review().token, launched.token)
})

test("claudeArgs has a turn's start report to the factory server without reaching the session", () => {
  const launched = review()
  const hooks = JSON.parse(flag(claudeArgs(launched), '--settings') ?? '').hooks
  assert.equal(
    hooks.UserPromptSubmit[0].hooks[0].command,
    `curl -sS -o /dev/null --data-binary @- http://localhost:3456/runs/${launched.token}/UserPromptSubmit`,
  )
})

// Stubs on PATH: herdr logs each call and runs the typed command through sh, claude exits before its hooks load, curl logs its report.
// herdr reports a resolved cwd, and macOS's tmpdir is a symlink.
const bin = realpathSync(mkdtempSync(join(tmpdir(), 'software-factory-bin-')))
after(() => rmSync(bin, { recursive: true }))
const stub = (name: string, body: string) => {
  writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`)
  chmodSync(join(bin, name), 0o755)
}
stub(
  'herdr',
  `echo "$1 $2 $3" >> "${bin}/calls.log"
case "$1 $2" in
  "pane list") if [ -n "$PANES" ]; then echo "$PANES"; else echo '{"result":{"panes":[]}}'; fi ;;
  "workspace create") echo "$6" >> "${bin}/workspace.log"; echo '{"result":{"root_pane":{"pane_id":"p1","tab_id":"t1"}}}' ;;
  "tab create") echo '{"result":{"root_pane":{"pane_id":"p2","tab_id":"'"$4"':t2"}}}' ;;
  "tab rename") echo "$3|$4" >> "${bin}/herdr.log"; exit "\${RENAME_EXIT:-0}" ;;
  "pane wait-output") exit "\${WAIT_EXIT:-0}" ;;
  "pane run") sh -c "$4"; exit "\${RUN_EXIT:-0}" ;;
  "tab close") exit "\${CLOSE_EXIT:-0}" ;;
esac`,
)
stub(
  'claude',
  `echo "\${CLAUDE_CONFIG_DIR-unset} \${CLAUDE_CODE_OAUTH_TOKEN-unset}" >> "${bin}/claude.log"; printf '%s\\0' "$@" > "${bin}/argv.log"; exit 1`,
)
stub('curl', `echo "$@" >> "${bin}/curl.log"`)
process.env.PATH = `${bin}:${process.env.PATH}`

test('sessionCommand runs claude as the account claude-use picked, and the personal one without it, each on its own saved token', (t) => {
  const home = mkdtempSync(join(tmpdir(), 'software-factory-home-'))
  t.after(() => rmSync(home, { recursive: true }))
  // The next test reads curl.log whole.
  t.after(() => writeFileSync(join(bin, 'curl.log'), ''))
  const env = {
    ...process.env,
    HOME: home,
    CLAUDE_CONFIG_DIR: undefined,
    CLAUDE_CODE_OAUTH_TOKEN: undefined,
  }
  const accounts = () => {
    writeFileSync(join(bin, 'claude.log'), '')
    execFileSync('sh', ['-c', sessionCommand(review())], { env })
    return readFileSync(join(bin, 'claude.log'), 'utf8')
  }
  const saveToken = (dir: string, token: string) => {
    mkdirSync(join(home, dir), { recursive: true })
    writeFileSync(join(home, dir, '.oauth-token'), `${token}\n`)
  }
  assert.equal(accounts(), 'unset unset\n')
  saveToken('.claude', 'personal-token')
  assert.equal(accounts(), 'unset personal-token\n')
  mkdirSync(join(home, '.local/state'), { recursive: true })
  writeFileSync(join(home, '.local/state/claude-account'), 'work\n')
  // An account with no token keeps its own login, never the personal account's token.
  assert.equal(accounts(), `${home}/.claude-work unset\n`)
  saveToken('.claude-work', 'work-token')
  assert.equal(accounts(), `${home}/.claude-work work-token\n`)
})

test('startSession has the shell report the end of a claude that exits before its hooks load', async () => {
  const launched = review()
  assert.deepEqual(await startSession(launched, bin), {
    ok: true,
    stdout: '',
    output: '',
    tab: 't1',
  })
  assert.deepEqual(
    readFileSync(join(bin, 'argv.log'), 'utf8').split('\0').slice(0, -1),
    claudeArgs(launched),
  )
  assert.equal(
    readFileSync(join(bin, 'curl.log'), 'utf8'),
    `-fsS --retry 5 --retry-all-errors --retry-delay 1 -X POST http://localhost:3456/runs/${launched.token}/SessionEnd\n`,
  )
})

test('startSession keeps the claim of a failed launch whose tab will not close', async (t) => {
  t.after(() => {
    delete process.env.RUN_EXIT
    delete process.env.CLOSE_EXIT
  })
  process.env.RUN_EXIT = '1'
  process.env.CLOSE_EXIT = '1'
  const kept = await startSession(review(), bin)
  assert.equal(kept.ok, true)
  assert.equal(kept.ok && kept.tab, 't1')
  process.env.CLOSE_EXIT = '0'
  assert.equal((await startSession(review(), bin)).ok, false)
})

test('startSession labels the run tab, and a rename herdr refuses still launches', async (t) => {
  t.after(() => delete process.env.RENAME_EXIT)
  process.env.RENAME_EXIT = '1'
  writeFileSync(join(bin, 'herdr.log'), '')
  assert.equal((await startSession(review(), bin)).ok, true)
  assert.equal(readFileSync(join(bin, 'herdr.log'), 'utf8'), 't1|🔍 #12 Kiosk pairing\n')
})

test("startSession types the command only once the shell's prompt is up", async () => {
  writeFileSync(join(bin, 'calls.log'), '')
  assert.equal((await startSession(review(), bin)).ok, true)
  assert.deepEqual(readFileSync(join(bin, 'calls.log'), 'utf8').split('\n'), [
    'pane list ',
    'workspace create --cwd',
    'tab rename t1',
    'pane wait-output p1',
    'pane run p1',
    '',
  ])
})

test("startSession closes the run tab when the shell's prompt never comes up", async (t) => {
  t.after(() => delete process.env.WAIT_EXIT)
  process.env.WAIT_EXIT = '1'
  writeFileSync(join(bin, 'calls.log'), '')
  const failed = await startSession(review(), bin)
  assert.equal(failed.ok, false)
  assert.match(failed.output, /^herdr pane wait-output: /)
  assert.deepEqual(readFileSync(join(bin, 'calls.log'), 'utf8').split('\n'), [
    'pane list ',
    'workspace create --cwd',
    'tab rename t1',
    'pane wait-output p1',
    'tab close t1',
    '',
  ])
})

const panes = (...listed: [workspace: string, cwd: string][]) =>
  JSON.stringify({
    result: { panes: listed.map(([workspace_id, cwd]) => ({ workspace_id, cwd })) },
  })

test('startSession opens the run as a tab in the first workspace with a pane at the clone itself', async (t) => {
  t.after(() => delete process.env.PANES)
  process.env.PANES = panes(['wK', join(bin, 'apps/kanban')], ['wA', bin], ['wB', bin])
  const started = await startSession(review(), bin)
  assert.equal(started.ok && started.tab, 'wA:t2')
})

test('startSession finds the repo workspace through a symlink in the clone path', async (t) => {
  const link = `${bin}-link`
  symlinkSync(bin, link)
  t.after(() => {
    rmSync(link)
    delete process.env.PANES
  })
  process.env.PANES = panes(['wA', bin])
  const started = await startSession(review(), link)
  assert.equal(started.ok && started.tab, 'wA:t2')
})

test('startSession closes only the run tab when a launch in the repo workspace fails', async (t) => {
  t.after(() => {
    delete process.env.PANES
    delete process.env.WAIT_EXIT
  })
  process.env.PANES = panes(['wA', bin])
  process.env.WAIT_EXIT = '1'
  writeFileSync(join(bin, 'calls.log'), '')
  assert.equal((await startSession(review(), bin)).ok, false)
  assert.deepEqual(readFileSync(join(bin, 'calls.log'), 'utf8').split('\n'), [
    'pane list ',
    'tab create --workspace',
    'tab rename wA:t2',
    'pane wait-output p2',
    'tab close wA:t2',
    '',
  ])
})

test('startSession opens a workspace named for the repo when no pane sits at the clone itself', async (t) => {
  t.after(() => delete process.env.PANES)
  process.env.PANES = panes(['wA', join(bin, '.claude/worktrees/review-pr-12')])
  writeFileSync(join(bin, 'workspace.log'), '')
  const started = await startSession(review(), bin)
  assert.equal(started.ok && started.tab, 't1')
  assert.equal(readFileSync(join(bin, 'workspace.log'), 'utf8'), `${basename(bin)}\n`)
})

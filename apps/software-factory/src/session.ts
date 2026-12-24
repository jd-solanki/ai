import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { realpath } from 'node:fs/promises'
import { basename } from 'node:path'

// Where the factory server listens, for GitHub and for a session's run reports.
// Two factories on one computer need a port each. Not `PORT`: a run would inherit it, and its dev server would take it.
export const PORT = Number(process.env.FACTORY_PORT || 3456)

// The label a work item carries while it waits on a human after a run.
export const HANDED_BACK = 'agent:handed-back'

// The experimental pipeline's trigger label: one session that picks the work a pull request needs.
export const SHEPHERD = 'agent:shepherd'

// The label Renovate puts on a dependency update, set in the served repo's Renovate `labels`.
export const DEPENDENCY_UPDATE = '⬆️ Renovate'

const TRIGGERS = [
  {
    event: 'issues',
    label: 'agent:implement',
    emoji: '🏗️',
    requiresOneOf: ['issue:spec'],
    skill: 'implement-spec',
    effort: 'medium',
  },
  {
    event: 'pull_request',
    label: 'agent:review',
    emoji: '🔍',
    skill: 'review-pr',
    effort: 'high',
    allow: ['Bash(gh pr edit:*)'],
    instructions:
      "Once the round is saved: a dry round is the approval, so rewrite the pull request body in the shape /create-pr gives one, keeping every Closes line. A body Renovate wrote stays as it is: its release notes are the Upgrader's spec.",
  },
  {
    event: 'pull_request',
    label: 'agent:fix',
    emoji: '🩹',
    skill: 'implement',
    effort: 'medium',
    instructions:
      "The work is the unresolved threads the pull request's last review or QA round opened or replied to. Check the pull request out detached: its branch may be checked out in another worktree. Before fixing a thread, confirm its problem still holds in the current code: one that no longer does, or that you cannot fix, gets a reply saying why, naming anything a human must do or decide, and stays unresolved. Each fix is its own commit, with a Conventional Commit subject naming the fix and no Closes footer. Push to the pull request's branch and resolve each thread you fixed.",
  },
  {
    event: 'pull_request',
    label: 'agent:upgrade',
    emoji: '⬆️',
    requiresOneOf: [DEPENDENCY_UPDATE],
    skill: 'implement',
    effort: 'medium',
    instructions:
      "The work is upgrading the code for the dependency update this pull request makes: leave the code as it would read had it been written against the new versions. The release notes in the pull request body are the spec; follow their links where they defer to a migration guide. Check the pull request out detached: its branch may be checked out in another worktree. Each change is its own commit, with a Conventional Commit subject; an update the code needs nothing from gets no commit. Search this repository's open issues and pull requests for the upstream issues and pull requests the release notes name. Comment on each match, not on this pull request, linking this pull request and saying what the release changes for it. A commit that does an open issue's work ends with Closes <owner>/<repo>#<n>, so the merge closes it; never close one yourself, and an issue the release does not make doable gets a comment at most. Push your commits to the pull request's branch, then, as your last step, comment on this pull request with what you changed or why nothing needed to.",
  },
  {
    event: 'pull_request',
    label: 'agent:verify',
    emoji: '🧪',
    skill: 'verify-pr',
    effort: 'medium',
    // The skill ticks the scenarios that passed in the pull request body, and replaces its QA
    // comment: gh attaches media only to a comment it creates.
    allow: ['Bash(gh pr edit:*)', 'Bash(gh api -X DELETE repos/*/issues/comments/*)'],
  },
  // The experimental pipeline: one session picks the review, fix and QA work a change needs. Its stop is checked like any other.
  {
    event: 'pull_request',
    label: SHEPHERD,
    emoji: '🐑',
    skill: 'shepherd-pr',
    effort: 'high',
    allow: [
      'Bash(gh pr edit:*)',
      'Bash(gh pr ready:*)',
      'Bash(gh api -X DELETE repos/*/issues/comments/*)',
      'Bash(gh api -X PATCH repos/*/issues/comments/*)',
    ],
    instructions:
      "Your subagents push fixes to the pull request's branch, reply to and resolve its review threads, post reviews and comments on it, edit its body, and delete and post its QA comment, as the briefs say. Mark the pull request ready with gh pr ready only when a QA scenario about to run needs the preview a draft does not build. Never mark it ready as your last step: the factory does, once the review is dry and QA passes on the head.",
  },
]

interface Subject {
  number: number
  title: string
  html_url: string
  labels: { name: string }[]
  head?: { sha: string; ref?: string; repo?: { full_name: string } | null }
  merged?: boolean
}

export interface WebhookPayload {
  action?: string
  label?: { name: string }
  sender?: { login: string }
  repository: { name: string; full_name: string }
  issue?: Subject
  pull_request?: Subject
}

// What a run's hand-off reads GitHub for.
export interface WorkItem {
  trigger: string
  kind: 'issue' | 'pr'
  url: string
  repo: string
  number: number
  sender: string
  // The upgrade's head before the run, so its end can tell whether it pushed.
  head?: string
  dependencyUpdate?: boolean
  claimedAt: string
}

// No harness's flags: each adapter builds its host's form. Core Loop has no allow list, so it only asks its chat to use `allow`.
export interface Launch {
  skill: string
  brief: string
  effort: string
  allow: string[]
  worktree: string
  name: string
  tabLabel: string
  // A session reports to the server under it; anyone who can reach the server could otherwise end a run.
  token: string
  work: WorkItem
  claim: string[]
  release: string[]
}

const worktreeFor = (skill: string, number: number | string) => `${skill}-${number}`

// Every worktree the runs behind a merged pull request could have worked in, its spec's included.
export function worktreesOf({ repository, pull_request }: WebhookPayload): string[] {
  if (!pull_request) return []
  const { number, head } = pull_request
  // A fork can name its branch after any spec.
  const spec =
    head?.repo?.full_name === repository.full_name && /^spec\/(\d+)$/.exec(head.ref ?? '')?.[1]
  return TRIGGERS.flatMap(({ event, skill }) => {
    const workItem = event === 'issues' ? spec : number
    return workItem ? [worktreeFor(skill, workItem)] : []
  })
}

export function launchFor(
  event: string,
  payload: WebhookPayload,
): Launch | { skip: string; unlabel?: string[] } {
  const subject = payload.issue ?? payload.pull_request
  if (payload.action !== 'labeled' || !subject || !payload.sender)
    return { skip: 'Not a label applied to a work item' }
  const trigger = TRIGGERS.find((t) => t.event === event && t.label === payload.label?.name)
  if (!trigger) return { skip: `Not a trigger label for ${event}` }
  if (trigger.requiresOneOf && !subject.labels.some((l) => trigger.requiresOneOf.includes(l.name)))
    return { skip: `Work item lacks ${trigger.requiresOneOf.join(' or ')}` }

  const url = subject.html_url
  const working = trigger.label.replace(/e?$/, 'ing')
  const kind = payload.issue ? 'issue' : 'pr'
  const edit = [kind, 'edit', url]
  // The Shepherd and the pipeline never hold one pull request at once: each would push and post over the other.
  const holds = (name: string) =>
    name === working ||
    (trigger.label === SHEPHERD ? /^agent:\w+ing$/.test(name) : name === `${SHEPHERD}ing`)
  const held = subject.labels.find((l) => holds(l.name))
  // A trigger label left on the work item could not be applied again.
  if (held)
    return {
      skip: `Work item already carries ${held.name}`,
      unlabel: [...edit, '--remove-label', trigger.label],
    }

  const name = `${trigger.label} ${payload.repository.name}#${subject.number}`
  const mention = `@${payload.sender.login}`
  const token = randomUUID()
  // A wrap-up comment beside the skill's own record repeats it, once per round.
  const instructions =
    `You run unattended for the software factory: nobody reads this terminal or answers a question asked in it. ${mention} applied ${trigger.label}: anything they must do or decide goes in what your skill writes on ${url}, mentioning them. Post nothing there beyond what your skill and these instructions write. ${trigger.instructions ?? ''}`.trimEnd()
  // In the prompt, not the system prompt: auto mode counts only the prompt as a request, so it refused the writes the instructions ask for.
  const brief = `${url} <factory-instructions>${instructions}</factory-instructions>`
  return {
    skill: trigger.skill,
    brief,
    effort: trigger.effort,
    allow: trigger.allow ?? [],
    // Concurrent sessions in one checkout clobber each other; a re-trigger reuses its worktree.
    worktree: worktreeFor(trigger.skill, subject.number),
    name,
    // A title is anyone's text bound for the owner's terminal: control characters must not reach it.
    // Shaped like the dotfiles' tab-title mod's labels, with an emoji per trigger apart from its 🔀 and 🛠️, so a run's tab says which agent holds it.
    tabLabel: `${trigger.emoji} #${subject.number} ${subject.title.replace(/\p{Cc}/gu, '')}`,
    token,
    work: {
      trigger: trigger.label,
      kind,
      url,
      repo: payload.repository.full_name,
      number: subject.number,
      sender: payload.sender.login,
      head: subject.head?.sha,
      dependencyUpdate: subject.labels.some((l) => l.name === DEPENDENCY_UPDATE),
      claimedAt: new Date().toISOString(),
    },
    claim: [
      ...edit,
      '--remove-label',
      trigger.label,
      '--remove-label',
      HANDED_BACK,
      '--add-label',
      working,
    ],
    release: [...edit, '--remove-label', working],
  }
}

export const claudeArgs = ({ skill, brief, effort, allow, worktree, name, token }: Launch) => [
  '--name',
  name,
  '--worktree',
  worktree,
  '--model',
  'opus',
  '--effort',
  effort,
  // Every trigger's `allow` and instructions assume auto mode, whatever the owner's default is.
  '--permission-mode',
  'auto',
  // A repo's `.mcp.json` opens a question on screen, and nobody is there to answer it.
  '--strict-mcp-config',
  '--settings',
  JSON.stringify({
    hooks: hooks(token),
    permissions: { allow },
    // The owner's `baseRef: head` would branch from whatever the clone has checked out, skills and all.
    worktree: { baseRef: 'fresh' },
  }),
  `/${skill} ${brief}`,
]

// The server decides how a run ends: each hook only hands it the hook's input.
function hooks(token: string) {
  const report = (hook: string, curlFlags = '-sS') => [
    {
      hooks: [
        {
          type: 'command',
          command: `curl ${curlFlags} --data-binary @- http://localhost:${PORT}/runs/${token}/${hook}`,
          timeout: 60,
        },
      ],
    },
  ]
  return {
    // A turn's start keeps a clean stop from ending the run. Its hook's output joins the prompt, so the reply is dropped.
    UserPromptSubmit: report('UserPromptSubmit', '-sS -o /dev/null'),
    Stop: report('Stop'),
    StopFailure: report('StopFailure'),
    SessionEnd: report('SessionEnd'),
  }
}

// A session host hands its command to a shell; the prompt and settings must each reach claude as one argument.
const shell = (args: string[]) => args.map((arg) => `'${arg.replaceAll("'", `'\\''`)}'`).join(' ')

// `claude-use`'s choice of account, relative to home, and the config dir it names as `<dir>-<account>`, or the dir alone for the default.
export const claudeAccountState = '.local/state/claude-account'
export const claudeConfigDir = '.claude'

// What every session host with tabs runs in one. A claude that exits before its hooks load reports nothing, so the shell reports its end.
// Retried: a claude that exits at once can report before its run registers. After a normal end it finds no run and gives up within seconds.
// The Claude account is the one `claude-use` picked last, read per run: a host's sh loads no profile, and hc keeps the environment it started with.
// Its year-long `claude setup-token` token is read for the same reason; an account with none saved uses its `/login`.
export const sessionCommand = (launch: Launch) =>
  `a=$(cat "$HOME/${claudeAccountState}" 2>/dev/null); [ -n "$a" ] && export CLAUDE_CONFIG_DIR="$HOME/${claudeConfigDir}-$a"; t=$(cat "\${CLAUDE_CONFIG_DIR:-$HOME/${claudeConfigDir}}/.oauth-token" 2>/dev/null); [ -n "$t" ] && export CLAUDE_CODE_OAUTH_TOKEN="$t"; ${shell(['claude', ...claudeArgs(launch)])}; curl -fsS --retry 5 --retry-all-errors --retry-delay 1 -X POST http://localhost:${PORT}/runs/${launch.token}/SessionEnd`

// `fresh` branches from origin/HEAD: it moves only on a fetch, and follows a changed default branch only on set-head.
export async function refreshClone(cwd: string) {
  await run('git', ['fetch', 'origin'], cwd)
  await run('git', ['remote', 'set-head', 'origin', '--auto'], cwd)
}

interface Outcome {
  ok: boolean
  output: string
}

export interface SessionHost {
  startSession: typeof startSession
  closeTab: typeof closeTab
  // For a host that runs no hooks: what its own report of a chat's end stands for.
  readChatEnd?: (body: Buffer) => { hook: string; body: Buffer } | undefined
  isStarting?: (token: string) => boolean
  removeWorktrees: (cwd: string, names: string[]) => Promise<Outcome>
}

export function run(
  file: string,
  args: string[],
  cwd?: string,
): Promise<Outcome & { stdout: string }> {
  return new Promise((resolve) => {
    execFile(file, args, { cwd }, (error, stdout, stderr) =>
      // A missing binary prints nothing. Its code says why; its message would repeat the whole command line.
      resolve({
        ok: !error,
        stdout,
        output: stdout + stderr || (error ? `${file} failed: ${error.code ?? error.signal}` : ''),
      }),
    )
  })
}

function isRunning(pid: number) {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}

// For every host that runs `claude --worktree`. git refuses to remove a worktree with uncommitted changes, so unsaved work stays.
export const removeWorktrees: SessionHost['removeWorktrees'] = async (cwd, names) => {
  const listed = await run('git', ['worktree', 'list', '--porcelain'], cwd)
  if (!listed.ok) return listed
  const failures: string[] = []
  for (const entry of listed.stdout.split('\n\n')) {
    const path = /^worktree (.*)$/m.exec(entry)?.[1]
    if (!path || !names.some((name) => path.endsWith(`/.claude/worktrees/${name}`))) continue
    // Claude Code locks a session's worktree under its pid, and a session ended with its tab leaves the lock.
    const pid = /^locked .*\(pid (\d+)/m.exec(entry)?.[1]
    if (pid && !isRunning(Number(pid))) await run('git', ['worktree', 'unlock', path], cwd)
    const removed = await run('git', ['worktree', 'remove', path], cwd)
    if (!removed.ok) failures.push(removed.output.trim())
  }
  return { ok: !failures.length, output: failures.join('\n') }
}

// The repo workspace is the first herdr lists with a pane at the clone itself: a pane in a worktree or subfolder does not count.
async function findRepoWorkspace(clone: string): Promise<string | undefined> {
  const listed = await run('herdr', ['pane', 'list'])
  try {
    const panes: { cwd: string; workspace_id: string }[] = JSON.parse(listed.stdout).result.panes
    // herdr reports a pane's cwd with symlinks resolved.
    const realClone = await realpath(clone)
    return panes.find((pane) => pane.cwd === realClone)?.workspace_id
  } catch {
    // A herdr that is down, or a clone that is gone, fails the create that follows, which reports it.
    return undefined
  }
}

// A herdr tab puts the session in the owner's agent list; herdr must be running.
export async function startSession(
  launch: Launch,
  cwd: string,
): Promise<(Outcome & { ok: false }) | (Outcome & { ok: true; tab: string })> {
  await refreshClone(cwd)
  const workspace = await findRepoWorkspace(cwd)
  // The clone sits at `<owner>/<repo>`, so a workspace the factory opens is named for the repo, as the owner names theirs.
  const createArgs = workspace
    ? ['tab', 'create', '--workspace', workspace, '--cwd', cwd, '--no-focus']
    : ['workspace', 'create', '--cwd', cwd, '--label', basename(cwd), '--no-focus']
  const created = await run('herdr', createArgs)
  let pane: { pane_id: string; tab_id: string }
  try {
    // A warning on stderr must not break the parse.
    pane = JSON.parse(created.stdout).result.root_pane
    if (!pane.pane_id) throw new Error('no root pane')
  } catch {
    // Thrown, it would crash the server with the claim held.
    return { ok: false, output: `herdr ${createArgs[0]} create: ${created.output}` }
  }
  // A new tab is labelled with its number; a rename herdr refuses only costs the label.
  await run('herdr', ['tab', 'rename', pane.tab_id, launch.tabLabel])
  // A command typed before the shell's prompt is up loses its Enter.
  const prompt = await run('herdr', [
    'pane',
    'wait-output',
    pane.pane_id,
    '--regex',
    '\\S',
    '--timeout',
    '10000',
  ])
  // `agent start` waits until claude is ready for input, which a session working on its prompt never is.
  const started = prompt.ok
    ? await run('herdr', ['pane', 'run', pane.pane_id, sessionCommand(launch)])
    : prompt
  if (started.ok) return { ...started, ok: true, tab: pane.tab_id }
  // The claim is released on failure, so a session that came up late must not run unclaimed.
  const failed = `herdr pane ${prompt.ok ? 'run' : 'wait-output'}: ${started.output}`
  const closed = await closeTab(pane.tab_id)
  if (closed.ok) return { ok: false, output: failed }
  // The tab may hold a session: its run keeps the claim until its end is reported.
  return {
    ok: true,
    tab: pane.tab_id,
    output: `${failed}\nherdr tab close: ${closed.output}`,
  }
}
// herdr closes a workspace with its last tab, so a workspace the factory opened goes with its run.
export async function closeTab(tab: string): Promise<Outcome> {
  const closed = await run('herdr', ['tab', 'close', tab])
  // A tab a human closed first is closed all the same.
  return { ...closed, ok: closed.ok || closed.output.includes('tab_not_found') }
}
// The owner's gh picks its account from the directory's git user.name, so a served repo's gh runs in its clone.
export const gh = (args: string[], cwd?: string) => run('gh', args, cwd)

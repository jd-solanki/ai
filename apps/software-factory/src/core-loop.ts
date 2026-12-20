import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type * as session from './session.ts'
import {
  claudeAccountState,
  claudeConfigDir,
  type Launch,
  PORT,
  refreshClone,
  run,
} from './session.ts'

// The session host adapter for Core Loop. It takes a prompt, not the `claude` command, and runs Claude Code with hooks off, so Core Loop itself reports the chat's end.

const chatGone = (output: string) => output.includes('No chat with id')

async function coreloop(...args: string[]) {
  const { ok, stdout, output } = await run('coreloop', [...args, '--output', 'json'])
  if (!ok) throw new Error(`coreloop ${args[0]} ${args[1]}: ${output.trim()}`)
  return JSON.parse(stdout)
}

// Adding a project Core Loop knows answers with the one it has.
const projectId = async (cwd: string): Promise<string> =>
  (await coreloop('projects', 'add', cwd)).after.id

// Core Loop can name the owner's worktree after its chat's title, in letters, digits and dashes: "/review-pr 12" gives `review-pr-12`. The dot keeps the two apart.
const worktreeName = (worktree: string) => `factory.${worktree}`

// Core Loop has no allow list per chat, so `allow` reaches it as a request, not a limit.
const allowed = (allow: string[]) =>
  allow.length
    ? `

This run is asked to use these commands, where * stands for any text:
${allow.map((rule) => `- ${rule.replace(/^Bash\((.*)\)$/, '$1').replace(/:\*$/, ' *')}`).join('\n')}`
    : ''

// Core Loop's chats lack the Skill tool some of the pipeline's skills still name.
const chatPrompt = ({ skill, brief, allow }: Pick<Launch, 'skill' | 'brief' | 'allow'>) =>
  `/${skill} ${brief}

This session is a Core Loop chat. Where a skill calls the Skill tool, call load-skill.${allowed(allow)}`

// The account `claude-use` picked last, matched to Core Loop's by the config dir both name.
async function pickOpus() {
  const picked = await readFile(join(homedir(), claudeAccountState), 'utf8').catch(() => '')
  const defaultDir = join(homedir(), claudeConfigDir)
  const configDir = picked.trim() ? `${defaultDir}-${picked.trim()}` : defaultDir
  const { accounts }: { accounts: { kind: string; folder?: string; source: string }[] } =
    await coreloop('claudeCode', 'status')
  // Core Loop gives no folder for the default dir. A `separate` account is signed in inside Core Loop alone.
  const account = accounts.find(
    ({ kind, folder = defaultDir }) => kind === 'current' && folder === configDir,
  )
  if (!account) throw new Error(`coreloop claudeCode status: no account on ${configDir}`)
  const {
    models,
    errors,
  }: {
    models: { source: string; id: string; family?: string; releaseDate?: string }[]
    errors?: unknown[]
  } = await coreloop('models', 'list')
  const [opus] = models
    .filter(({ source, family }) => source === account.source && family === 'claude-opus')
    .sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''))
  if (!opus) {
    const reason = errors?.length ? ` ${JSON.stringify(errors)}` : ''
    throw new Error(`coreloop models list: no Opus model on ${configDir}${reason}`)
  }
  return { source: opus.source, id: opus.id }
}

// A chat that fails at once can report its end before its run registers, and Core Loop retries only a refusal it reads as temporary.
const starting = new Set<string>()
export const isStarting = (token: string) => starting.has(token)

export const startSession: typeof session.startSession = async (launch, cwd) => {
  starting.add(launch.token)
  try {
    await refreshClone(cwd)
    const chat = {
      title: launch.tabLabel,
      prompt: chatPrompt(launch),
      folderId: await projectId(cwd),
      worktreeName: worktreeName(launch.worktree),
      accessMode: 'auto',
      model: await pickOpus(),
      reasoning: launch.effort,
      notifyUrl: `http://localhost:${PORT}/runs/${launch.token}/ChatEnd`,
    }
    const { started } = await coreloop(
      'chats',
      'start',
      '--json',
      JSON.stringify({ chats: [chat] }),
    )
    return { ok: true, output: '', tab: started[0].id }
  } catch (error) {
    // Thrown, it would crash the server with the claim held.
    return { ok: false, output: String(error) }
  } finally {
    starting.delete(launch.token)
  }
}

// The hook report a chat's state stands for, or undefined while its run goes on: a chat that needs its owner keeps its run, as a permission dialog does in a terminal.
export function readChatEnd(body: Buffer): { hook: string; body: Buffer } | undefined {
  const { status, text }: { status: string; text: string } = JSON.parse(body.toString())
  if (status === 'completed') return { hook: 'Stop', body }
  if (status === 'failed') return { hook: 'StopFailure', body: Buffer.from(text) }
  if (['cancelled', 'interrupted', 'deleted'].includes(status)) return { hook: 'SessionEnd', body }
}

// Stopping ends the chat's turn, subagents and jobs. The chat itself stays, settled, for the owner to read.
export const closeTab: typeof session.closeTab = async (tab) => {
  const stopped = await run('coreloop', ['chats', 'stop', tab])
  // A chat that won't settle only stays in the sidebar.
  if (stopped.ok) await run('coreloop', ['chats', 'settle', tab])
  return { ...stopped, ok: stopped.ok || chatGone(stopped.output) }
}

// One by one, by name: `worktrees cleanup` would take the owner's own worktrees too.
// shortcut: Core Loop refuses a worktree whose chat still works, so a pull request merged mid-run leaves that one behind, remove it at the run's end if they pile up.
export const removeWorktrees: NonNullable<session.SessionHost['removeWorktrees']> = async (
  cwd,
  names,
) => {
  const failures: string[] = []
  try {
    const worktrees: { id: string; path: string; branch: string | null }[] = await coreloop(
      'worktrees',
      'list',
      await projectId(cwd),
    )
    for (const { id, path, branch } of worktrees) {
      // The branch is the name after the prefix the owner set in Core Loop.
      if (!names.some((name) => branch?.endsWith(worktreeName(name)))) continue
      try {
        // Core Loop deletes only an archived worktree, and archives one with ignored files only when each is named.
        const ignored = await run(
          'git',
          ['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory'],
          path,
        )
        const discardIgnoredPaths = ignored.stdout.split('\0').filter(Boolean)
        const discard = JSON.stringify({ id, action: 'discard', discardIgnoredPaths })
        const { state } = await coreloop('worktrees', 'finish', '--json', discard, '--yes')
        if (state !== 'removed')
          await coreloop('worktrees', 'delete', '--json', JSON.stringify({ id }), '--yes')
      } catch (error) {
        failures.push(`${branch}: ${error}`)
      }
    }
  } catch (error) {
    failures.push(String(error))
  }
  return { ok: !failures.length, output: failures.join('\n') }
}

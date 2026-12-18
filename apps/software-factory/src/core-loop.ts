import { setTimeout as sleep } from 'node:timers/promises'
import { NEXT_TURN_WAIT_MS } from './run-end.ts'
import type * as session from './session.ts'
import { type Launch, PORT, refreshClone, run } from './session.ts'

// The session host adapter for Core Loop. It takes a prompt, not the `claude` command, and runs Claude Code with hooks off, so the adapter builds the launch and reports the run's end itself.

// A subagent that just ended starts the chat's next turn a moment later, so an end counts only when a check this long after it finds the chat already ended. Two checks also outlast the server's wait after a Stop, which a second Stop would cancel.
const CHECK_INTERVAL_MS = NEXT_TURN_WAIT_MS
// An idle chat's `chats wait` answers in about 0.35 s; one that took longer saw the chat run, so its end is new.
const PROMPT_ANSWER_MS = 2000

const chatGone = (output: string) => output.includes('No chat with id')

async function coreloop(...args: string[]) {
  const { ok, stdout, output } = await run('coreloop', [...args, '--output', 'json'])
  if (!ok) throw new Error(`coreloop ${args[0]} ${args[1]}: ${output.trim()}`)
  return JSON.parse(stdout)
}

// Core Loop's chats lack the Skill tool some of the pipeline's skills still name.
const chatPrompt = ({ skill, brief }: Pick<Launch, 'skill' | 'brief'>) =>
  `/${skill} ${brief}

This session is a Core Loop chat. Where a skill calls the Skill tool, call load-skill.`

export const startSession: typeof session.startSession = async (launch, cwd) => {
  await refreshClone(cwd)
  try {
    // Adding a project Core Loop knows answers with the one it has.
    const project = await coreloop('projects', 'add', cwd)
    const { models, errors }: { models: { source: string; id: string }[]; errors?: unknown[] } =
      await coreloop('models', 'list')
    // Listed newest first.
    const opus = models.find(
      ({ source, id }) => source.startsWith('claude-code:') && id.startsWith('claude-opus-'),
    )
    if (!opus) {
      const reason = errors?.length ? ` ${JSON.stringify(errors)}` : ''
      throw new Error(`coreloop models list: no Claude Code account with an Opus model${reason}`)
    }
    const chat = {
      title: launch.tabLabel,
      prompt: chatPrompt(launch),
      folderId: project.after.id,
      worktree: true,
      model: { source: opus.source, id: opus.id },
      reasoning: launch.effort,
    }
    const { started } = await coreloop(
      'chats',
      'start',
      '--json',
      JSON.stringify({ chats: [chat] }),
    )
    const { id } = started[0]
    void watchChat(id, launch.token)
    return { ok: true, output: '', tab: id }
  } catch (error) {
    // Thrown, it would crash the server with the claim held.
    return { ok: false, output: String(error) }
  }
}

// The hook report a chat's state stands for, or undefined while its run goes on.
async function readEnd(chat: string): Promise<{ hook: string; body: string } | undefined> {
  try {
    const [{ status, text }] = await coreloop('chats', 'wait', '--ids', chat)
    if (status === 'failed') return { hook: 'StopFailure', body: text }
    if (['cancelled', 'interrupted', 'deleted'].includes(status))
      return { hook: 'SessionEnd', body: '' }
    // A chat that needs its owner keeps its run, as a permission dialog does in a terminal.
    if (status !== 'completed') return
    // `chats wait` answers only once the chat's background jobs have ended.
    return { hook: 'Stop', body: JSON.stringify({ background_tasks: [] }) }
  } catch (error) {
    // Core Loop may be restarting: only a chat it says is gone has ended.
    if (chatGone(String(error))) return { hook: 'SessionEnd', body: '' }
  }
}

// Reports a chat's end as Claude Code's hooks report a session's, until the server no longer knows the run.
export async function watchChat(
  chat: string,
  token: string,
  // Unreferenced, so a watch alone keeps no process alive.
  pause: () => Promise<unknown> = () => sleep(CHECK_INTERVAL_MS, undefined, { ref: false }),
) {
  let seen: string | undefined
  for (;;) {
    await pause()
    const asked = Date.now()
    const end = await readEnd(chat)
    const confirms = Date.now() - asked < PROMPT_ANSWER_MS
    if (!end || !confirms || end.hook !== seen) {
      seen = end?.hook
      continue
    }
    // Two more checks come before the next report: a second Stop within the server's own wait would cancel the first.
    seen = undefined
    const reported = await fetch(`http://localhost:${PORT}/runs/${token}/${end.hook}`, {
      method: 'POST',
      body: end.body,
    }).catch(() => undefined)
    if (reported?.status === 404) return
  }
}

// Stopping ends the chat's turn, subagents and jobs. The chat itself stays, for the owner to read.
export const closeTab: typeof session.closeTab = async (tab) => {
  const stopped = await run('coreloop', ['chats', 'stop', tab])
  return { ...stopped, ok: stopped.ok || chatGone(stopped.output) }
}

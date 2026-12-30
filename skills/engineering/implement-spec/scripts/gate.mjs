#!/usr/bin/env node
// Runs the repo's full checks once for each tree, one run at a time on this machine, and keeps the result.
// Whoever asks again for the same tree gets the kept result, so a verifier reads what the builder's run proved.
// usage: gate.mjs <run folder> [--again] -- <command> [args…]     from the worktree to check
//   writes gate-<tree>.json {tree, command, exits, seconds, log} and gate-<tree>.log in the run folder
//   --again runs a green tree once more, to test a suspicion that it is unsteady
// exit: the command's own. 2: bad usage, or a worktree with uncommitted changes, whose result would belong to no tree.
import { spawn, spawnSync } from 'node:child_process'
import { appendFileSync, closeSync, existsSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const WAIT_LIMIT = 3 * 60 * 60_000
const split = process.argv.indexOf('--')
const [folder, flag] = process.argv.slice(2, split < 0 ? undefined : split)
const [command, ...args] = split < 0 ? [] : process.argv.slice(split + 1)
const stop = (text) => {
  console.error(text)
  process.exit(2)
}
if (!command || !existsSync(folder ?? '') || (flag && flag !== '--again'))
  stop('usage: gate.mjs <run folder> [--again] -- <command> [args…]')

const git = (...a) => spawnSync('git', a, { encoding: 'utf8' }).stdout.trim()
if (git('status', '--porcelain')) stop('commit first: the worktree has uncommitted changes')
const tree = git('rev-parse', 'HEAD^{tree}')
const file = join(folder, `gate-${tree}.json`)
const log = join(folder, `gate-${tree}.log`)
const line = [command, ...args].join(' ')
const kept = () => {
  const found = existsSync(file) && JSON.parse(readFileSync(file, 'utf8'))
  return found && found.command === line ? found : undefined
}
const say = (result, how) => {
  const { exits } = result
  const isUnsteady = exits.includes(0) && exits.some((e) => e !== 0)
  console.log(
    `${how}: exit ${exits.at(-1)} for tree ${tree.slice(0, 8)}, ${result.seconds}s, log ${log}` +
      (isUnsteady ? `\nUNSTEADY: the same tree gave exits ${exits.join(', ')}. Find the test that wavers.` : ''),
  )
  process.exit(exits.at(-1))
}

// The folder above every run: two specs on one machine share its cores.
const lock = join(dirname(join(folder, '.')), 'gate.lock')
const isAlive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}
async function take() {
  const until = Date.now() + WAIT_LIMIT
  while (Date.now() < until) {
    try {
      const fd = openSync(lock, 'wx')
      appendFileSync(fd, String(process.pid))
      closeSync(fd)
      return
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
      const pid = Number(existsSync(lock) ? readFileSync(lock, 'utf8') : 0)
      // An empty lock is one that its owner is writing right now.
      // shortcut: two waiters that read one dead pid within milliseconds can both take the lock, so two
      // runs share the machine. Use an OS file lock once that is ever seen.
      if (pid && !isAlive(pid)) rmSync(lock, { force: true })
      else await sleep(1000)
    }
  }
  stop(`another full run held ${lock} for ${WAIT_LIMIT / 60_000} minutes`)
}

const isAgain = flag === '--again'
if (!isAgain && kept()?.exits.at(-1) === 0) say(kept(), 'kept')
await take()
const free = () => rmSync(lock, { force: true })
process.on('exit', free)
// The run that held the lock may have been this tree's.
if (!isAgain && kept()?.exits.at(-1) === 0) say(kept(), 'kept')

const started = Date.now()
const out = openSync(log, 'w')
const child = spawn(command, args, { stdio: ['ignore', out, out] })
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    child.kill(signal)
    process.exit(130)
  })
const exit = await new Promise((resolve) => {
  child.on('error', (error) => {
    appendFileSync(log, `${error.message}\n`)
    resolve(127)
  })
  child.on('exit', (code) => resolve(code ?? 1))
})
const result = {
  tree,
  command: line,
  exits: [...(kept()?.exits ?? []), exit],
  seconds: Math.round((Date.now() - started) / 1000),
  log,
}
writeFileSync(file, JSON.stringify(result, null, 2))
if (exit !== 0) console.log(readFileSync(log, 'utf8').trimEnd().split('\n').slice(-40).join('\n'))
say(result, 'ran')

#!/usr/bin/env node
// Puts one fault at a time into the code and sees whether the tests notice. The code is restored after each.
// usage: break.mjs <faults.json> -- <test command> [args…]     from a worktree with no uncommitted changes
//   faults.json: [{ "name": "…", "file": "path", "find": "text that stands there once", "replace": "the fault" }]
//   Runs the tests once on the whole code first: a red start proves nothing.
//   writes <faults.json>.log, each fault's output. Read it: a fault that only breaks the syntax counts as caught too.
// exit 0: every fault was caught. exit 1: at least one was missed. exit 2: it could not run, prints why.
import { spawn, spawnSync } from 'node:child_process'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'

const split = process.argv.indexOf('--')
const [list] = process.argv.slice(2, split < 0 ? undefined : split)
const [command, ...args] = split < 0 ? [] : process.argv.slice(split + 1)
const stop = (text) => {
  console.error(text)
  process.exit(2)
}
if (!list || !command) stop('usage: break.mjs <faults.json> -- <test command> [args…]')
const faults = JSON.parse(readFileSync(list, 'utf8'))
if (spawnSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).stdout.trim())
  stop('commit first: the worktree has uncommitted changes')
for (const { name, file, find, replace } of faults) {
  const count = readFileSync(file, 'utf8').split(find).length - 1
  if (count !== 1) stop(`${name}: "find" stands ${count} times in ${file}, not once`)
  if (find === replace) stop(`${name}: "replace" changes nothing`)
}

const log = `${list}.log`
writeFileSync(log, '')
let restore = () => {}
process.on('exit', () => restore())
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(2))
const test = (name) =>
  new Promise((resolve) => {
    let output = ''
    const child = spawn(command, args)
    child.stdout.on('data', (chunk) => (output += chunk))
    child.stderr.on('data', (chunk) => (output += chunk))
    child.on('error', (error) => stop(error.message))
    child.on('close', (code) => {
      appendFileSync(log, `######## ${name}: exit ${code}\n${output}\n`)
      resolve(code)
    })
  })

if ((await test('the whole code')) !== 0) stop(`the tests are red before any fault, see ${log}`)
let missed = 0
for (const { name, file, find, replace } of faults) {
  const whole = readFileSync(file, 'utf8')
  restore = () => writeFileSync(file, whole)
  writeFileSync(file, whole.replace(find, () => replace))
  const code = await test(name)
  restore()
  restore = () => {}
  if (code === 0) missed++
  console.log(`${code === 0 ? 'MISSED' : 'caught'} ${name}`)
}
console.log(`${faults.length - missed} of ${faults.length} caught, log ${log}`)
process.exit(missed ? 1 : 0)

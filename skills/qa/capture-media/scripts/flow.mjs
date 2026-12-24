#!/usr/bin/env node
// Run one flow in a clean browser, in one call: sign in from a saved state, hide dev tools, run the
// steps, record, compress, close.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const HELP = `Usage: node flow.mjs --url <page-url> --flow <file.js> --name <name> [options]

  --url <url>      The page the flow starts on.
  --flow <file>    The steps, one function: async (page, step) => { ... }
                     await step('Step 1: open the list')       names a step, a chapter in the video
                     await page.getByText('Saved').waitFor()   waits for a result, never for a time
                     await page.screenshot({ path: '/abs/list.png', fullPage: true })
                   What it returns is printed.
  --name <name>    Names the files.
  --out <dir>      Where the files go (default: the current folder).
  --state <file>   A saved sign-in (playwright-cli state-save) to start from.
  --size <WxH>     Viewport and video size (default: 1280x720).
  --record         Also write <name>.mp4 and <name>-sheet.png, 12 frames of it to look at once.
  --self-test      Check this script on planted pages.

Prints one JSON object: passed, the step it stopped at and why, each step with its second in the video,
the page's own errors, and the files. A failed flow leaves <name>-fail.png and <name>-fail.yml, which
names every control on the page. Exit 0: passed. 1: the flow failed. 2: it did not run.
Elements marked data-dev-tool are hidden. PLAYWRIGHT_MCP_BROWSER picks another browser.`

const LIMIT = 10_000_000
const TIME_ITSELF = '// waits for time itself:'

const quit = (message) => {
  console.error(message)
  process.exit(2)
}

const run = (command, args, options) => {
  const { status, stdout, stderr, error } = spawnSync(command, args, { encoding: 'utf8', ...options })
  if (error || status) throw new Error(`${command} ${args.find((arg) => !arg.startsWith('-'))}: ${error?.message ?? (stdout + stderr).trim().slice(0, 600)}`)
  return stdout
}

// Runs inside playwright-cli, which hands it the page alone, so all it needs is written into it.
const inBrowser = ({ flow, url, size, video, failShot }) => {
  const [width, height] = size.split('x').map(Number)
  return `async page => {
  const steps = [], errors = [], start = Date.now()
  const step = async title => {
    steps.push({ title, second: Math.round((Date.now() - start) / 100) / 10 })
    if (${!!video}) await page.screencast.showChapter(title, { duration: 600 })
  }
  page.setDefaultTimeout(15000)
  page.on('pageerror', e => errors.push(e.message.slice(0, 300)))
  page.on('console', m => m.type() === 'error' && errors.push(m.text().slice(0, 300)))
  await page.setViewportSize({ width: ${width}, height: ${height} })
  await page.context().addInitScript(() => document.addEventListener('DOMContentLoaded', () =>
    document.head.insertAdjacentHTML('beforeend', '<style>[data-dev-tool]{visibility:hidden!important}</style>')))
  if (${!!video}) {
    await page.screencast.start({ path: ${JSON.stringify(video)}, size: { width: ${width}, height: ${height} } })
    await page.screencast.showActions()
  }
  let outcome
  try {
    await page.goto(${JSON.stringify(url)})
    outcome = { passed: true, result: await (${flow})(page, step) }
  } catch (e) {
    outcome = { passed: false, stoppedAt: steps.at(-1)?.title ?? 'opening the page', why: e.message.replace(/\\u001b\\[\\d+m/g, '').slice(0, 600) }
    await page.screenshot({ path: ${JSON.stringify(failShot)} }).catch(() => {})
    outcome.page = await page.locator('body').ariaSnapshot().catch(() => '')
  }
  if (${!!video}) await page.screencast.stop()
  return { ...outcome, steps, errors: errors.slice(0, 10) }
}`
}

function runFlow({ url, flow, name, state, size, record, ...options }) {
  const out = resolve(options.out)
  mkdirSync(out, { recursive: true })
  const file = (suffix) => join(out, `${name}${suffix}`)
  const scratch = mkdtempSync(join(tmpdir(), 'flow-'))
  // A session name is shared by the whole machine, so without the pid two runs would drive one browser.
  const cli = (...args) => run('playwright-cli', [`-s=flow-${name}-${process.pid}`, ...args], { cwd: scratch })
  const video = record && join(scratch, 'v.webm')
  if (record && !spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' }).stdout?.includes('libx264')) throw new Error('needs ffmpeg with libx264')
  try {
    cli('open')
    if (state) cli('state-load', resolve(state))
    writeFileSync(join(scratch, 'flow.js'), inBrowser({ flow, url, size, video, failShot: file('-fail.png') }))
    const { page, ...outcome } = JSON.parse(cli('--raw', 'run-code', '--filename=flow.js'))
    if (page) writeFileSync(file('-fail.yml'), page)
    if (video) compress(video, file)
    return { ...outcome, files: ['-fail.png', '-fail.yml', '.mp4', '-sheet.png'].map(file).filter((path) => existsSync(path)) }
  } finally {
    // Always, a crash included: a session left open outlives the run that made it.
    try {
      cli('close')
    } catch {}
    rmSync(scratch, { recursive: true, force: true })
  }
}

function compress(video, file) {
  const ffmpeg = (...args) => run('ffmpeg', ['-loglevel', 'error', '-y', '-i', ...args])
  ffmpeg(video, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-movflags', '+faststart', file('.mp4'))
  if (statSync(file('.mp4')).size >= LIMIT) throw new Error(`${file('.mp4')} is over GitHub's 10 MB: record the flow as two`)
  const seconds = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file('.mp4')]))
  ffmpeg(file('.mp4'), '-vf', `fps=${12 / Math.max(seconds, 1)},scale=480:-2,tile=4x3`, '-frames:v', '1', file('-sheet.png'))
}

function selfTest() {
  const out = mkdtempSync(join(tmpdir(), 'flow-self-test-'))
  // The text comes 700 ms after the click: a flow that looks at once would miss it.
  const url = `data:text/html,${encodeURIComponent('<title>t</title><button onclick="setTimeout(() => document.body.append(\'Saved\'), 700)">Save</button><i data-dev-tool>x</i>')}`
  const base = { url, out, size: '800x600' }
  const save = `await step('Step 1: save'); await page.getByRole('button', { name: 'Save' }).click(); await page.getByText('Saved').waitFor()`
  const failures = []
  const check = (what, ok) => ok || failures.push(what)
  try {
    const passed = runFlow({ ...base, name: 'pass', record: true, flow: `async (page, step) => { ${save}; return await page.locator('i').isVisible() }` })
    check('a flow that waits for its result passes', passed.passed && passed.steps.length === 1)
    check('a dev tool is hidden', passed.result === false)
    check('a recording leaves a video and a sheet', passed.files.length === 2)
    const failed = runFlow({ ...base, name: 'fail', flow: `async (page, step) => { ${save}; await step('Step 2: undo'); await page.getByText('Undone').waitFor({ timeout: 500 }) }` })
    check('a flow that fails names its step', !failed.passed && failed.stoppedAt === 'Step 2: undo' && failed.why.includes('Undone'))
    check('a flow that fails leaves a screenshot and the names of its controls', failed.files.length === 2 && readFileSync(join(out, 'fail-fail.yml'), 'utf8').includes('button "Save"'))
    check('no session is left open', !run('playwright-cli', ['list']).includes(`-${process.pid}`))
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
  if (failures.length) quit(`self-test failed:\n- ${failures.join('\n- ')}`)
  console.log('self-test ok')
}

const string = { type: 'string' }
const flag = { type: 'boolean' }
const { values } = parseArgs({
  options: { url: string, flow: string, name: string, out: { ...string, default: '.' }, state: string, size: { ...string, default: '1280x720' }, record: flag, 'self-test': flag, help: flag },
})
if (values.help) console.log(HELP)
else if (values['self-test']) selfTest()
else {
  if (!values.url || !values.flow || !/^[\w-]+$/.test(values.name ?? '') || !/^\d+x\d+$/.test(values.size)) quit(HELP)
  // The semicolon a formatter adds would end the expression the flow is called in.
  const flow = readFileSync(values.flow, 'utf8').trim().replace(/;$/, '')
  const fixed = flow.split('\n').findIndex((line) => line.includes('waitForTimeout') && !line.includes(TIME_ITSELF))
  if (fixed >= 0) quit(`${values.flow}:${fixed + 1}: waits a fixed time. Wait for what the page shows (locator.waitFor, page.waitForURL, page.waitForResponse). When only time will do, end the line with "${TIME_ITSELF} <reason>".`)
  try {
    const outcome = runFlow({ ...values, flow })
    console.log(JSON.stringify(outcome, null, 2))
    process.exitCode = outcome.passed ? 0 : 1
  } catch (error) {
    quit(error.message)
  }
}

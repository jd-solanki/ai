// /blueprint's board, tested here because a skill folder ships whole to every install.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import {
  check,
  openBoard,
  parseCatalogue,
  serve,
} from '../skills/in-progress/blueprint/scripts/board.mjs'

const CATALOGUE = `
| Choice | Rows |
| --- | --- |
| The stored form | IO-01 |

### FL: Loops

| ID | Feature | Who has it | Depends on | Suggestion |
| --- | --- | --- | --- | --- |
| FL-05 | Each item | n8n | None | Core |
| FL-06 | Repeat until a \\| b | Sim | FL-05, LM-05 | Goal. Pages |

### LM: Limits

| ID | Feature | Behaviour | Who has it | Depends on | Suggestion |
| --- | --- | --- | --- | --- | --- |
| LM-05 | A loop that never ends | It stops | Zapier | None | Elsewhere: Agents |
| LM-09 | Spending limit | It stops | Zapier | LM-05 | Later |

## Best answers

| Row | What happens |
| --- | --- |
| FL-06 | It fails at the limit |
`
const FILE = 'docs/blueprints/flows.board.json'
const home = process.cwd()
let folder = ''

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'blueprint-board-'))
  process.chdir(folder)
  mkdirSync('docs/blueprints', { recursive: true })
  writeFileSync('catalogue.md', CATALOGUE)
})
afterEach(() => {
  process.chdir(home)
  rmSync(folder, { recursive: true })
})

const placed = () => JSON.parse(readFileSync(FILE, 'utf8')).cards
const broken = (/** @type {ReturnType<typeof openBoard>} */ { cards }) =>
  cards.flatMap(({ id, broken }) => broken.map((need) => `${id} needs ${need.id}`))

test('a row keeps its area and its details, whatever columns its table has', () => {
  const [, repeat, endless, ...rest] = parseCatalogue(CATALOGUE)
  assert.deepEqual(
    rest.map(({ id }) => id),
    ['LM-09'],
  )
  assert.equal(repeat.feature, 'Repeat until a \\| b')
  assert.equal(repeat.area, 'Loops')
  assert.deepEqual(endless, {
    id: 'LM-05',
    feature: 'A loop that never ends',
    area: 'Limits',
    details: {
      Behaviour: 'It stops',
      'Who has it': 'Zapier',
      'Depends on': 'None',
      Suggestion: 'Elsewhere: Agents',
    },
  })
})

test('a card starts where the catalogue suggests, and a doubt is for the user', () => {
  openBoard('flows', 'catalogue.md')
  assert.deepEqual(placed(), {
    'FL-05': 'Picked',
    'FL-06': 'Picked',
    'LM-05': 'Out',
    'LM-09': 'Decide',
  })
})

test('a new row joins the board, and no card that was placed moves', () => {
  openBoard('flows', 'catalogue.md').move(['FL-05'], 'Out')
  writeFileSync(
    'catalogue.md',
    CATALOGUE.replace('| FL-06', '| FL-07 | Parallel | n8n | None | Goal |\n| FL-06'),
  )
  openBoard('flows')
  assert.equal(placed()['FL-05'], 'Out')
  assert.equal(placed()['FL-07'], 'Picked')
})

test('a dependency breaks when it is out, or comes later than what needs it', () => {
  openBoard('flows', 'catalogue.md')
  const file = JSON.parse(readFileSync(FILE, 'utf8'))
  const place = (/** @type {Record<string, string>} */ cards) => {
    writeFileSync(FILE, JSON.stringify({ ...file, cards: { ...file.cards, ...cards } }))
    return broken(openBoard('flows'))
  }
  assert.deepEqual(place({}), ['FL-06 needs LM-05'])
  assert.deepEqual(place({ 'FL-06': 'Phase 1', 'FL-05': 'Phase 2', 'LM-05': 'Shipped' }), [
    'FL-06 needs FL-05',
  ])
  assert.deepEqual(place({ 'FL-06': 'Phase 10', 'FL-05': 'Phase 2', 'LM-05': 'Phase 9' }), [])
  assert.deepEqual(place({ 'FL-06': 'Out', 'FL-05': 'Out' }), [])
})

test('the check says in a few lines what the user moved since the last commit', () => {
  const git = (/** @type {string[]} */ ...args) => execFileSync('git', args, { stdio: 'pipe' })
  openBoard('flows', 'catalogue.md').move(['LM-05'], 'Picked')
  assert.equal(check('flows'), 'Decide 1 | Picked 3 | Shipped 0 | Out 0')
  git('init', '-q')
  git('add', '.')
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'x', '--no-verify')
  openBoard('flows').move(['FL-06', 'LM-09'], 'Out')
  assert.deepEqual(check('flows', 'Out').split('\n'), [
    'Decide 0 | Picked 2 | Shipped 0 | Out 2',
    'moved Picked -> Out: FL-06',
    'moved Decide -> Out: LM-09',
    'FL-06 Repeat until a \\| b',
    'LM-09 Spending limit',
  ])
})

test('a move from the page lands in the file, and a bad or foreign one changes nothing', async () => {
  openBoard('flows', 'catalogue.md')
  const server = serve('flows', 0)
  await once(server, 'listening')
  const address = server.address()
  const url = `http://127.0.0.1:${typeof address === 'object' ? address?.port : ''}`
  const move = (/** @type {unknown} */ body, type = 'application/json') =>
    fetch(`${url}/move`, {
      method: 'POST',
      headers: { 'content-type': type },
      body: JSON.stringify(body),
    })
  try {
    assert.equal((await move({ ids: ['FL-05', 'LM-09'], column: 'Out' })).status, 200)
    assert.equal(placed()['FL-05'], 'Out')
    assert.equal(placed()['LM-09'], 'Out')
    const before = placed()
    assert.equal((await move({ ids: ['FL-05'], column: 'Phase 7' })).status, 400)
    assert.equal((await move({ ids: ['FL-05', 'XX-01'], column: 'Picked' })).status, 400)
    assert.equal((await move({ ids: ['FL-05'], column: 'Picked' }, 'text/plain')).status, 415)
    assert.deepEqual(placed(), before)
    const { cards } = await (await fetch(`${url}/board`)).json()
    assert.equal(cards[0].column, 'Out')
  } finally {
    server.close()
    server.closeAllConnections()
  }
})

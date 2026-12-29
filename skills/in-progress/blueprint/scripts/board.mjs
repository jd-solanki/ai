// A blueprint's picks: docs/blueprints/<module>.board.json holds the column of each card. The user
// sees them as a Kanban with the catalogue's text. The agent reads the few lines of `check`.
// Run it at the root of the repository:
//   node board.mjs new <module> <catalogue.md>     make the file, each card where the catalogue suggests
//   node board.mjs check <module> [column]         counts, moves since the last commit, broken
//                                                  dependencies, and the cards of one column
//   node board.mjs move <module> <column> <ID>...  move cards
//   node board.mjs serve <module> [port]           show the board, which saves each move to the file
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'

const DECIDE = 'Decide'
const PICKED = 'Picked'
const SHIPPED = 'Shipped'
const OUT = 'Out'
const COLUMNS = {
  [DECIDE]: 'In or out? You say',
  [PICKED]: 'In, and in no phase yet',
  [SHIPPED]: 'People use it',
  [OUT]: 'Not for this Goal',
}

export function parseCatalogue(/** @type {string} */ markdown) {
  const cards = []
  let area = ''
  /** @type {string[]} */
  let names = []
  for (const line of markdown.split('\n')) {
    area = /^### [A-Z]{2}: (.+)$/.exec(line)?.[1] ?? area
    const cells = line.split(/(?<!\\)\|/).map((cell) => cell.trim())
    if (!line.startsWith('|')) names = []
    if (cells[1] === 'ID') names = cells
    // Another table of the catalogue may name the same IDs. Only one headed by ID holds the cards.
    if (!names.length || !/^[A-Z]{2}-\d{2,}$/.test(cells[1])) continue
    const row = Object.fromEntries(names.map((name, i) => [name, cells[i]]).filter(([name]) => name))
    const { ID: id, Feature: feature, ...details } = row
    cards.push({ id, feature, area, details })
  }
  return cards
}

export function suggestedColumn(/** @type {string} */ suggestion) {
  if (/^\W*(Core|Goal)\b/.test(suggestion)) return PICKED
  return /^\W*(Out|Elsewhere)\b/.test(suggestion) ? OUT : DECIDE
}

/** What a card cannot work without, when that is out or comes in a later phase than the card. */
export function brokenNeeds(
  /** @type {ReturnType<typeof parseCatalogue>[number]} */ card,
  /** @type {Record<string, string>} */ columnOf,
) {
  const order = (/** @type {string} */ column) =>
    column === SHIPPED ? 0 : Number(/^Phase (\d+)$/.exec(column)?.[1] ?? Infinity)
  const column = columnOf[card.id]
  if (column === OUT || column === DECIDE) return []
  return (card.details['Depends on']?.match(/[A-Z]{2}-\d{2,}/g) ?? [])
    .filter((id) => columnOf[id] === OUT || order(columnOf[id]) > order(column))
    .map((id) => ({ id, column: columnOf[id] }))
}

export function openBoard(/** @type {string} */ module, catalogue = '') {
  const file = join('docs/blueprints', `${module}.board.json`)
  const board = existsSync(file)
    ? JSON.parse(readFileSync(file, 'utf8'))
    : { catalogue, columns: COLUMNS, cards: {} }
  const cards = parseCatalogue(readFileSync(board.catalogue, 'utf8'))
  const save = () => writeFileSync(file, `${JSON.stringify(board, null, 2)}\n`)
  const added = cards.filter(({ id }) => !board.cards[id])
  for (const { id, details } of added) board.cards[id] = suggestedColumn(details.Suggestion)
  if (added.length) save()
  return {
    file,
    columns: board.columns,
    cards: cards.map((card) => ({
      ...card,
      column: board.cards[card.id],
      broken: brokenNeeds(card, board.cards),
    })),
    move(/** @type {string[]} */ ids, /** @type {string} */ column) {
      if (!board.columns[column] || ids.some((id) => !board.cards[id]))
        throw new Error('No such card or column')
      for (const id of ids) board.cards[id] = column
      save()
    },
  }
}

export function serve(/** @type {string} */ module, /** @type {number} */ port) {
  const page = join(import.meta.dirname, 'board.html')
  const server = createServer(async (request, response) => {
    const json = (/** @type {number} */ status, /** @type {unknown} */ body) =>
      response
        .writeHead(status, { 'content-type': 'application/json' })
        .end(JSON.stringify(body))
    try {
      // The file is read anew each time, since the agent changes it while the board is open.
      if (request.url === '/board') return json(200, { module, ...openBoard(module) })
      if (request.url !== '/move')
        return response
          .writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
          .end(readFileSync(page))
      // Another site's page can send a form here, but no JSON: that takes a leave we never give.
      if (request.headers['content-type'] !== 'application/json') return json(415, {})
      const { ids, column } = JSON.parse(Buffer.concat(await request.toArray()).toString())
      openBoard(module).move(ids, column)
      json(200, {})
    } catch (error) {
      json(400, { error: error instanceof Error ? error.message : String(error) })
    }
  })
  return server.listen(port, '127.0.0.1')
}

export function check(/** @type {string} */ module, listed = '') {
  const { file, columns, cards } = openBoard(module)
  const inside = (/** @type {string} */ name) => cards.filter(({ column }) => column === name)
  const committed = spawnSync('git', ['show', `HEAD:./${file}`], { encoding: 'utf8' })
  /** @type {Record<string, string>} */
  const before = committed.status === 0 ? JSON.parse(committed.stdout).cards : {}
  /** @type {Record<string, string[]>} */
  const moved = {}
  for (const { id, column } of cards)
    if (before[id] && before[id] !== column) (moved[`${before[id]} -> ${column}`] ??= []).push(id)
  return [
    Object.keys(columns)
      .map((name) => `${name} ${inside(name).length}`)
      .join(' | '),
    ...Object.entries(moved).map(([route, ids]) => `moved ${route}: ${ids.join(' ')}`),
    ...cards.flatMap(({ id, column, broken }) =>
      broken.map((need) => `broken ${id} (${column}) needs ${need.id} (${need.column})`),
    ),
    ...inside(listed).map(({ id, feature }) => `${id} ${feature}`),
  ].join('\n')
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  const [command, module, option, ...ids] = process.argv.slice(2)
  if (!module || !['new', 'check', 'move', 'serve'].includes(command)) {
    console.error('Say new, check, move or serve, and the module. The head of this file shows each.')
    process.exitCode = 1
  } else if (command === 'serve') {
    const port = Number(option ?? 4747)
    serve(module, port).on('listening', () => console.log(`http://localhost:${port}`))
  } else {
    if (command === 'new') openBoard(module, option)
    if (command === 'move') openBoard(module).move(ids, option)
    console.log(check(module, command === 'check' ? option : ''))
  }
}

import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { parseRateBook } from './xlsxTariff.js'
import { validateTariff } from './tariffFile.js'

// Ceník je důvěrný a v gitu není – bez něj se test přeskočí.
const xlsx = new URL('../../scripts/cennik-2025.xlsx', import.meta.url)
const json = new URL('../data/tariff.json', import.meta.url)
const has = existsSync(xlsx) && existsSync(json)

test('parser z Excelu dá totéž co Python skript', { skip: !has }, async () => {
  const { readSheet } = await import('read-excel-file/node')
  const rows = await readSheet(xlsx.pathname, 'New Rate book format')
  const parsed = parseRateBook(rows, 'cennik-2025.xlsx')
  validateTariff(parsed)
  assert.deepEqual(parsed, JSON.parse(readFileSync(json)))
})

test('parser odmítne list bez tabulky', () => {
  assert.throws(() => parseRateBook([['a', 'b']]), /From Country/)
})

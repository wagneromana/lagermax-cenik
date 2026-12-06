import nodeTest from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { calculate, chargeableWeight, validity } from './pricing.js'

// Ceník není v repozitáři (důvěrný) – bez src/data/tariff.json se testy přeskočí.
const file = new URL('../data/tariff.json', import.meta.url)
const has = existsSync(file)
const tariff = has ? JSON.parse(readFileSync(file)) : null
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100
const rowOf = (lane, kind) => tariff.lanes[lane].rows.find((x) => x.kind === kind)
const test = (name, fn) => nodeTest(name, { skip: !has }, fn)
const base = { fromCountry: 'CZ', toCountry: 'DE', kg: 500, distanceKm: 550 }

test('CZ→DE, 550 km, 500 kg: pásmo 600 km, řádek 301–500 kg', () => {
  const r = calculate(tariff, base)
  assert.equal(r.ok, true)
  // pásmo 600 km = sloupec H (50,100,200,...: B=50 … H=600); řádek 15 = 301–500 kg
  const row = tariff.lanes[0].rows.find((x) => x.row === 15)
  const rate = row.values[6]
  assert.equal(r.rate, rate)
  assert.equal(r.price, Math.round(((rate * 500) / 100) * 100) / 100)
})

test('minimální cena se použije u malé zásilky', () => {
  const r = calculate(tariff, { ...base, kg: 10, distanceKm: 40 })
  assert.equal(r.price, r2(rowOf(0, 'min').values[0]))
  assert.match(r.rule, /minimální/)
})

test('strop Alternativ maximal se použije u těžké zásilky', () => {
  const r = calculate(tariff, { ...base, kg: 15000, distanceKm: 30 })
  assert.equal(r.price, r2(rowOf(0, 'max').values[0]))
  assert.match(r.rule, /strop/)
})

test('směr DE→CZ používá druhou tabulku', () => {
  const r = calculate(tariff, { ...base, fromCountry: 'DE', toCountry: 'CZ', kg: 10, distanceKm: 40 })
  assert.equal(r.price, r2(rowOf(1, 'min').values[0]))
})

test('vnitrostátní trasa a příliš dlouhá trasa vrátí chybu', () => {
  assert.equal(calculate(tariff, { ...base, toCountry: 'CZ' }).ok, false)
  assert.equal(calculate(tariff, { ...base, distanceKm: 1300 }).ok, false)
})

test('hranice pásma: 50 km je v prvním pásmu, 50,1 km už v druhém', () => {
  assert.deepEqual(calculate(tariff, { ...base, distanceKm: 50 }).band, { from: 1, to: 50 })
  assert.deepEqual(calculate(tariff, { ...base, distanceKm: 50.1 }).band, { from: 51, to: 100 })
})

test('objemová hmotnost: 2 europalety = 500 kg a převáží nad 100 kg', () => {
  assert.equal(chargeableWeight(tariff, { kg: 100, pallets: 2 }).kg, 500)
  assert.equal(chargeableWeight(tariff, { kg: 100, ldm: 1 }).kg, 1250)
})

test('palivový příplatek 12 % se připočítá k celkové ceně', () => {
  const r = calculate(tariff, { ...base, kg: 10, distanceKm: 40, fuelPct: 12 })
  const p = r2(rowOf(0, 'min').values[0])
  assert.equal(r.price, p)
  assert.equal(r.fuelAmount, r2(p * 0.12))
  assert.equal(r.total, r2(p + r2(p * 0.12)))
  assert.equal(calculate(tariff, { ...base, kg: 10, distanceKm: 40 }).total, p)
})

test('platnost ceníku', () => {
  assert.equal(validity(tariff, new Date('2025-06-01')).expired, false)
  assert.equal(validity(tariff, new Date('2026-01-02')).expired, true)
})

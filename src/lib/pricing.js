// Výpočet ceny podle ceníku Lagermax. Čistá funkce bez závislostí, aby šla testovat.
// Každý krok výpočtu nese `cell` (odkaz do Excelu) pro roční kontrolu.

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100

export function findLane(tariff, from, to) {
  return tariff.lanes.find((l) => l.from === from && l.to === to) ?? null
}

export function chargeableWeight(tariff, { kg, pallets = 0, ldm = 0, cbm = 0 }) {
  const b = tariff.bulkiness
  const candidates = [{ label: 'skutečná hmotnost', kg: kg || 0, cell: null }]
  if (ldm > 0) candidates.push({ label: `${ldm} ldm × ${b['kg per ldm'].value} kg`, kg: ldm * b['kg per ldm'].value, cell: b['kg per ldm'].cell })
  if (cbm > 0) candidates.push({ label: `${cbm} m³ × ${b['kg per cbm'].value} kg`, kg: cbm * b['kg per cbm'].value, cell: b['kg per cbm'].cell })
  if (pallets > 0) candidates.push({ label: `${pallets} EUR pal. × ${b['kg per EUR pal'].value} kg`, kg: pallets * b['kg per EUR pal'].value, cell: b['kg per EUR pal'].cell })
  const winner = candidates.reduce((a, c) => (c.kg > a.kg ? c : a))
  return { kg: Math.ceil(winner.kg), winner, candidates }
}

/**
 * @returns {{ok:true, price:number, steps:Array, ...} | {ok:false, reason:string}}
 */
export function calculate(tariff, { fromCountry, toCountry, distanceKm, kg, pallets, ldm, cbm, fuelPct = 0, fuelLabel = '' }) {
  const sheet = `'${tariff.source.sheet}'`
  const ref = (cell) => `${sheet}!${cell}`

  const lane = findLane(tariff, fromCountry, toCountry)
  if (!lane) {
    return { ok: false, reason: `Ceník obsahuje jen trasy CZ→DE a DE→CZ. Trasa ${fromCountry}→${toCountry} v něm není.` }
  }
  if (!(kg > 0)) return { ok: false, reason: 'Zadejte hmotnost zásilky.' }

  const km = Math.ceil(distanceKm)
  const bandIdx = lane.distanceBands.findIndex((b) => km <= b.maxKm)
  if (bandIdx === -1) {
    const max = lane.distanceBands.at(-1).maxKm
    return { ok: false, reason: `Vzdálenost ${km} km je mimo ceník (maximum ${max} km).` }
  }
  const band = lane.distanceBands[bandIdx]
  const prevMax = bandIdx === 0 ? 0 : lane.distanceBands[bandIdx - 1].maxKm
  const col = band.col

  const cw = chargeableWeight(tariff, { kg, pallets, ldm, cbm })
  const rowOf = (kind) => lane.rows.find((r) => r.kind === kind)
  const weightRow = lane.rows.find(
    (r) => r.kind === 'weight' && cw.kg >= r.weightFrom && (r.weightTo == null || cw.kg <= r.weightTo),
  )
  const minRow = rowOf('min')
  const maxRow = rowOf('max')
  const idx = bandIdx
  const rate = weightRow.values[idx]
  const minPrice = minRow.values[idx]
  const maxPrice = maxRow.values[idx]

  const raw = (rate * cw.kg) / 100
  let price = raw
  let rule = 'sazba × hmotnost / 100'
  if (raw < minPrice) { price = minPrice; rule = 'platí minimální cena za zásilku' }
  if (raw > maxPrice) { price = maxPrice; rule = 'platí strop „Alternativ maximal“' }
  price = round2(price)
  const fuelAmount = fuelPct > 0 ? round2((price * fuelPct) / 100) : 0
  const total = round2(price + fuelAmount)

  const steps = [
    { title: 'Směr', text: `${lane.from} → ${lane.to}`, cell: ref(`A${lane.headerRow - 2}:D${lane.headerRow - 1}`), note: 'Tabulka pro daný směr' },
    { title: 'Vzdálenost', text: `${km} km → pásmo ${prevMax + 1}–${band.maxKm} km`, cell: ref(`${col}${lane.headerRow}`), note: `Sloupec „${band.maxKm} km“` },
    {
      title: 'Účtovaná hmotnost',
      text: `${cw.kg} kg (${cw.winner.label})`,
      cell: cw.winner.cell ? ref(cw.winner.cell) : null,
      note: cw.candidates.length > 1 ? 'Větší z hmotnosti skutečné a objemové' : 'Skutečná hmotnost, žádný objemový přepočet',
    },
    { title: 'Váhové pásmo', text: weightRow.label, cell: ref(`A${weightRow.row}`), note: 'Řádek tabulky' },
    { title: 'Sazba', text: `${rate.toFixed(4)} € / 100 kg`, cell: ref(`${col}${weightRow.row}`), note: 'Průsečík sloupce vzdálenosti a řádku hmotnosti' },
    { title: 'Výpočet', text: `${rate.toFixed(4)} × ${cw.kg} / 100 = ${raw.toFixed(2)} €`, cell: null, note: 'Sazba × účtovaná hmotnost / 100' },
    { title: 'Minimum za zásilku', text: `${minPrice.toFixed(2)} €`, cell: ref(`${col}${minRow.row}`), note: raw < minPrice ? 'Použito – výpočet je nižší' : 'Nepoužito' },
    { title: 'Strop (Alternativ maximal)', text: `${maxPrice.toFixed(2)} €`, cell: ref(`${col}${maxRow.row}`), note: raw > maxPrice ? 'Použito – výpočet je vyšší' : 'Nepoužito' },
  ]
  if (fuelPct > 0) {
    steps.push({ title: 'Palivový příplatek', text: `${fuelPct} % z ${price.toFixed(2)} € = ${fuelAmount.toFixed(2)} €`, cell: null, note: `Měsíc ${fuelLabel}, zadáno ručně (není součástí ceníku)` })
  }

  return {
    ok: true, price, fuelPct, fuelAmount, total, rule, raw: round2(raw), rate, minPrice, maxPrice,
    km, band: { from: prevMax + 1, to: band.maxKm }, chargeableKg: cw.kg, steps,
    lane: `${lane.from}→${lane.to}`,
  }
}

export function validity(tariff, today = new Date()) {
  const to = new Date(tariff.validTo + 'T23:59:59')
  const from = new Date(tariff.validFrom + 'T00:00:00')
  return { expired: today > to, notStarted: today < from, from: tariff.validFrom, to: tariff.validTo }
}

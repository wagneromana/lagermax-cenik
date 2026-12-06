// Převod listu „New Rate book format“ z Excelu na strukturu ceníku (stejný výstup jako scripts/extract_tariff.py).
// parseRateBook je čistá funkce nad polem řádků, takže jde testovat bez prohlížeče.

export const SHEET = 'New Rate book format'

const colLetter = (i) => { // 0 → A, 26 → AA
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}
const iso = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ?? null)

export function parseRateBook(rows, fileName = '') {
  const cell = (r, c) => rows[r - 1]?.[c - 1] ?? null // souřadnice jako v Excelu (od 1)
  const maxRow = rows.length
  const maxCol = Math.max(0, ...rows.map((r) => r.length))
  const fail = (m) => { throw new Error(m) }

  function parseLane(top) {
    const hdr = top + 2
    const bands = []
    for (let c = 2; c <= maxCol; c++) {
      const v = cell(hdr, c)
      if (v == null || cell(hdr + 1, c) == null) continue
      const m = String(v).match(/^\s*(\d+)\s*km/)
      if (!m) fail(`List „${SHEET}“: nečekaná hlavička pásma vzdálenosti v ${colLetter(c - 1)}${hdr}: „${v}“.`)
      bands.push({ c, maxKm: Number(m[1]) })
    }
    const out = {
      from: cell(top + 1, 1), to: cell(top + 1, 4), headerRow: hdr,
      distanceBands: bands.map((b) => ({ maxKm: b.maxKm, col: colLetter(b.c - 1) })), rows: [],
    }
    for (let r = hdr + 1; cell(r, 1) != null; r++) {
      const label = String(cell(r, 1)).replace(/\s+/g, ' ').trim()
      const low = label.toLowerCase()
      let kind = 'weight', weightFrom = null, weightTo = null
      if (low.startsWith('min')) kind = 'min'
      else if (low.startsWith('alternativ')) kind = 'max'
      else {
        const nums = (label.match(/\d[\d.]*/g) ?? []).map((n) => Number(n.replaceAll('.', '')))
        if (!nums.length) fail(`List „${SHEET}“: nerozumím váhovému pásmu „${label}“ (řádek ${r}).`)
        weightFrom = nums[0]
        weightTo = low.startsWith('from') ? null : nums[1] ?? null
      }
      out.rows.push({ row: r, label, kind, weightFrom, weightTo, values: bands.map((b) => cell(r, b.c)) })
    }
    return out
  }

  const lanes = []
  for (let r = 1; r <= maxRow; r++) if (cell(r, 1) === 'From Country') lanes.push(parseLane(r))
  if (!lanes.length) fail(`List „${SHEET}“ neobsahuje tabulku „From Country“. Je to správný ceník?`)

  const bulkiness = {}
  for (let c = 2; c < maxCol; c++) {
    const v = cell(7, c)
    if (typeof v === 'string' && v.startsWith('kg per')) {
      for (let k = 1; k <= 3; k++) {
        const n = cell(7, c + k)
        if (typeof n === 'number') { bulkiness[v] = { value: n, cell: `${colLetter(c + k - 1)}7` }; break }
      }
    }
  }

  const extraCharges = []
  for (let r = 46; r <= maxRow; r++) {
    const name = cell(r, 4)
    if (name && !String(name).includes('to be added')) {
      extraCharges.push({ row: r, applicable: cell(r, 1), name, unit: cell(r, 7), amount: cell(r, 11) })
    }
  }

  return {
    source: { file: fileName, sheet: SHEET },
    payer: { country: cell(1, 2), forwarder: cell(1, 11) },
    validFrom: iso(cell(3, 2)), validTo: iso(cell(3, 5)),
    createdBy: cell(5, 2), createdOn: iso(cell(5, 5)),
    bulkiness, lanes, extraCharges,
  }
}

export async function readTariffXlsx(file) {
  const { readSheet } = await import('read-excel-file/browser')
  let rows
  try {
    rows = await readSheet(file, SHEET)
  } catch (e) {
    if (e?.name === 'SheetNotFoundError' || /sheet/i.test(e?.message ?? '')) fail404()
    throw new Error('Excel se nepodařilo přečíst. Je to opravdu soubor .xlsx?')
  }
  return parseRateBook(rows, file.name)
  function fail404() { throw new Error(`V souboru chybí list „${SHEET}“.`) }
}

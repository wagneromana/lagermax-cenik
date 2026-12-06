// Kontrola nahraného ceníku (JSON z scripts/extract_tariff.py).
export function validateTariff(t) {
  const bad = (m) => { throw new Error(m) }
  if (!t || typeof t !== 'object') bad('Soubor není platný ceník.')
  if (!Array.isArray(t.lanes) || !t.lanes.length) bad('V ceníku chybí trasy (lanes).')
  if (!t.validFrom || !t.validTo) bad('V ceníku chybí platnost (validFrom / validTo).')
  for (const k of ['kg per ldm', 'kg per cbm', 'kg per EUR pal']) if (!t.bulkiness?.[k]?.value) bad(`V ceníku chybí přepočet „${k}“.`)
  for (const l of t.lanes) {
    if (!l.from || !l.to || !Array.isArray(l.distanceBands) || !Array.isArray(l.rows)) bad('Trasa v ceníku má špatnou strukturu.')
    for (const kind of ['min', 'max']) if (!l.rows.some((r) => r.kind === kind)) bad(`Trasa ${l.from}→${l.to} nemá řádek „${kind}“.`)
    if (l.rows.some((r) => r.values.length !== l.distanceBands.length)) bad(`Trasa ${l.from}→${l.to}: počet sazeb nesedí s pásmy vzdálenosti.`)
  }
  return t
}

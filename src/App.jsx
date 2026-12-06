import { useEffect, useMemo, useState } from 'react'
import TariffLoader from './TariffLoader.jsx'
import PlaceInput from './PlaceInput.jsx'
import { routeDistance } from './lib/geo.js'
import { calculate, validity } from './lib/pricing.js'
import './App.css'

const eur = (n) => n.toLocaleString('cs-CZ', { style: 'currency', currency: 'EUR' })
const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : 0 }
// Lokálně (npm run dev) se použije src/data/tariff.json, pokud existuje. Na webu tam není, ceník se nahrává.
const bundled = Object.values(import.meta.glob('./data/tariff.json', { eager: true }))[0]?.default ?? null
const TARIFF_KEY = 'lagermax-cenik-tariff'
const loadTariff = () => { try { return JSON.parse(localStorage.getItem(TARIFF_KEY)) ?? bundled } catch { return bundled } }
const HISTORY_KEY = 'lagermax-cenik-history'
const FUEL_KEY = 'lagermax-cenik-fuel'
const thisMonth = () => new Date().toISOString().slice(0, 7)
const loadFuel = () => { try { return JSON.parse(localStorage.getItem(FUEL_KEY)) ?? { '2026-12': 12 } } catch { return { '2026-12': 12 } } }
const loadHistory = () => { try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) ?? [] } catch { return [] } }

export default function App() {
  const [tariff, setTariffState] = useState(loadTariff)
  const setTariff = (t) => { localStorage.setItem(TARIFF_KEY, JSON.stringify(t)); setTariffState(t) }
  const [from, setFrom] = useState(null)
  const [to, setTo] = useState(null)
  const [kg, setKg] = useState('')
  const [pallets, setPallets] = useState('')
  const [ldm, setLdm] = useState('')
  const [cbm, setCbm] = useState('')
  const [route, setRoute] = useState(null) // {km, hours}
  const [routeState, setRouteState] = useState('idle')
  const [routeError, setRouteError] = useState('')
  const [kmOverride, setKmOverride] = useState('')
  const [history, setHistory] = useState(loadHistory)
  const [saved, setSaved] = useState(false)
  const [fuel, setFuel] = useState(loadFuel) // { 'RRRR-MM': procenta }
  const [fuelOn, setFuelOn] = useState(true)
  const [month, setMonth] = useState(thisMonth)
  const fuelPct = fuelOn ? fuel[month] ?? 0 : 0
  const showPct = (m) => (fuel[m] === undefined ? '' : String(fuel[m]).replace('.', ','))
  const [fuelText, setFuelText] = useState(() => showPct(month)) // text v poli, aby šla psát čárka
  useEffect(() => setFuelText(showPct(month)), [month]) // eslint-disable-line react-hooks/exhaustive-deps
  const setFuelPct = (v) => {
    setFuelText(v)
    const next = { ...fuel }
    if (v.trim() === '') delete next[month]; else next[month] = num(v)
    setFuel(next); localStorage.setItem(FUEL_KEY, JSON.stringify(next))
  }
  const valid = tariff ? validity(tariff) : null

  useEffect(() => {
    setSaved(false)
    if (!from || !to) { setRoute(null); setRouteState('idle'); return }
    const ctrl = new AbortController()
    setRouteState('loading'); setRoute(null); setKmOverride('')
    routeDistance(from, to, ctrl.signal)
      .then((r) => { setRoute(r); setRouteState('ok') })
      .catch((e) => { if (e.name !== 'AbortError') { setRouteError(e.message); setRouteState('error') } })
    return () => ctrl.abort()
  }, [from, to])

  const distanceKm = kmOverride !== '' ? num(kmOverride) : route?.km
  const result = useMemo(() => {
    if (!tariff || !from || !to || !distanceKm) return null
    return calculate(tariff, {
      fromCountry: from.country, toCountry: to.country, distanceKm,
      kg: num(kg), pallets: num(pallets), ldm: num(ldm), cbm: num(cbm),
      fuelPct, fuelLabel: month,
    })
  }, [from, to, distanceKm, kg, pallets, ldm, cbm, fuelPct, month, tariff])

  const swap = () => { setFrom(to); setTo(from) }
  const reset = () => { setFrom(null); setTo(null); setKg(''); setPallets(''); setLdm(''); setCbm('') }

  const save = () => {
    const entry = {
      at: new Date().toISOString(), from: from.label, to: to.label, lane: result.lane,
      km: result.km, kg: num(kg), chargeableKg: result.chargeableKg, price: result.price, fuelPct: result.fuelPct, total: result.total,
      tariffValidTo: tariff.validTo, cells: result.steps.filter((s) => s.cell).map((s) => `${s.title}: ${s.cell}`).join(' | '),
    }
    const next = [entry, ...history].slice(0, 500)
    setHistory(next); localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); setSaved(true)
  }
  const clearHistory = () => {
    if (!confirm('Smazat celou historii výpočtů?')) return
    setHistory([]); localStorage.removeItem(HISTORY_KEY)
  }
  const exportCsv = () => {
    const head = ['Datum', 'Odkud', 'Kam', 'Směr', 'Vzdálenost km', 'Hmotnost kg', 'Účtovaná kg', 'Cena EUR (bez paliva)', 'Palivo %', 'Celkem EUR', 'Ceník platný do', 'Zdroj v ceníku']
    const q = (v) => `"${String(v).replaceAll('"', '""')}"`
    const rows = history.map((h) => [new Date(h.at).toLocaleString('cs-CZ'), h.from, h.to, h.lane, h.km, h.kg, h.chargeableKg, h.price, h.fuelPct ?? 0, h.total ?? h.price, h.tariffValidTo, h.cells].map(q).join(';'))
    const blob = new Blob(['﻿' + [head.map(q).join(';'), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = 'lagermax-historie-vypoctu.csv'; a.click()
    URL.revokeObjectURL(a.href)
  }

  if (!tariff) {
    return (
      <div className="app">
        <header className="top"><div><h1>Lagermax <span>ceník</span></h1><p>Cena přepravy CZ ⇄ DE</p></div></header>
        <TariffLoader onLoad={setTariff} />
      </div>
    )
  }

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>Lagermax <span>ceník</span></h1>
          <p>Cena přepravy CZ ⇄ DE podle ceníku {tariff.validFrom.slice(0, 4)}</p>
        </div>
      </header>

      {valid.expired && (
        <div className="banner warn" role="alert">
          <strong>Ceník už neplatí.</strong> Nahraný ceník platil do {new Date(valid.to).toLocaleDateString('cs-CZ')}.
          Ceny berte jako orientační, dokud se nenahraje nový (dole „Nahrát jiný ceník“).
        </div>
      )}

      <main className="grid">
        <section className="card no-print">
          <h2><b>1</b> Trasa</h2>
          <PlaceInput id="from" label="Odkud" placeholder="např. Brno nebo Praha 11000" value={from} onChange={setFrom} />
          <button className="swap" onClick={swap} disabled={!from && !to} title="Prohodit">⇅ Prohodit</button>
          <PlaceInput id="to" label="Kam" placeholder="např. Mnichov nebo 80331" value={to} onChange={setTo} />

          <h2 className="gap"><b>2</b> Zásilka</h2>
          <div className="field">
            <label htmlFor="kg">Hmotnost (kg)</label>
            <input id="kg" inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} placeholder="např. 450" />
          </div>
          <details className="more" open={!!(pallets || ldm || cbm)}>
            <summary>Rozměry zásilky (volitelné, pro objemovou hmotnost)</summary>
            <div className="trio">
              <div className="field"><label htmlFor="pal">EUR palety</label>
                <input id="pal" inputMode="decimal" value={pallets} onChange={(e) => setPallets(e.target.value)} placeholder="ks" /></div>
              <div className="field"><label htmlFor="ldm">Ložné metry</label>
                <input id="ldm" inputMode="decimal" value={ldm} onChange={(e) => setLdm(e.target.value)} placeholder="ldm" /></div>
              <div className="field"><label htmlFor="cbm">Objem (m³)</label>
                <input id="cbm" inputMode="decimal" value={cbm} onChange={(e) => setCbm(e.target.value)} placeholder="m³" /></div>
            </div>
            <p className="hint">Účtuje se větší z hmotnosti skutečné a objemové ({tariff.bulkiness['kg per EUR pal'].value} kg/paleta, {tariff.bulkiness['kg per ldm'].value} kg/ldm, {tariff.bulkiness['kg per cbm'].value} kg/m³).</p>
          </details>
          <h2 className="gap"><b>3</b> Palivový příplatek</h2>
          <label className="check"><input type="checkbox" checked={fuelOn} onChange={(e) => setFuelOn(e.target.checked)} /> Připočítat k ceně</label>
          {fuelOn && (
            <div className="duo">
              <div className="field"><label htmlFor="month">Měsíc</label>
                <input id="month" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /></div>
              <div className="field"><label htmlFor="fuel">Příplatek (%)</label>
                <input id="fuel" inputMode="decimal" value={fuelText} onChange={(e) => setFuelPct(e.target.value)} placeholder="např. 12" /></div>
            </div>
          )}
          {fuelOn && fuel[month] === undefined && <p className="hint error">Pro {month} není příplatek zadaný, cena je zatím bez něj.</p>}
          {fuelOn && <p className="hint">Hodnotu na další měsíc stačí přepsat, uloží se v prohlížeči.</p>}
          {(from || to || kg) && <button className="link" onClick={reset}>Začít znovu</button>}
        </section>

        <section className="card result" aria-live="polite">
          {!from || !to ? (
            <Empty text="Zadejte, odkud a kam zásilka pojede." />
          ) : routeState === 'loading' ? (
            <Empty text="Počítám vzdálenost trasy…" loading />
          ) : routeState === 'error' ? (
            <Empty text={routeError} error />
          ) : result && !result.ok ? (
            <>
              <Distance route={route} kmOverride={kmOverride} setKmOverride={setKmOverride} />
              <div className="banner warn">{result.reason}</div>
            </>
          ) : result?.ok ? (
            <>
              <div className="print-only print-head">
                <h1>Lagermax ceník – protokol výpočtu</h1>
                <p>{new Date().toLocaleString('cs-CZ')} · ceník platný {tariff.validFrom} až {tariff.validTo} · zdroj: {tariff.source.file}, list „{tariff.source.sheet}“</p>
              </div>
              <div className="route-line">
                <span>{from.label}</span><i>→</i><span>{to.label}</span>
              </div>
              <div className="price">
                <small>{result.fuelPct > 0 ? 'Cena včetně paliva' : 'Cena přepravy'}</small>
                <strong>{eur(result.total)}</strong>
                <em>{result.fuelPct > 0 ? `Přeprava ${eur(result.price)} + palivo ${result.fuelPct} % (${eur(result.fuelAmount)})` : result.rule}</em>
              </div>
              <Distance route={route} kmOverride={kmOverride} setKmOverride={setKmOverride} />
              <div className="actions no-print">
                <button className="primary" onClick={save} disabled={saved}>{saved ? '✓ Uloženo do historie' : 'Uložit do historie'}</button>
                <button onClick={() => window.print()}>Vytisknout protokol</button>
              </div>

              <h3>Jak byla cena spočítána</h3>
              <ol className="audit">
                {result.steps.map((s) => (
                  <li key={s.title}>
                    <div><b>{s.title}</b><span>{s.text}</span><small>{s.note}</small></div>
                    {s.cell && <code title="Buňka v Excelu">{s.cell}</code>}
                  </li>
                ))}
              </ol>
              <p className="hint">Vzdálenost: nejkratší silniční trasa podle OpenStreetMap (OSRM), pásmo se určuje podle vzdálenosti zaokrouhlené nahoru na celé km.</p>
            </>
          ) : (
            <Empty text="Zadejte hmotnost zásilky." />
          )}
        </section>
      </main>

      <section className="card history no-print">
        <div className="history-head">
          <h2>Historie výpočtů</h2>
          {history.length > 0 && <div><button onClick={exportCsv}>Stáhnout CSV</button> <button className="link" onClick={clearHistory}>Smazat</button></div>}
        </div>
        {history.length === 0 ? <p className="hint">Zatím nic. Uložené výpočty se hodí pro roční kontrolu (obsahují odkazy na buňky ceníku).</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Datum</th><th>Trasa</th><th>km</th><th>kg</th><th>Celkem</th></tr></thead>
            <tbody>{history.slice(0, 20).map((h) => (
              <tr key={h.at}><td>{new Date(h.at).toLocaleDateString('cs-CZ')}</td><td>{h.from} → {h.to}</td><td>{h.km}</td><td>{h.chargeableKg}</td><td><b>{eur(h.total ?? h.price)}</b></td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <footer className="no-print">
        Ceník: {tariff.payer.forwarder}, plátce {tariff.payer.country}, platnost {tariff.validFrom} – {tariff.validTo}. Mapy © přispěvatelé OpenStreetMap. <TariffLoader current onLoad={setTariff} />
        {tariff.extraCharges.length > 0 && ' Příplatky (T1, EX1, výměna palet, čekání) jsou v ceníku označeny „No“, v ceně nejsou.'}
      </footer>
    </div>
  )
}

function Empty({ text, loading, error }) {
  return <div className={`empty ${error ? 'error' : ''}`}>{loading && <span className="spinner big" />}<p>{text}</p></div>
}

function Distance({ route, kmOverride, setKmOverride }) {
  const [edit, setEdit] = useState(false)
  return (
    <div className="distance">
      <div><small>Vzdálenost</small><strong>{kmOverride !== '' ? kmOverride : Math.round(route.km)} km</strong></div>
      {route && <div><small>Jízda</small><strong>{Math.floor(route.hours)} h {Math.round((route.hours % 1) * 60)} min</strong></div>}
      <button className="link no-print" onClick={() => { if (edit) setKmOverride(''); setEdit(!edit) }}>
        {edit ? 'Použít z mapy' : 'Upravit ručně'}
      </button>
      {edit && <input className="no-print km-edit" inputMode="decimal" autoFocus aria-label="Vzdálenost v km" value={kmOverride} onChange={(e) => setKmOverride(e.target.value)} placeholder="km" />}
    </div>
  )
}

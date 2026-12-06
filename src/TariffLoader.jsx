import { useState } from 'react'
import { validateTariff } from './lib/tariffFile.js'

export default function TariffLoader({ onLoad, current }) {
  const [error, setError] = useState('')
  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      onLoad(validateTariff(JSON.parse(await file.text())))
      setError('')
    } catch (err) {
      setError(err instanceof SyntaxError ? 'Soubor není JSON. Nahrajte tariff.json vytvořený skriptem z Excelu.' : err.message)
    }
  }
  return (
    <div className={current ? 'loader inline' : 'card loader'}>
      {!current && (
        <>
          <h2>Nahrajte ceník</h2>
          <p>Ceník se z důvodu důvěrnosti neukládá na web. Nahrajte soubor <code>tariff.json</code> (vyrobíte ho z Excelu skriptem, viz README). Uloží se jen ve vašem prohlížeči, stačí to udělat jednou.</p>
        </>
      )}
      <label className="filebtn">{current ? 'Nahrát jiný ceník' : 'Vybrat tariff.json'}
        <input type="file" accept=".json,application/json" onChange={pick} hidden /></label>
      {error && <p className="hint error" role="alert">{error}</p>}
    </div>
  )
}

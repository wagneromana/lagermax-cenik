import { useState } from 'react'
import { validateTariff } from './lib/tariffFile.js'
import { readTariffXlsx } from './lib/xlsxTariff.js'

export default function TariffLoader({ onLoad, current }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      const isJson = /\.json$/i.test(file.name)
      const data = isJson ? JSON.parse(await file.text()) : await readTariffXlsx(file)
      onLoad(validateTariff(data))
      setError('')
    } catch (err) {
      setError(err instanceof SyntaxError ? 'Soubor není platný JSON.' : err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={current ? 'loader inline' : 'card loader'}>
      {!current && (
        <>
          <h2>Nahrajte ceník</h2>
          <p>Ceník se z důvodu důvěrnosti neukládá na web. Vyberte Excel s ceníkem (<code>.xlsx</code>, list „New Rate book format“). Zpracuje se přímo ve vašem prohlížeči, nikam se neodesílá a uloží se jen v něm. Stačí to udělat jednou.</p>
        </>
      )}
      <label className="filebtn">
        {busy ? 'Čtu soubor…' : current ? 'Nahrát jiný ceník' : 'Vybrat Excel s ceníkem'}
        <input type="file" accept=".xlsx,.json,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={pick} disabled={busy} hidden />
      </label>
      {error && <p className="hint error" role="alert">{error}</p>}
    </div>
  )
}

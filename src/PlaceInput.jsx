import { useEffect, useRef, useState } from 'react'
import { searchPlaces } from './lib/geo.js'

const FLAG = { CZ: '🇨🇿', DE: '🇩🇪' }

export default function PlaceInput({ id, label, value, onChange, placeholder }) {
  const [text, setText] = useState(value?.label ?? '')
  const [options, setOptions] = useState([])
  const [open, setOpen] = useState(false)
  const [state, setState] = useState('idle') // idle | loading | empty | error
  const [active, setActive] = useState(-1)
  const box = useRef(null)

  useEffect(() => setText(value?.label ?? ''), [value])

  useEffect(() => {
    const q = text.trim()
    if (value || q.length < 3) { setOptions([]); setState('idle'); return }
    const ctrl = new AbortController()
    setState('loading')
    const t = setTimeout(async () => {
      try {
        const res = await searchPlaces(q, ctrl.signal)
        setOptions(res); setActive(-1); setOpen(true)
        setState(res.length ? 'idle' : 'empty')
      } catch (e) {
        if (e.name !== 'AbortError') setState('error')
      }
    }, 350)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [text, value])

  useEffect(() => {
    const close = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const pick = (o) => { onChange(o); setOpen(false) }
  const onKey = (e) => {
    if (!open || !options.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % options.length) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a <= 0 ? options.length - 1 : a - 1)) }
    if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(options[active]) }
    if (e.key === 'Escape') setOpen(false)
  }

  return (
    <div className="field place" ref={box}>
      <label htmlFor={id}>{label}</label>
      <div className="place-box">
        <input
          id={id} type="text" autoComplete="off" value={text} placeholder={placeholder}
          onChange={(e) => { setText(e.target.value); if (value) onChange(null) }}
          onFocus={() => options.length && setOpen(true)} onKeyDown={onKey}
          role="combobox" aria-expanded={open} aria-controls={`${id}-list`}
        />
        {value && <span className="badge">{FLAG[value.country]} {value.country}</span>}
        {state === 'loading' && <span className="spinner" aria-label="Hledám" />}
      </div>
      {open && options.length > 0 && (
        <ul className="options" id={`${id}-list`} role="listbox">
          {options.map((o, i) => (
            <li key={o.id} role="option" aria-selected={i === active}
              className={i === active ? 'active' : ''} onMouseDown={() => pick(o)}>
              <span>{o.label}</span><small>{FLAG[o.country]} {o.country}</small>
            </li>
          ))}
        </ul>
      )}
      {state === 'empty' && !value && <p className="hint">Nic nenalezeno. Zkuste doplnit město nebo PSČ (hledá se jen v CZ a DE).</p>}
      {state === 'error' && <p className="hint error">Vyhledávání adres je teď nedostupné. Zkuste to za chvíli.</p>}
    </div>
  )
}

import { useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { parseSheet, shortDate, usd, type CrmCarrier, type ImportRow } from '../../lib/crm'
import { ACCEPT, readSheetFile, toTsv } from '../../lib/readSheet'
import { track } from '../../lib/analytics'
import { Icon } from '../Icon'
import { t, tn } from '../../i18n'

const FIELD_NAMES: Record<keyof ImportRow, string> = {
  date: 'Date', broker: 'Broker', pro: 'Load #', origin: 'Origin', destination: 'Destination', rate: 'Rate', dispatcher: 'Dispatcher', carrier: 'Carrier',
  loadedMiles: 'Miles',
}
const REQUIRED: (keyof ImportRow)[] = ['date', 'broker', 'rate']
const fieldName = (f: keyof ImportRow) => t(FIELD_NAMES[f])
/** A translated sentence with one part as an element: "Drop here, or {x}" → ["Drop here, or ", el, ""]. */
const around = (s: string, key: string, el: ReactNode) => { const [a, b] = s.split(`{${key}}`); return <>{a}{el}{b}</> }

interface Props {
  carriers: CrmCarrier[]
  onImport: (rows: ImportRow[]) => Promise<void>
  onClose: () => void
}

type Source = 'file' | 'paste'

/**
 * Import loads like other TMSs do: upload an Excel or CSV file (or drop it on the window), or paste rows from
 * Google Sheets. Columns are matched by their header; a preview shows what will be imported before anything is saved.
 */
export function ImportDialog({ carriers, onImport, onClose }: Props) {
  const [source, setSource] = useState<Source>('file')
  const [text, setText] = useState('')
  const [fileName, setFileName] = useState('')
  const [reading, setReading] = useState(false)
  const [drag, setDrag] = useState(false)
  const [carrier, setCarrier] = useState(carriers[0]?.name ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  // The chosen carrier only fills in loads when the file has no Carrier column at all.
  const parsed = useMemo(() => {
    const own = parseSheet(text, '')
    return own.found.includes('carrier') ? own : parseSheet(text, carrier.trim())
  }, [text, carrier])
  const total = parsed.rows.reduce((s, r) => s + r.rate, 0)
  const hasCarrierColumn = parsed.found.includes('carrier')
  const missing = REQUIRED.filter((f) => !parsed.found.includes(f))

  const readFile = async (file: File | undefined) => {
    if (!file) return
    setError('')
    setReading(true)
    setFileName(file.name)
    try {
      const rows = await readSheetFile(file)
      setText(toTsv(rows))
      track('import_file', { ext: file.name.split('.').pop()?.toLowerCase() ?? '', rows: rows.length })
    } catch (e) {
      setText('')
      setError((e as Error).message)
      track('import_error', { error: (e as Error).message.slice(0, 90) })
    } finally {
      setReading(false)
    }
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDrag(false)
    setSource('file')
    void readFile(e.dataTransfer.files[0])
  }

  const run = async () => {
    setBusy(true)
    setError('')
    try {
      track('import_run', { source: fileName ? 'file' : 'paste', rows: parsed.rows.length })
      await onImport(parsed.rows)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const reset = () => { setText(''); setFileName(''); setError('') }

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={(e) => { if (e.target === e.currentTarget) setDrag(false) }} onDrop={onDrop}>
      <div className="dialog im" role="dialog" aria-modal="true" aria-labelledby="import-title">
        <header className="im-head">
          <div>
            <h3 id="import-title">{t('Import loads')}</h3>
            <p>{t('From Excel, CSV or Google Sheets. Nothing is saved until you press Import.')}</p>
          </div>
          <button className="dialog-close" aria-label={t('Close')} onClick={onClose}>×</button>
        </header>

        <div className="im-tabs" role="tablist">
          <button role="tab" aria-selected={source === 'file'} className={source === 'file' ? 'on' : ''} onClick={() => { setSource('file'); reset() }}>
            <Icon name="download" size={14} />{t('Upload a file')}
          </button>
          <button role="tab" aria-selected={source === 'paste'} className={source === 'paste' ? 'on' : ''} onClick={() => { setSource('paste'); reset() }}>
            <Icon name="copy" size={14} />{t('Paste from Google Sheets')}
          </button>
        </div>

        {source === 'file' ? (
          fileName && !error ? (
            <div className="im-file">
              <Icon name="file" size={18} />
              <span><b>{fileName}</b><small>{reading ? t('Reading…') : tn(parsed.rows.length, '{n} load found', '{n} loads found')}</small></span>
              <button className="ghost" onClick={() => { reset(); input.current?.click() }}>{t('Choose another file')}</button>
            </div>
          ) : (
            <button type="button" className={`im-drop ${drag ? 'drag' : ''}`} onClick={() => input.current?.click()}>
              <span className="im-drop-icon"><Icon name="download" size={22} /></span>
              <b>{around(t('Drop your file here, or {browse}'), 'browse', <u>{t('browse')}</u>)}</b>
              <small>{t('Excel (.xlsx), CSV or TSV · up to 15 MB · the first sheet is read')}</small>
            </button>
          )
        ) : (
          <>
            <p className="im-hint">{around(t('In Google Sheets select the table {header}, copy it (⌘C / Ctrl+C) and paste it here.'), 'header', <b>{t('with its header row')}</b>)}</p>
            <textarea className="import-box" placeholder={t('Paste here…')} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
          </>
        )}
        <input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = '' }} />

        {!text && !error && (
          <div className="im-columns">
            <b>{t('Columns we recognize')}</b>
            <div>
              {['Date / Pickup date', 'Broker / Customer', 'Load # / PRO#', 'Origin', 'Destination', 'Rate / Amount', 'Miles', 'Carrier', 'Dispatcher'].map((c) => <span key={c}>{c}</span>)}
            </div>
          </div>
        )}

        {text && !reading && (
          <div className="im-result">
            {parsed.rows.length ? (
              <>
                <div className="im-summary">
                  <span className="im-ok"><Icon name="check" size={14} />{tn(parsed.rows.length, '{n} load · {sum}', '{n} loads · {sum}', { sum: usd(total) })}</span>
                  <span>{t('Matched: {list}', { list: parsed.found.map(fieldName).join(', ') })}</span>
                </div>
                {missing.length > 0 && <p className="im-warn">{t('No {list} column — those fields will be empty; you can fill them in later.', { list: missing.map(fieldName).join(' / ') })}</p>}
                <div className="im-preview">
                  <table>
                    <thead><tr><th>{t('Date')}</th><th>{t('Broker')}</th><th>{t('Load #')}</th><th>{t('Lane')}</th><th className="r">{t('Rate')}</th><th>{t('Carrier')}</th></tr></thead>
                    <tbody>
                      {parsed.rows.slice(0, 6).map((r, i) => (
                        <tr key={i}>
                          <td>{shortDate(r.date)}</td><td>{r.broker || '—'}</td><td>{r.pro || '—'}</td>
                          <td>{[r.origin, r.destination].filter(Boolean).join(' → ') || '—'}</td>
                          <td className="r">{r.rate ? usd(r.rate) : '—'}</td><td>{r.carrier || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {parsed.rows.length > 6 && <small>{t('…and {n} more', { n: parsed.rows.length - 6 })}</small>}
                </div>
              </>
            ) : (
              <p className="im-warn">{around(t('No loads found. The table needs a header row with a {date} column (also “Pickup date” or “Load date”).'), 'date', <b>Date</b>)}</p>
            )}
            {parsed.skipped.length > 0 && (
              <details className="im-skipped">
                <summary>{tn(parsed.skipped.length, '{n} row without a date will be left out', '{n} rows without a date will be left out')}</summary>
                <ul>{parsed.skipped.slice(0, 8).map((s, i) => <li key={i}>{s}</li>)}</ul>
              </details>
            )}
            {!hasCarrierColumn && parsed.rows.length > 0 && (
              <label className="im-carrier">
                <span>{t('Carrier for these loads')} <small>{t('(the file has no Carrier column)')}</small></span>
                <input list="import-carriers" value={carrier} placeholder={t('e.g. {name}', { name: 'BEKU Trucking' })} onChange={(e) => setCarrier(e.target.value)} />
                <datalist id="import-carriers">{carriers.map((c) => <option key={c.id} value={c.name} />)}</datalist>
              </label>
            )}
          </div>
        )}
        {error && <p className="im-error">{error}</p>}

        <footer className="im-foot">
          <button onClick={onClose}>{t('Cancel')}</button>
          <button className="primary" disabled={!parsed.rows.length || busy || reading} onClick={run}>
            {busy ? t('Importing…') : parsed.rows.length ? tn(parsed.rows.length, 'Import {n} load', 'Import {n} loads') : t('Import')}
          </button>
        </footer>
        {drag && <div className="im-dragging"><Icon name="download" size={28} />{t('Drop the file to import')}</div>}
      </div>
    </div>
  )
}

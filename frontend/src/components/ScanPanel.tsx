import { Icon } from './Icon'
import type { ScanSettings, Status } from '../hooks/useScanner'
import type { Filters, ToggleFilter } from '../lib/carrier'
import { boldNum, CargoSelect, KindSwitch } from './LeadsPanel'
import type { LeadKind } from '../types'
import { t, tn } from '../i18n'

interface Props {
  settings: ScanSettings
  onSettings: (s: ScanSettings) => void
  filters: Filters
  onFilters: (f: Filters) => void
  backendOk: boolean | null
  running: boolean
  status: Status
  hasResults: boolean
  /** Live counters shown while a scan runs. */
  found: number
  checked: number
  onStart: () => void
  onStop: () => void
  onViewResults: () => void
}

type NumberField = { key: keyof ScanSettings; label: string; placeholder?: string; min: number; max?: number }

const ADVANCED_FIELDS: NumberField[] = [
  { key: 'endMc', label: t('End MC (empty = no limit)'), placeholder: '—', min: 1 },
  { key: 'batchSize', label: t('Batch size (MCs per request)'), min: 1, max: 200 },
  { key: 'delayMs', label: t('Delay between batches, ms'), min: 0 },
  { key: 'saferConcurrency', label: t('Parallel SAFER checks'), min: 1, max: 10 },
]

const FILTERS: { key: ToggleFilter; label: string }[] = [
  { key: 'onlyWithPhone', label: t('With phone only') },
  { key: 'onlyActive', label: t('USDOT status ACTIVE only') },
  { key: 'skipCarrierBroker', label: t('Skip carrier + broker') },
]

export function ScanPanel(p: Props) {
  const kind: LeadKind = p.settings.kind ?? 'carrier'
  const broker = kind === 'broker'
  const numberInput = (f: NumberField) => (
    <label key={f.key} className="field">
      {f.label}
      <input
        type="number"
        inputMode="numeric"
        min={f.min}
        max={f.max}
        placeholder={f.placeholder}
        value={p.settings[f.key] as string}
        disabled={p.running}
        onChange={(e) => p.onSettings({ ...p.settings, [f.key]: e.target.value })}
      />
    </label>
  )

  const state = p.backendOk === false ? ['offline', t('Server offline')] : p.running ? ['busy', t('Scanning')] : ['ready', t('Ready')]

  return (
    <div className="panel scan-panel">
      <div className="scan-head">
        <div className="tile-icon"><Icon name="scan" /></div>
        <div className="scan-title">
          <h2>{broker ? t('Broker scanner') : t('Carrier scanner')}</h2>
          <p>{broker ? t('Authorized freight brokers only · phone & email · verified on SAFER') : t('Authorized carriers only · phone & email · verified on SAFER')}</p>
        </div>
        <span className={`state-chip ${state[0]}`}><span className="state-dot" />{state[1]}</span>
      </div>

      <KindSwitch kind={kind} disabled={p.running} onKind={(k) => p.onSettings({ ...p.settings, kind: k })} />

      <div className="scan-row">
        <label className="mc-input">
          <span className="mc-prefix">MC</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            aria-label={t('Starting MC number')}
            placeholder={t('Starting MC number')}
            value={p.settings.startMc}
            disabled={p.running}
            onChange={(e) => p.onSettings({ ...p.settings, startMc: e.target.value })}
          />
        </label>
        <button className={`primary big glow scan-go ${p.running ? 'busy' : ''}`} onClick={p.onStart} disabled={p.running || p.backendOk === false}>
          {p.running ? <><span className="spinner" /> {t('Scanning…')}</> : <><Icon name="play" size={16} />{p.hasResults ? t('Continue scan') : t('Start scanning')}</>}
        </button>
        <button className={`big scan-pause ${p.running ? 'stop' : ''}`} onClick={p.onStop} disabled={!p.running}><Icon name="pause" size={16} />{t('Pause')}</button>
      </div>

      {p.running && (
        <div className="live" role="status">
          <div className="live-top">
            <span className="pulse" />
            <span className="live-title">{t('Scanning in progress')}</span>
          </div>
          <div className="live-status">{p.status.text}</div>
          <div className="progress"><i /></div>
          <div className="live-counts">
            <span>{boldNum(broker
              ? tn(p.found, '{n} broker found', '{n} brokers found', { n: '{b}' })
              : tn(p.found, '{n} carrier found', '{n} carriers found', { n: '{b}' }), p.found)}</span>
            <span>{boldNum(tn(p.checked, '{n} MC number checked', '{n} MC numbers checked', { n: '{b}' }), p.checked)}</span>
            {p.found > 0 && <button className="small primary" onClick={p.onViewResults}>{t('View results ↓')}</button>}
          </div>
        </div>
      )}

      <div className="switches">
        <Switch
          label={t('Verify on SAFER (live)')}
          checked={p.settings.useSafer}
          disabled={p.running}
          onChange={(v) => p.onSettings({ ...p.settings, useSafer: v })}
        />
        {FILTERS.filter((f) => !(broker && f.key === 'skipCarrierBroker')).map((f) => (
          <Switch key={f.key} label={f.label} checked={p.filters[f.key]} onChange={(v) => p.onFilters({ ...p.filters, [f.key]: v })} />
        ))}
        {!broker && <CargoSelect filters={p.filters} onFilters={p.onFilters} />}
      </div>

      <details className="advanced">
        <summary><Icon name="file" size={14} />{t('Advanced settings')}</summary>
        <div className="controls">{ADVANCED_FIELDS.map(numberInput)}</div>
        <p className="rules">
          {broker
            ? t('Always: freight brokers with active broker authority, email required, AUTHORIZED only. With SAFER verification the authority status comes live from SAFER for every MC; without it, from the FMCSA files (L&I + Motus).')
            : t('Always: carriers only (brokers are skipped), email required, AUTHORIZED only. With SAFER verification the authority status comes live from SAFER for every MC; without it, from the FMCSA files (L&I + Motus).')}
        </p>
      </details>

      {!p.running && <div className={`status ${p.status.tone === 'error' ? 'error' : ''}`}>{p.status.text}</div>}
      {p.backendOk === false && <div className="status error">{t('Server not reachable. Please reload the page in a minute.')}</div>}
    </div>
  )
}

/** iOS-style toggle built on a real checkbox (keyboard and screen readers work as usual). */
function Switch({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`switch ${disabled ? 'disabled' : ''}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="track"><span className="thumb" /></span>
      {label}
    </label>
  )
}

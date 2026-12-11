import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ResultsTable } from '../components/ResultsTable'
import { SheetsDialog } from '../components/SheetsDialog'
import { Icon } from '../components/Icon'
import { ScanPanel } from '../components/ScanPanel'
import { StatsBar } from '../components/StatsBar'
import { LeadsPanel } from '../components/LeadsPanel'
import { AUTO_LEADS_KEY, SignUpDialog } from '../components/SignUpGate'
import { AUTO_LEADS_EVENT, localDay, markDone, OPEN_PIPELINE_EVENT, PIPELINE_SAVED_EVENT } from '../lib/progress'
import { useMe } from '../lib/me'
import { useLeads } from '../hooks/useLeads'
import { useScanner, type ScanProgress, type ScanSettings } from '../hooks/useScanner'
import { track } from '../lib/analytics'
import { CAR_HAULERS, passesFilters, trailerPasses, type Filters, type TrailerInfo } from '../lib/carrier'
import { crm } from '../lib/crm'
import { copyForSheets, downloadCsv, downloadVcf, downloadXlsx, onExportNotice, printCallSheet } from '../lib/export'
import { formatPhone } from '../lib/format'
import { loadState, saveState } from '../lib/storage'
import type { LeadKind, ScannedCarrier } from '../types'
import { t, tn } from '../i18n'

const KIND_KEY = 'leadhaul.leadKind'
const readKind = (): LeadKind => { try { return localStorage.getItem(KIND_KEY) === 'broker' ? 'broker' : 'carrier' } catch { return 'carrier' } }

interface SavedState extends ScanProgress {
  settings: ScanSettings
  filters: Filters
}

const DEFAULT_SETTINGS: ScanSettings = {
  startMc: '1000000',
  endMc: '',
  batchSize: '100',
  delayMs: '300',
  saferConcurrency: '3',
  useSafer: true,
}
const DEFAULT_FILTERS: Filters = { skipCarrierBroker: true, onlyActive: true, onlyWithPhone: true }

interface Props {
  /** Which tool is shown: New MC leads or the MC range scanner. */
  mode: 'leads' | 'range'
  /** Current hash; "#/leads?go=1" starts loading leads for 7 days. */
  hash: string
  /** Changes on every navigation, so the same "?go" link works twice. */
  navKey: number
  backendOk: boolean | null
  copy: (text: string, what?: string) => void
  toast: (message: string) => void
  /** Shown inside the dispatch board: New MC leads only, without the mode switch. */
  embedded?: boolean
}

/** The two tools (New MC leads and the MC range scanner) with their results; both keep running in the background. */
export function ScannerPage({ mode, hash, navKey, backendOk, copy, toast, embedded }: Props) {
  const me = useMe()
  /** The free-account dialog, shown when a visitor who is not signed in starts a tool. */
  const [gate, setGate] = useState(false)
  const closeGate = useCallback(() => setGate(false), [])
  const saved = useMemo(() => loadState<SavedState>(), [])
  const [settings, setSettings] = useState<ScanSettings>({ ...DEFAULT_SETTINGS, ...saved.settings })
  const [filters, setFilters] = useState<Filters>({ ...DEFAULT_FILTERS, ...saved.filters })
  const onAdvance = useCallback((mc: number) => setSettings((s) => ({ ...s, startMc: String(mc) })), [])
  const scanner = useScanner(saved, onAdvance)
  // New leads keep a list per kind, so switching between carriers and brokers is instant and both keep loading.
  const [leadKind, setLeadKindState] = useState<LeadKind>(readKind)
  const setLeadKind = (k: LeadKind) => {
    setLeadKindState(k)
    try { localStorage.setItem(KIND_KEY, k) } catch { /* not remembered */ }
    track('leads_kind', { kind: k })
  }
  const carrierLeads = useLeads('carrier')
  const brokerLeads = useLeads('broker')
  const leads = leadKind === 'broker' ? brokerLeads : carrierLeads
  // The period of the leads on screen (kept across reloads), else one day.
  const [period, setPeriod] = useState(leads.days || 1)
  /** Google Sheets dialog: rows copied, or null when closed. */
  const [sheets, setSheets] = useState<{ rows: number; copied: boolean } | null>(null)
  useEffect(() => onExportNotice(toast), [toast])

  const { rows, checked, saferRejected, nextMc } = scanner
  useEffect(() => {
    saveState<SavedState>({ settings, filters, rows, checked, saferRejected, nextMc })
  }, [settings, filters, rows, checked, saferRejected, nextMc])

  // Broker lists keep brokers that also haul freight: "skip carrier + broker" applies to carrier lists only.
  const scanKind: LeadKind = settings.kind ?? 'carrier'
  const scanFilters = useMemo(() => (scanKind === 'broker' ? { ...filters, skipCarrierBroker: false, cargo: '' } : filters), [filters, scanKind])
  const leadFilters = useMemo(() => (leadKind === 'broker' ? { ...filters, skipCarrierBroker: false, cargo: '' } : filters), [filters, leadKind])
  // Car haulers: open or enclosed, asked from the server for the car haulers on screen (signed-in users only).
  const [trailers, setTrailers] = useState<Map<string, TrailerInfo>>(() => new Map())
  const asked = useRef(new Set<string>())
  const visibleRaw = useMemo(() => rows.filter((c) => passesFilters(c, scanFilters)), [rows, scanFilters])
  const leadsRaw = useMemo(() => leads.rows.filter((c) => passesFilters(c, leadFilters)), [leads.rows, leadFilters])
  useEffect(() => {
    if (!me || filters.cargo !== CAR_HAULERS) return
    const want = [...leadsRaw, ...visibleRaw].filter((c) => c.dot && c.cargo?.includes(CAR_HAULERS) && !asked.current.has(c.dot))
    if (!want.length) return
    want.forEach((c) => asked.current.add(c.dot))
    let stop = false
    void (async () => {
      for (let i = 0; i < want.length && !stop; i += 300) {
        try {
          const got = await crm.leadTrailers(want.slice(i, i + 300).map((c) => ({ dot: c.dot, mc: c.mc, legalName: c.legalName, dbaName: c.dbaName, email: c.email })))
          setTrailers((m) => { const n = new Map(m); for (const info of got) n.set(info.dot, info); return n })
        } catch { want.slice(i, i + 300).forEach((c) => asked.current.delete(c.dot)) }
      }
    })()
    return () => { stop = true }
  }, [me, filters.cargo, leadsRaw, visibleRaw])
  // Sales pipeline: which of these companies the dispatcher already saved, and saving one more.
  const [savedMcs, setSavedMcs] = useState<Set<number>>(() => new Set())
  /** Call-backs due today in the pipeline (for the strip above the list). */
  const [dueToday, setDueToday] = useState(0)
  useEffect(() => {
    if (!me) { setSavedMcs(new Set()); setDueToday(0); return }
    let live = true
    crm.prospects().then((list) => {
      if (!live) return
      setSavedMcs(new Set(list.map((p) => Number(p.mc))))
      const today = localDay()
      setDueToday(list.filter((p) => !['signed', 'lost'].includes(p.status) && p.nextOn && p.nextOn <= today).length)
    }, () => undefined)
    return () => { live = false }
  }, [me])
  /** Opens the pipeline: inside the board it switches the section; on the site it goes to the board. */
  const openPipeline = useCallback(() => {
    track('pipeline_open', { from: embedded ? 'leads_board' : 'leads_site' })
    if (embedded) dispatchEvent(new Event(OPEN_PIPELINE_EVENT))
    else location.hash = '#/crm?pipeline'
  }, [embedded])
  const saveLead = useCallback((c: ScannedCarrier) => {
    setSavedMcs((s) => new Set(s).add(c.mc))
    track('pipeline_save', { kind: c.entityTypes.includes('B') && !c.entityTypes.includes('C') ? 'broker' : 'carrier', from: mode })
    crm.addProspect({
      mc: String(c.mc), dot: c.dot, name: c.legalName || c.dbaName || `MC ${c.mc}`,
      kind: c.entityTypes.includes('B') && !c.entityTypes.includes('C') ? 'broker' : 'carrier',
      phone: formatPhone(c.phone || c.cellPhone || ''), email: c.email, state: c.state, trucks: c.powerUnits,
    }).then(
      () => { toast(t('{name} saved to your sales pipeline', { name: c.legalName || `MC ${c.mc}` })); dispatchEvent(new Event(PIPELINE_SAVED_EVENT)) },
      (e: Error) => { setSavedMcs((s) => { const n = new Set(s); n.delete(c.mc); return n }); toast(e.message) },
    )
  }, [mode, toast])
  const tagTrailer = useCallback((dot: string, kind: TrailerInfo['kind']) => {
    setTrailers((m) => new Map(m).set(dot, kind ? { dot, kind, source: 'your tag', sure: true } : { dot, kind: '', source: '', sure: false }))
    track('trailer_tag', { kind })
    void crm.tagTrailer(dot, kind).catch(() => toast(t('Could not save the tag, try again')))
  }, [toast])
  const visible = useMemo(() => visibleRaw.filter((c) => trailerPasses(scanFilters, trailers.get(String(Number(c.dot))))), [visibleRaw, scanFilters, trailers])
  const leadsVisible = useMemo(() => leadsRaw.filter((c) => trailerPasses(leadFilters, trailers.get(String(Number(c.dot))))), [leadsRaw, leadFilters, trailers])
  const isLeads = mode === 'leads'
  const kindNow = isLeads ? leadKind : scanKind
  const shown = isLeads ? leadsVisible : visible
  const runningNow = isLeads ? leads.running : scanner.running

  const startLeads = (days = period) => {
    if (!me) return setGate(true)
    track('leads_start', { days, kind: leadKind })
    markDone('leads')
    void leads.start(days)
  }

  /** `noun` names the list for analytics (English); `label` gives the toast its "5 emails". */
  const copyAll = (values: string[], noun: string, label: (n: number) => string) => {
    const unique = [...new Set(values.filter(Boolean))]
    copy(unique.join('\n'), label(unique.length))
    track('copy_all', { what: noun, count: unique.length })
  }

  // Record how each scan ended (done, paused, error) once it stops running.
  const wasRunning = useRef(false)
  useEffect(() => {
    if (wasRunning.current && !scanner.running) {
      track('scan_end', { status: scanner.status.text.slice(0, 120), checked, found: visible.length })
    }
    wasRunning.current = scanner.running
  }, [scanner.running, scanner.status.text, checked, visible.length])

  const start = () => {
    if (!me) return setGate(true)
    track('scan_start', {
      from: settings.startMc, to: settings.endMc || null, batch: settings.batchSize, safer: settings.useSafer, kind: scanKind,
    })
    void scanner.start(settings)
  }

  // Switching the scanner between carriers and brokers starts a new result list.
  const lastScanKind = useRef(scanKind)
  useEffect(() => {
    if (lastScanKind.current === scanKind) return
    lastScanKind.current = scanKind
    if (rows.length) scanner.clear()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanKind])

  // Results (and any list kept in this browser) are shown to signed-in users only.
  const started = !!me && (isLeads ? leads.running || leads.rows.length > 0 : scanner.running || checked > 0 || rows.length > 0)

  // When a run finds its first carrier, bring the results into view (they are below the fold on phones).
  const resultsRef = useRef<HTMLElement>(null)
  const runStartCount = useRef(0)
  const autoScrolled = useRef(false)
  useEffect(() => {
    if (!runningNow) return
    runStartCount.current = isLeads ? 0 : shown.length
    autoScrolled.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runningNow])
  useEffect(() => {
    if (!runningNow || autoScrolled.current || shown.length <= runStartCount.current) return
    autoScrolled.current = true
    const el = resultsRef.current
    if (el && el.getBoundingClientRect().top > innerHeight * 0.5) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [shown.length, runningNow])

  // "#/leads?go=1" (the landing page button) starts loading leads right away.
  useEffect(() => {
    const go = parseInt(new URLSearchParams(hash.split('?')[1] ?? '').get('go') ?? '', 10)
    if (mode !== 'leads' || !Number.isFinite(go)) return
    history.replaceState(null, '', '#/leads')
    if (!me) return setGate(true)
    if (leads.running || backendOk === false) return
    setPeriod(go)
    startLeads(go)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navKey])

  // Just signed up from the New MC leads dialog, or picked "Find carriers" / "Get leads" on the board: load the leads
  // they came for, no second "Get leads" click. Checked on sign-in and whenever the board asks (AUTO_LEADS_EVENT).
  const autoStart = useRef<() => void>(() => {})
  autoStart.current = () => {
    if (!me || mode !== 'leads') return
    let want = false
    try { want = sessionStorage.getItem(AUTO_LEADS_KEY) === '1'; if (want) sessionStorage.removeItem(AUTO_LEADS_KEY) } catch { /* they press the button */ }
    if (!want || leads.running || leads.rows.length > 0 || backendOk === false) return
    track('leads_after_signup', { days: period })
    startLeads(period)
  }
  useEffect(() => {
    if (me) setGate(false)
    autoStart.current()
  }, [me, mode])
  useEffect(() => {
    const on = () => autoStart.current()
    addEventListener(AUTO_LEADS_EVENT, on)
    return () => removeEventListener(AUTO_LEADS_EVENT, on)
  }, [])

  return (
    <>
      {!embedded && <ToolHero mode={mode} />}
      <section id="scanner" className="section-anchor tools">
        {!embedded && <div className="mode-tabs" role="tablist" aria-label={t('Mode')}>
          <a href="#/leads" role="tab" aria-selected={isLeads} className={isLeads ? 'on' : ''}>
            <Icon name="zap" size={18} />
            <span><b>{t('New MC leads')} <span className="new-tag">{t('NEW')}</span></b><small>{t('Carriers and brokers that just got authority')}</small></span>
          </a>
          <a href="#/scan" role="tab" aria-selected={!isLeads} className={!isLeads ? 'on' : ''}>
            <Icon name="scan" size={18} />
            <span><b>{t('Scan MC range')}</b><small>{t('Walk MC numbers one by one')}</small></span>
          </a>
        </div>}
        {isLeads ? (
          <LeadsPanel
            kind={leadKind}
            onKind={setLeadKind}
            period={period}
            onPeriod={setPeriod}
            filters={filters}
            onFilters={setFilters}
            running={leads.running}
            status={leads.status}
            done={leads.done}
            total={leads.total}
            found={leadsVisible.length}
            fetchedAt={leads.fetchedAt}
            onStart={() => startLeads()}
            onStop={leads.stop}
            onViewResults={() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          />
        ) : (
        <ScanPanel
        settings={settings}
        onSettings={setSettings}
        filters={filters}
        onFilters={setFilters}
        backendOk={backendOk}
        running={scanner.running}
        status={scanner.status}
        hasResults={rows.length > 0}
        found={visible.length}
        checked={checked}
        onStart={start}
        onStop={scanner.stop}
        onViewResults={() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        />
        )}
      </section>

      {started && (
        <section ref={resultsRef} id="results" className="section-anchor">
          {isLeads && <PipelineStrip saved={savedMcs.size} due={dueToday} onOpen={openPipeline} />}
          <ResultsTable
            carriers={shown}
            running={runningNow}
            kind={kindNow}
            leads={isLeads}
            onCopy={(text) => copy(text)}
            onExport={(format) => {
              if (!shown.length) return toast(t('No data'))
              track('csv_export', { rows: shown.length, mode, format })
              if (format === 'xlsx') downloadXlsx(shown)
              else if (format === 'csv') downloadCsv(shown)
              else if (format === 'vcf') downloadVcf(shown)
              else if (format === 'print') printCallSheet(shown)
              else copyForSheets(shown).then(
                () => setSheets({ rows: shown.length, copied: true }),
                () => setSheets({ rows: shown.length, copied: false }),
              )
            }}
            fresh={isLeads ? leads.fresh : undefined}
            trailers={filters.cargo === CAR_HAULERS && me ? trailers : undefined}
            onTagTrailer={tagTrailer}
            saved={me ? savedMcs : undefined}
            onSave={me ? saveLead : undefined}
            onCopyList={(kind, list) => kind === 'emails'
              ? copyAll(list.map((c) => c.email), 'new emails', (n) => tn(n, '{n} new email', '{n} new emails'))
              : copyAll(list.flatMap((c) => [c.phone, c.cellPhone]).filter(Boolean).map(formatPhone), 'new phones', (n) => tn(n, '{n} new phone', '{n} new phones'))}
            onCopyEmails={() => copyAll(shown.map((c) => c.email), 'emails', (n) => tn(n, '{n} email', '{n} emails'))}
            onCopyPhones={() => copyAll(shown.flatMap((c) => [c.phone, c.cellPhone]).filter(Boolean).map(formatPhone), 'phones', (n) => tn(n, '{n} phone', '{n} phones'))}
            onClear={() => confirm(t('Delete all found records?')) && (isLeads ? leads.clear() : scanner.clear())}
          />
          {!isLeads && <StatsBar
            current={scanner.current}
            checked={checked}
            found={visible.length}
            withPhone={visible.filter((c) => c.phone || c.cellPhone).length}
            saferRejected={saferRejected}
            rate={scanner.rate}
          />}
        </section>
      )}
      {sheets && (
        <SheetsDialog
          {...sheets}
          onClose={() => setSheets(null)}
          onCopyAgain={() => copyForSheets(shown).then(() => toast(t('Copied again')), () => setSheets({ rows: shown.length, copied: false }))}
          onDownload={(f) => { track('csv_export', { rows: shown.length, mode, format: f, from: 'sheets' }); (f === 'xlsx' ? downloadXlsx : downloadCsv)(shown); setSheets(null) }}
        />
      )}
      {!me && !embedded && <ResultsPreview kind={kindNow} onUnlock={() => setGate(true)} />}
      {gate && <SignUpDialog mode={mode} onClose={closeGate} />}

    </>
  )
}

const HERO = {
  leads: {
    chip: t('Updated daily from FMCSA'),
    title: <>{t('New MC leads')} <span>{t('with phone and email')}</span></>,
    lead: t('Carriers and freight brokers that just got their operating authority — most of them don’t have a dispatcher yet. Pick a period, get the list, then call or export it.'),
    facts: [t('150+ new carriers a day'), t('Phone and email for each'), t('Excel, Sheets and CSV export')],
  },
  range: {
    chip: t('Verified live on SAFER'),
    title: <>{t('MC scanner')} <span>{t('for any MC range')}</span></>,
    lead: t('Walk MC numbers one by one and keep only authorized carriers or freight brokers with a phone and email — each one re-checked on SAFER.'),
    facts: [t('Carriers or brokers'), t('Live SAFER check'), t('Excel, Sheets and CSV export')],
  },
}

/**
 * Above the leads: what the "Save" buttons are for, and the pipeline they fill. Before the first save it explains the
 * idea (call → save → call-back → signed carrier); after, it counts what's in the pipeline and opens it.
 */
function PipelineStrip({ saved, due, onOpen }: { saved: number; due: number; onOpen: () => void }) {
  return (
    <div className={`pipe-strip ${saved ? 'has' : ''}`}>
      <span className="pipe-strip-ico"><Icon name="funnel" size={15} /></span>
      {saved ? (
        <div className="pipe-strip-text">
          <b>{t('Your sales pipeline')}: {tn(saved, '{n} carrier', '{n} carriers')}{due > 0 && <em> · {tn(due, '{n} to call today', '{n} to call today')}</em>}</b>
          <span>{t('Log calls, set call-backs and mark them signed — signed carriers go straight onto your board.')}</span>
        </div>
      ) : (
        <div className="pipe-strip-text">
          <b>{t('Calling these carriers? Press “Save” on the ones you call.')}</b>
          <span>{t('They go to your sales pipeline: notes, call-back reminders in your morning email, and one click to add them as your carrier when they sign.')}</span>
        </div>
      )}
      <button className={saved ? 'primary' : ''} onClick={onOpen}>{saved ? t('Open pipeline') : t('How it works')}<Icon name="arrow" size={15} /></button>
    </div>
  )
}

/** The page header on the site (inside the board the tool shows only its panel). */
function ToolHero({ mode }: { mode: 'leads' | 'range' }) {
  const h = HERO[mode]
  return (
    <header className="tool-hero">
      <span className="hp3-chip"><i />{h.chip}</span>
      <h1>{h.title}</h1>
      <p>{h.lead}</p>
      <ul>{h.facts.map((f) => <li key={f}><Icon name="check" size={15} />{f}</li>)}</ul>
    </header>
  )
}

/** Made-up rows that show what the list looks like before signing in; contacts stay hidden. */
const trucks = (n: number) => tn(n, '{n} truck', '{n} trucks')
const SAMPLE = [
  ['Ridge Line Transport LLC', 'Dallas, TX', trucks(3)],
  ['Blue Mesa Freight Inc', 'Phoenix, AZ', trucks(1)],
  ['Great Lakes Haulers LLC', 'Toledo, OH', trucks(2)],
  ['Peach State Logistics LLC', 'Atlanta, GA', trucks(1)],
  ['Silver Creek Carriers LLC', 'Reno, NV', trucks(4)],
]
const SAMPLE_BROKERS = [
  ['Northline Freight Brokerage LLC', 'Chicago, IL', t('Broker')],
  ['Coastal Lane Logistics Inc', 'Savannah, GA', t('Broker')],
  ['Prairie Route Shipping LLC', 'Omaha, NE', t('Broker')],
  ['Summit Cargo Partners LLC', 'Denver, CO', t('Broker')],
  ['Harbor Point Logistics LLC', 'Tacoma, WA', t('Broker')],
]

function ResultsPreview({ kind, onUnlock }: { kind: LeadKind; onUnlock: () => void }) {
  const rows = kind === 'broker' ? SAMPLE_BROKERS : SAMPLE
  return (
    <section className="preview" aria-label={t('Example of the results')}>
      <div className="preview-head">
        <h3>{t('What you get')}</h3>
        <span>{t('Example rows · the real list loads after you sign in')}</span>
      </div>
      <div className="preview-body">
        <table className="results preview-table">
          <thead><tr><th>{t('Company')}</th><th>MC</th><th>{t('Location')}</th><th>{t('Fleet')}</th><th>{t('Phone')}</th><th>{t('Email')}</th><th>{t('Authority')}</th></tr></thead>
          <tbody>
            {rows.map(([name, place, fleet], i) => (
              <tr key={name}>
                <td><b>{name}</b></td>
                <td className="num">MC-17{String(48 + i * 7).padStart(2, '0')}xxx</td>
                <td>{place}</td>
                <td>{fleet}</td>
                <td><span className="hidden-val">(000) 000-0000</span></td>
                <td><span className="hidden-val">name@company.com</span></td>
                <td><span className="preview-ok"><Icon name="check" size={13} />{t('Active')}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="preview-lock">
          <div>
            <b>{kind === 'broker' ? t('Phone and email for every broker') : t('Phone and email for every carrier')}</b>
            <span>{t('Free account · No credit card')}</span>
            <button className="primary" onClick={onUnlock}><Icon name="zap" size={15} />{t('Show the real list')}</button>
          </div>
        </div>
      </div>
    </section>
  )
}

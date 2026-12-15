import { useEffect, useState } from 'react'
import { api } from '../api'
import { SignUpDialog } from '../components/SignUpGate'
import { useMe } from '../lib/me'
import { CarrierDetails } from '../components/CarrierDetails'
import { PublicRecords } from '../components/PublicRecords'
import { Icon, type IconName } from '../components/Icon'
import { CompanySkeleton } from '../components/Skeleton'
import { Pill, StatusPill } from '../components/ui'
import { track } from '../lib/analytics'
import { markDone } from '../lib/progress'
import { entityLabel } from '../lib/carrier'
import { formatPhone } from '../lib/format'
import { fmtNum, t, tn } from '../i18n'
import { checkSafer } from '../lib/safer'
import type { CarrierProfile, LookupResult, LookupType, SaferChecked } from '../types'

const TYPES: { value: LookupType; label: string }[] = [
  { value: 'auto', label: t('Auto') },
  { value: 'mc', label: 'MC' },
  { value: 'dot', label: 'USDOT' },
  { value: 'email', label: t('Email') },
  { value: 'phone', label: t('Phone') },
]
const KIND_LABEL = { mc: 'MC', dot: 'USDOT', email: t('email'), phone: t('phone') }
/** "MC or USDOT": what a query was searched as. */
const kindsText = (kinds: (keyof typeof KIND_LABEL)[]) =>
  kinds.map((k) => KIND_LABEL[k]).reduce((a, b) => (a ? t('{a} or {b}', { a, b }) : b), '')
/** Show every profile fully only for small result sets; larger ones start collapsed. */
const EXPAND_UP_TO = 3

export const lookupHref = (q: string, type: LookupType = 'auto') =>
  `#/lookup?${new URLSearchParams(type === 'auto' ? { q } : { q, type })}`

function SaferLive({ mc, onResult }: { mc: number; onResult: (s: SaferChecked | null) => void }) {
  const [status, setStatus] = useState(t('Checking SAFER…'))

  useEffect(() => {
    const ctrl = new AbortController()
    setStatus(t('Checking SAFER…'))
    checkSafer(mc, ctrl.signal, setStatus).then(
      (snap) => {
        if (snap.found) {
          onResult({ ...snap, checkedAt: new Date().toISOString() })
          setStatus('')
        } else {
          onResult(null)
          setStatus(t('MC-{mc} is not on SAFER.', { mc }))
        }
      },
      (e: Error) => !ctrl.signal.aborted && setStatus(t('SAFER check failed: {error}', { error: e.message })),
    )
    return () => ctrl.abort()
  }, [mc, onResult])

  return status ? <p className="muted small-text">{status}</p> : null
}

function Contact({ value, display, onCopy }: { value: string; display: string; onCopy: (text: string) => void }) {
  if (!value) return null
  return (
    <span className="contact">
      <a href={lookupHref(value)} title={t('Find every company with this contact')}>{display}</a>
      <button className="copy-btn" title={t('Copy')} aria-label={t('Copy {value}', { value: display })} onClick={() => {
        onCopy(display)
        track('copy', { what: value.includes('@') ? 'email' : 'phone', from: 'lookup' })
      }}><Icon name="copy" size={13} /></button>
    </span>
  )
}

function ProfileCard({ p, expanded, onCopy, limited }: { p: CarrierProfile; expanded: boolean; onCopy: (text: string) => void; limited?: boolean }) {
  const [open, setOpen] = useState(expanded)
  const [safer, setSafer] = useState<SaferChecked | null>(null)
  const a = p.authority
  const carrierAuthority = a && (a.common === 'A' || a.contract === 'A' || a.motusCarrier === 'A')

  return (
    <section className="panel profile">
      <div className="profile-head">
        <div>
          <h2>{p.legalName || t('(no name)')}{p.dbaName && <span className="muted"> · DBA {p.dbaName}</span>}</h2>
          <div className="profile-meta">
            {p.mc != null && <span>MC-{p.mc}</span>}
            <span>USDOT {p.dot}</span>
            {p.state && <span>{p.state}</span>}
            <span>{entityLabel(p.entityTypes)}</span>
            <span>USDOT <StatusPill code={p.usdotStatus} /></span>
            <span>{t('Authority')} {a ? <Pill tone={carrierAuthority ? 'ok' : 'bad'}>{carrierAuthority ? t('ACTIVE') : t('NOT ACTIVE')}</Pill> : limited ? <Pill tone="warn">{t('NOT CHECKED')}</Pill> : <Pill tone="bad">{t('NONE')}</Pill>}</span>
          </div>
          <div className="profile-contacts">
            <Contact value={p.phone} display={formatPhone(p.phone)} onCopy={onCopy} />
            {formatPhone(p.cellPhone) !== formatPhone(p.phone) && <Contact value={p.cellPhone} display={formatPhone(p.cellPhone)} onCopy={onCopy} />}
            <Contact value={p.email} display={p.email} onCopy={onCopy} />
          </div>
        </div>
        <button className={`details-btn profile-toggle ${open ? 'on' : ''}`} aria-expanded={open} onClick={() => {
          if (!open) track('details_open', { mc: p.mc, dot: p.dot, from: 'lookup' })
          setOpen(!open)
        }}>{t('Details')}<Icon name="chevron" size={14} /></button>
      </div>
      {open && (
        <>
          {p.mc != null && <SaferLive mc={p.mc} onResult={setSafer} />}
          <CarrierDetails carrier={{ ...p, safer: safer ?? undefined }} />
          <h3 className="section-title">{t('Public records')}</h3>
          <PublicRecords name={p.legalName} state={p.state} officers={p.officers} />
        </>
      )}
    </section>
  )
}

function readHash(hash: string): { q: string; type: LookupType } {
  const params = new URLSearchParams(hash.split('?')[1] ?? '')
  const type = params.get('type') as LookupType | null
  return { q: params.get('q') ?? '', type: TYPES.some((o) => o.value === type) ? type! : 'auto' }
}

/**
 * `navigate` keeps searches inside the dispatch board (no page change); on the site the address bar is used.
 * `embedded`: shown inside the board, with a compact header instead of the big hero.
 */
export function LookupPage({ hash, copy, navigate, embedded }: { hash: string; copy: (text: string) => void; navigate?: (hash: string) => void; embedded?: boolean }) {
  const { q, type } = readHash(hash)
  const [input, setInput] = useState(q)
  const [inputType, setInputType] = useState<LookupType>(type)
  const [result, setResult] = useState<LookupResult | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const me = useMe()
  // Searching a company by email requires a free account; MC / USDOT / phone stay open.
  const byEmail = type === 'email' || /@/.test(q)
  const [gate, setGate] = useState(false)
  // FMCSA's open-data API sometimes takes 20–40 s; say so instead of a silent spinner.
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    setSlow(false)
    if (!loading) return
    const timer = setTimeout(() => setSlow(true), 6000)
    return () => clearTimeout(timer)
  }, [loading])

  // The URL is the source of truth, so contact links, back/forward and shared links all work.
  useEffect(() => {
    setInput(q)
    setInputType(type)
    setResult(null)
    setError('')
    setLoading(false)
    setGate(false)
    if (!q) return
    // Email search is gated behind a free account; show the sign-up dialog instead of searching.
    if (byEmail && !me) { setGate(true); track('lookup_gate', { q, type }); return }
    const ctrl = new AbortController()
    setLoading(true)
    ;(byEmail ? api.lookupMember : api.lookup)(q, type, ctrl.signal)
      .then((r) => {
        setResult(r)
        track('lookup', { q, type, kinds: r.kinds.join('+'), results: r.profiles.length })
        if (me) markDone('lookup')
      }, (e: Error) => {
        if (ctrl.signal.aborted) return
        setError(e.message)
        track('lookup_error', { q, type, error: e.message.slice(0, 120) })
      })
      .finally(() => !ctrl.signal.aborted && setLoading(false))
    return () => ctrl.abort()
  }, [q, type, byEmail, me])

  const submit = (e: { preventDefault(): void }) => {
    e.preventDefault()
    if (!input.trim()) return
    const href = lookupHref(input.trim(), inputType)
    if (navigate) navigate(href)
    else location.hash = href
  }

  const shared = result && result.profiles.length > 1 && result.kinds.some((k) => k === 'email' || k === 'phone')

  return (
    <>
      {gate && <SignUpDialog mode="lookup" onClose={() => setGate(false)} />}
      <section className={`hero-band lookup-band ${embedded ? 'in-board' : ''}`}>
        <div className="wrap lookup-hero">
          <span className="hp3-chip"><i />{t('FMCSA records + live SAFER check')}</span>
          <h1>{t('Check any carrier')} <span className="hl">{t('in one search')}</span></h1>
          <p className="hero-sub">
            {t('Search by MC, USDOT, email or phone: FMCSA record, live SAFER check, insurance, state registration, UCC liens and court records — all on one card.')}
          </p>
          <form className="search-box" onSubmit={submit}>
            <Icon name="search" size={20} className="search-icon" />
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('MC-1650101, USDOT 2952744, info@acme.com or (614) 555-1234')}
              aria-label={t('MC, USDOT, email or phone')}
              autoFocus={!embedded}
            />
            <button className="primary big glow" type="submit" disabled={loading}>
              {loading ? <><span className="spinner" /> {t('Searching…')}</> : <>{t('Search')}<Icon name="arrow" size={16} /></>}
            </button>
          </form>
          <div className="search-meta">
            <div className="segmented" role="radiogroup" aria-label={t('Search as')}>
              {TYPES.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={inputType === o.value}
                  className={inputType === o.value ? 'on' : ''}
                  onClick={() => setInputType(o.value)}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <div className="examples">
              <span>{t('Try:')}</span>
              <a href={lookupHref('MC-1650101')}>MC-1650101</a>
              <a href={lookupHref('2952744')}>USDOT 2952744</a>
            </div>
          </div>
        </div>
      </section>

      {!q && <WhatYouGet />}
      {loading && slow && (
        <p className="result-summary muted" role="status">
          {t('FMCSA is answering slowly right now — still searching, this can take up to a minute. Searches you have already made open instantly.')}
        </p>
      )}
      {loading && !result && <CompanySkeleton />}

      {error && <p className="panel error">{error}</p>}
      {result && (
        <>
          <p className="result-summary">
            {result.profiles.length
              ? tn(result.profiles.length, '{n} company for {kind} “{q}”.', '{n} companies for {kind} “{q}”.', {
                n: fmtNum(result.profiles.length) + (result.truncated ? '+' : ''), kind: kindsText(result.kinds), q: result.query,
              })
              : t('Nothing in the FMCSA census for {kind} “{q}”.', { kind: kindsText(result.kinds), q: result.query })}
            {result.limited && (
              <> <Pill tone="warn">{t('FMCSA IS BUSY')}</Pill> {t('FMCSA is not answering right now, so this comes from our weekly copy of the FMCSA census: phone, email and officers are not shown. Search again in a minute for the full record.')}</>
            )}
            {shared && (
              <> <Pill tone="warn">{t('SHARED CONTACT')}</Pill> {t('The same {kind} is on several USDOT records — they may be related companies or a carrier that re-registered under a new number.', { kind: KIND_LABEL[result.kinds[0]] })}</>
            )}
          </p>
          {result.profiles.map((p) => (
            <ProfileCard key={p.dot + '|' + p.mc} p={p} expanded={result.profiles.length <= EXPAND_UP_TO} onCopy={copy} limited={result.limited} />
          ))}
        </>
      )}
    </>
  )
}

const GETS: [IconName, string, string][] = [
  ['shield', t('Authority & SAFER status'), t('Common, contract and broker authority from L&I, re-checked live on SAFER.')],
  ['file', t('Insurance & policy history'), t('BIPD and cargo on file, active policies with insurers, past cancellations.')],
  ['building', t('Fleet & operation'), t('Power units, drivers, cargo types, MCS-150 date, carrier or broker.')],
  ['search', t('Related companies'), t('Other USDOT records sharing the same phone or email — spot re-registrations.')],
  ['database', t('State registration'), t('Business entity status and officers from the state registry where available.')],
  ['bulb', t('UCC liens & courts'), t('Quick links to UCC filings, federal court and bankruptcy records.')],
]

/** Empty state: what one lookup returns. */
function WhatYouGet() {
  return (
    <section className="section lookup-gets">
      <div className="section-head">
        <span className="eyebrow">{t('What you get')}</span>
        <h2>{t('Everything about a company on one card')}</h2>
      </div>
      <div className="gets">
        {GETS.map(([icon, title, text]) => (
          <div key={title} className="get">
            <div className="tile-icon"><Icon name={icon} /></div>
            <div>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

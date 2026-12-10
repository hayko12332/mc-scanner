import { Fragment, memo, useEffect, useMemo, useState } from 'react'
import { track } from '../lib/analytics'
import { authorityLabel, carrierKey, type TrailerInfo } from '../lib/carrier'
import { formatDate, formatNumber, formatPhone } from '../lib/format'
import { fmtNum, LANG, LOCALE, t, tn } from '../i18n'
import type { LeadKind, ScannedCarrier } from '../types'
import { CarrierDetails } from './CarrierDetails'
import { ExportMenu, type ExportFormat } from './ExportMenu'
import { Icon, type IconName } from './Icon'
import { LeadRowsSkeleton } from './Skeleton'

/** Phone or email line: click the value (or the copy button) to copy it. */
function ContactLine({ icon, value, display, hint, onCopy }: {
  icon: IconName
  value: string
  display?: string
  hint?: string
  onCopy: (text: string) => void
}) {
  if (!value) return null
  const copy = () => {
    onCopy(display ?? value)
    track('copy', { what: value.includes('@') ? 'email' : 'phone' })
  }
  return (
    <div className="contact-line">
      <Icon name={icon} size={14} className="contact-icon" />
      <span className="copy contact-value" title={t('{value} — click to copy', { value })} onClick={copy}>{display ?? value}</span>
      {hint && <span className="contact-hint">{hint}</span>}
      <button className="icon-btn" title={t('Copy')} aria-label={t('Copy {value}', { value })} onClick={copy}><Icon name="copy" size={13} /></button>
    </div>
  )
}

/** Freshness of a YYYY-MM-DD grant date: label and color level (hot = today/yesterday, warm = this week). */
function freshness(iso: string) {
  const days = Math.max(0, Math.round((Date.now() - Date.parse(iso + 'T12:00:00Z')) / 86_400_000))
  const date = new Date(iso + 'T12:00:00Z').toLocaleDateString(LOCALE[LANG], { month: 'short', day: 'numeric', timeZone: 'UTC' })
  const ago = days === 0 ? t('Today') : days === 1 ? t('Yesterday') : tn(days, '{n} day ago', '{n} days ago')
  return { days, date, ago, level: days <= 1 ? 'hot' : days <= 7 ? 'warm' : 'cool' }
}

/** Authority status as two aligned rows (icon · title · caption) that never wrap mid-phrase. */
function AuthorityCell({ c }: { c: ScannedCarrier }) {
  const verified = !!(c.safer || c.grantedOn)
  const source = c.safer ? `SAFER ${formatDate(c.safer.checkedAt)}` : c.grantedOn ? 'FMCSA' : t('FMCSA files')
  const fresh = c.grantedOn ? freshness(c.grantedOn) : null
  return (
    <div
      className="cell carrier-auth"
      title={c.safer
        ? t('Verified live on SAFER {date}', { date: formatDate(c.safer.checkedAt) })
        : c.grantedOn ? t('Active authority in FMCSA Motus (updated daily)') : t('From FMCSA files (no live SAFER check)')}
    >
      <div className={`auth-line ${verified ? 'ok' : 'warn'}`}>
        <span className="auth-ico"><Icon name={verified ? 'check' : 'shield'} size={14} /></span>
        <span className="auth-text">
          <b>{t('Authorized')}</b>
          <small>{authorityLabel(c, true)} · {source}</small>
        </span>
      </div>
      {fresh && (
        <div className={`auth-line fresh-${fresh.level}`}>
          <span className="auth-ico"><Icon name="zap" size={14} /></span>
          <span className="auth-text">
            <b>{t('New · {ago}', { ago: fresh.ago })}</b>
            <small>{t('Granted {date}', { date: fresh.date })}</small>
          </span>
        </div>
      )}
    </div>
  )
}

// "Open" alone is the "Abrir" button elsewhere, so the trailer word has its own key ("Open (trailer)") off English.
const OPEN = LANG === 'en' ? 'Open' : t('Open (trailer)')
const TRAILER_LABEL = { open: OPEN, enclosed: t('Enclosed'), both: t('Open + enclosed'), '': '' }
/** Where a trailer type comes from: the server's English words, translated where we know them. */
const trailerSource = (s = '') => (s === 'your tag' ? t('your tag') : s === 'company name or email' ? t('company name or email') : s)

/** Open / enclosed chip of a car hauler, with where it comes from; the dispatcher can set it. */
function TrailerChip({ info, dot, onTag }: { info?: TrailerInfo; dot: string; onTag?: (dot: string, kind: TrailerInfo['kind']) => void }) {
  const k = info?.kind ?? ''
  const label = k ? `${TRAILER_LABEL[k]}${info?.sure ? '' : '?'}` : info ? t('Trailer?') : '…'
  const title = !k
    ? t('Not known yet: no inspections yet. Set it once you know.')
    : info?.sure
      ? t('{type} — from {source}. Change it if you know better.', { type: TRAILER_LABEL[k], source: trailerSource(info?.source) })
      : t('{type} — from {source} (a hint, not confirmed). Change it if you know better.', { type: TRAILER_LABEL[k], source: trailerSource(info?.source) })
  return (
    <label className={`id-chip trailer-chip ${k} ${info?.sure ? 'sure' : ''}`} title={title}>
      {label}
      {onTag && (
        <select aria-label={t('Set trailer type')} value={info?.source === 'your tag' ? k : ''} onChange={(e) => onTag(String(Number(dot)), e.target.value as TrailerInfo['kind'])}>
          <option value="">{info?.source === 'your tag' ? t('Clear my tag') : t('Set…')}</option>
          <option value="open">{OPEN}</option>
          <option value="enclosed">{t('Enclosed')}</option>
          <option value="both">{t('Both')}</option>
        </select>
      )}
    </label>
  )
}

const CarrierRow = memo(function CarrierRow({ carrier: c, index, isNew, onCopy, trailer, showTrailer, onTagTrailer, saved, onSave }: {
  carrier: ScannedCarrier; index: number; isNew?: boolean; onCopy: (text: string) => void
  trailer?: TrailerInfo; showTrailer?: boolean; onTagTrailer?: (dot: string, kind: TrailerInfo['kind']) => void
  /** In the sales pipeline already. */
  saved?: boolean
  /** Saves the company to the sales pipeline (signed-in users). */
  onSave?: (c: ScannedCarrier) => void
}) {
  const [open, setOpen] = useState(false)
  const year = c.addedOn ? new Date(c.addedOn).getFullYear() : null
  const trucks = c.powerUnits ?? 0
  return (
    <div className={`carrier ${open ? 'open' : ''} ${isNew ? 'is-new' : ''}`}>
      <div className="carrier-row">
        <div className="cell carrier-main">
          <span className="row-num">{index + 1}</span>
          <div className="carrier-name">
            <b title={c.dbaName ? `DBA: ${c.dbaName}` : c.legalName}>{isNew && <span className="new-tag">{t('NEW')}</span>}{c.legalName}</b>
            <div className="id-chips">
              <span className="id-chip">MC-{c.mc}</span>
              <span className="id-chip">USDOT {c.dot}</span>
              {showTrailer && c.cargo?.includes('Motor Vehicles') && <TrailerChip info={trailer} dot={c.dot} onTag={onTagTrailer} />}
            </div>
          </div>
        </div>
        <div className="cell carrier-contact">
          <ContactLine icon="phone" value={c.phone} display={formatPhone(c.phone)} onCopy={onCopy} />
          {c.cellPhone && c.cellPhone !== c.phone && (
            <ContactLine icon="phone" value={c.cellPhone} display={formatPhone(c.cellPhone)} hint={t('cell')} onCopy={onCopy} />
          )}
          <ContactLine icon="mail" value={c.email} onCopy={onCopy} />
        </div>
        <AuthorityCell c={c} />
        <div className="cell carrier-fleet">
          {c.state && <span className="fleet-item"><Icon name="pin" size={14} />{c.state}</span>}
          {/* A broker without trucks has no fleet to show. */}
          {(trucks > 0 || c.entityTypes.includes('C')) && <span className="fleet-item"><Icon name="truck" size={14} />{tn(trucks, '{n} truck', '{n} trucks', { n: formatNumber(trucks) })}</span>}
          {year && <span className="fleet-item muted"><Icon name="calendar" size={14} />{t('Since {year}', { year })}</span>}
        </div>
        <div className="cell carrier-act">
          {onSave && (saved
            ? <span className="save-btn saved" title={t('In your sales pipeline')}><Icon name="check" size={14} />{t('Saved')}</span>
            : <button className="save-btn" title={t('Save to your sales pipeline to track calls until they sign')} onClick={() => onSave(c)}><Icon name="plus" size={14} />{t('Save')}</button>)}
          <button className={`details-btn ${open ? 'on' : ''}`} aria-expanded={open} onClick={() => {
            if (!open) track('details_open', { mc: c.mc, from: 'scanner' })
            setOpen(!open)
          }}>
            {t('Details')}<Icon name="chevron" size={14} />
          </button>
        </div>
      </div>
      {open && <div className="carrier-details"><CarrierDetails carrier={c} /></div>}
    </div>
  )
})

/** Divider above each grant day in New MC leads, so the newest day is clearly on top. */
function DayHead({ iso, count, broker }: { iso: string; count: number; broker: boolean }) {
  const f = freshness(iso)
  const long = new Date(iso + 'T12:00:00Z').toLocaleDateString(LOCALE[LANG], { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
  return (
    <div className={`day-head fresh-${f.level}`}>
      <span className="day-dot" />
      <b>{f.days <= 1 ? `${f.ago} · ${long}` : long}</b>
      {f.days === 0 && (
        <span className="day-note" title={t('FMCSA posts most of a day’s new authorities the next morning, so today’s list keeps growing.')}>
          {t('FMCSA adds most of today’s grants tomorrow — this list will grow')}
        </span>
      )}
      <span className="day-count">{broker
        ? tn(count, '{n} new broker', '{n} new brokers')
        : tn(count, '{n} new carrier', '{n} new carriers')}</span>
    </div>
  )
}

/** Header of the block of carriers this browser hasn't loaded before. */
function FreshHead({ count, onCopy, broker }: { count: number; onCopy: (kind: 'emails' | 'phones') => void; broker: boolean }) {
  return (
    <div className="day-head fresh-head">
      <span className="fresh-badge"><Icon name="zap" size={13} />{t('NEW FOR YOU')}</span>
      <b>{t('Since your last load')}</b>
      <span className="day-count">{broker ? tn(count, '{n} broker', '{n} brokers') : tn(count, '{n} carrier', '{n} carriers')}</span>
      <span className="fresh-actions">
        <button onClick={() => onCopy('emails')}><Icon name="mail" size={13} />{t('Copy emails')}</button>
        <button onClick={() => onCopy('phones')}><Icon name="phone" size={13} />{t('Copy phones')}</button>
      </span>
    </div>
  )
}

interface Props {
  carriers: ScannedCarrier[]
  running: boolean
  /** Carriers or brokers: the word in the counts. */
  kind?: LeadKind
  /** New MC leads: the count says "new carriers". */
  leads?: boolean
  /** New MC leads: carriers that are new since this browser's previous load, shown first. */
  fresh?: Set<number>
  onCopy: (text: string) => void
  /** Car haulers: open / enclosed per USDOT (shown when the car-hauler filter is on), and the dispatcher's tag. */
  trailers?: Map<string, TrailerInfo>
  onTagTrailer?: (dot: string, kind: TrailerInfo['kind']) => void
  /** MC numbers already in the sales pipeline, and saving one more (signed-in users). */
  saved?: Set<number>
  onSave?: (c: ScannedCarrier) => void
  /** Copies the emails or phones of a group of carriers. */
  onCopyList?: (kind: 'emails' | 'phones', carriers: ScannedCarrier[]) => void
  onExport: (format: ExportFormat) => void
  onCopyEmails: () => void
  onCopyPhones: () => void
  onClear: () => void
}

/** Rows drawn at first; the rest come with "Show more", so a month of leads opens instantly. */
const PAGE = 300

/** "12 new carriers found" and the like: whole sentences per kind, so each language gets its own plural forms. */
function foundText(n: number, broker: boolean, leads: boolean) {
  if (broker) return leads ? tn(n, '{n} new broker found', '{n} new brokers found') : tn(n, '{n} broker found', '{n} brokers found')
  return leads ? tn(n, '{n} new carrier found', '{n} new carriers found') : tn(n, '{n} carrier found', '{n} carriers found')
}

export function ResultsTable({ carriers, running, kind = 'carrier', leads = false, fresh, onCopy, onCopyList, trailers, onTagTrailer, saved, onSave, ...actions }: Props) {
  const n = carriers.length
  const broker = kind === 'broker'
  const [limit, setLimit] = useState(PAGE)
  useEffect(() => { if (!n) setLimit(PAGE) }, [n])
  const shown = n > limit ? carriers.slice(0, limit) : carriers
  // Per-day counts exclude the carriers shown in the "new since your last load" block.
  const freshList = useMemo(() => carriers.filter((c) => fresh?.has(c.mc)), [carriers, fresh])
  const perDay = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of carriers) if (c.grantedOn && !fresh?.has(c.mc)) m.set(c.grantedOn, (m.get(c.grantedOn) ?? 0) + 1)
    return m
  }, [carriers, fresh])
  return (
    <>
      <div className="results-head">
        <h3>
          {foundText(n, broker, leads)}
          {running && <span className="muted"> · {t('scanning…')}</span>}
        </h3>
        {n > 0 && (
          <div className="results-actions">
            <ExportMenu count={n} onExport={actions.onExport} />
            <button onClick={actions.onCopyPhones}><Icon name="phone" size={15} />{t('Copy all phones')}</button>
            <button onClick={actions.onCopyEmails}><Icon name="mail" size={15} />{t('Copy all emails')}</button>
            <button onClick={actions.onClear} disabled={running}>{t('Clear')}</button>
          </div>
        )}
      </div>
      <div className="panel registry">
        {n > 0 && (
          <div className="registry-head" aria-hidden="true">
            <span>{t('Company')}</span><span>{t('Contact')}</span><span>{t('Authority')}</span><span>{t('Location & fleet')}</span><span />
          </div>
        )}
        {shown.map((c, i) => {
          const isFresh = !!fresh?.has(c.mc)
          const prev = carriers[i - 1]
          const prevFresh = !!prev && !!fresh?.has(prev.mc)
          return (
          <Fragment key={carrierKey(c)}>
            {isFresh && i === 0 && <FreshHead count={freshList.length} broker={broker} onCopy={(kind) => onCopyList?.(kind, freshList)} />}
            {!isFresh && c.grantedOn && (!prev || prevFresh || c.grantedOn !== prev.grantedOn) && (
              <DayHead iso={c.grantedOn} count={perDay.get(c.grantedOn) ?? 0} broker={broker} />
            )}
            <CarrierRow carrier={c} index={i} isNew={isFresh} onCopy={onCopy} showTrailer={!!trailers} trailer={trailers?.get(String(Number(c.dot)))} onTagTrailer={onTagTrailer} saved={saved?.has(c.mc)} onSave={onSave} />
          </Fragment>
          )
        })}
        {n > limit && (
          <div className="show-more">
            <span>{t('Showing {shown} of {total} — export and copy buttons include all of them.', { shown: fmtNum(limit), total: fmtNum(n) })}</span>
            <button onClick={() => setLimit((l) => l + PAGE * 2)}>{t('Show {n} more', { n: fmtNum(Math.min(PAGE * 2, n - limit)) })}</button>
            <button className="ghost" onClick={() => setLimit(n)}>{t('Show all')}</button>
          </div>
        )}
        {!n && running && <LeadRowsSkeleton />}
        {!n && !running && <p className="muted empty">{broker
          ? t('No brokers matching the filters yet. Press Start to scan further.')
          : t('No carriers matching the filters yet. Press Start to scan further.')}</p>}
      </div>
    </>
  )
}

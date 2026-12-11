import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../Icon'
import { track } from '../../lib/analytics'
import { crm, type Prospect, type ProspectStatus } from '../../lib/crm'
import { formatPhone } from '../../lib/format'
import { api as siteApi } from '../../api'
import { localDay as dayStr } from '../../lib/progress'
import { LOCALE, LANG, t, tn } from '../../i18n'

const OPEN: ProspectStatus[] = ['new', 'called', 'interested', 'agreement']

const STATUS_LABEL: Record<ProspectStatus, string> = {
  new: t('New'),
  called: t('Called'),
  interested: t('Interested'),
  agreement: t('Agreement sent'),
  signed: t('Signed'),
  lost: t('Not interested'),
}

type Filter = 'due' | 'open' | ProspectStatus

/**
 * The dispatcher's sales pipeline: carriers saved from New MC leads, worked call by call until they sign. A call-back
 * day puts them on today's list (and in the morning email); "Signed" makes the carrier part of the board.
 */
export function PipelineView({ toast, openLeads, openCarriers, changed }: {
  toast: (m: string) => void
  /** Opens New MC leads (to save the first ones). */
  openLeads: () => void
  /** Opens the Carriers section (a signed carrier is there). */
  openCarriers: () => void
  /** The board's carriers changed (a lead was signed). */
  changed: () => void
}) {
  const [list, setList] = useState<Prospect[] | null>(null)
  const [err, setErr] = useState('')
  const [filter, setFilter] = useState<Filter | null>(null)
  const load = useCallback(() => crm.prospects().then(setList, (e: Error) => setErr(e.message)), [])
  useEffect(() => { void load() }, [load])

  const today = dayStr()
  const isDue = (p: Prospect) => OPEN.includes(p.status) && !!p.nextOn && p.nextOn <= today
  const counts = useMemo(() => {
    const c: Record<string, number> = { due: 0, open: 0 }
    for (const p of list ?? []) {
      c[p.status] = (c[p.status] ?? 0) + 1
      if (OPEN.includes(p.status)) c.open++
      if (isDue(p)) c.due++
    }
    return c
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, today])
  // Opens on today's calls when there are any, else on everyone still in play.
  const shownFilter: Filter = filter ?? (counts.due ? 'due' : 'open')
  const shown = useMemo(() => (list ?? [])
    .filter((p) => (shownFilter === 'due' ? isDue(p) : shownFilter === 'open' ? OPEN.includes(p.status) : p.status === shownFilter))
    .sort((a, b) => (isDue(b) ? 1 : 0) - (isDue(a) ? 1 : 0) || (a.nextOn ?? '9999').localeCompare(b.nextOn ?? '9999') || b.updatedAt.localeCompare(a.updatedAt)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [list, shownFilter, today])

  /** Changes one lead right away on screen; the server is told in the background (and wins if it refuses). */
  const patch = (p: Prospect, change: { status?: ProspectStatus; notes?: string; nextOn?: string | null }) => {
    setList((l) => l?.map((x) => (x.id === p.id ? { ...x, ...change, updatedAt: new Date().toISOString() } : x)) ?? l)
    if (change.status) track('pipeline_status', { status: change.status })
    crm.updateProspect(p.id, change).then(
      (saved) => setList((l) => l?.map((x) => (x.id === saved.id ? saved : x)) ?? l),
      (e: Error) => { toast(e.message); void load() },
    )
  }
  const sign = (p: Prospect) => {
    track('pipeline_signed', { kind: p.kind })
    crm.signProspect(p.id).then((saved) => {
      setList((l) => l?.map((x) => (x.id === saved.id ? saved : x)) ?? l)
      toast(t('{name} is now a carrier on your board — add its loads, documents and fee there.', { name: p.name }))
      changed()
    }, (e: Error) => toast(e.message))
  }
  /** "Add by MC": FMCSA fills the name and contacts. */
  const [mcIn, setMcIn] = useState('')
  const [adding, setAdding] = useState(false)
  const addByMc = async () => {
    const mc = mcIn.replace(/\D/g, '').slice(0, 10)
    if (!mc) return
    if (list?.some((x) => x.mc === mc)) { toast(t('MC {mc} is already in your pipeline', { mc })); return }
    setAdding(true)
    try {
      const co = await siteApi.lookup(mc, 'mc').then((r) => r.profiles[0], () => undefined)
      if (!co) { toast(t('No company with MC {mc} in FMCSA records', { mc })); return }
      const saved = await crm.addProspect({
        mc, dot: co.dot ?? '', name: co.legalName || co.dbaName || `MC ${mc}`, kind: 'carrier',
        phone: formatPhone(co.phone || co.cellPhone || ''), email: co.email ?? '', state: co.state ?? '', trucks: co.powerUnits ?? null,
      })
      track('pipeline_save', { kind: 'carrier', from: 'pipeline_mc' })
      setList((l) => [saved, ...(l ?? [])])
      setFilter('new')
      setMcIn('')
      toast(t('{name} saved to your sales pipeline', { name: saved.name }))
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setAdding(false)
    }
  }

  const remove = (p: Prospect) => {
    if (!confirm(t('Remove {name} from your pipeline?', { name: p.name }))) return
    setList((l) => l?.filter((x) => x.id !== p.id) ?? l)
    crm.removeProspect(p.id).catch((e: Error) => { toast(e.message); void load() })
  }

  if (err && !list) return <p className="w-msg error">{err}</p>
  if (!list) return <p className="w-msg">{t('Loading…')}</p>

  const tabs: [Filter, string][] = [
    ['due', t('Call today')], ['open', t('In progress')],
    ...(['new', 'called', 'interested', 'agreement', 'signed', 'lost'] as ProspectStatus[]).map((s) => [s, STATUS_LABEL[s]] as [Filter, string]),
  ]

  return (
    <div className="pl">
      <header className="ig-head">
        <div>
          <h1>{t('Sales pipeline')}</h1>
          <p>{t('Carriers you saved from New MC leads: call, take notes, set the next call, mark signed.')}</p>
        </div>
        <div className="pl-head-act">
          <form className="pl-add" onSubmit={(e) => { e.preventDefault(); void addByMc() }}>
            <input value={mcIn} onChange={(e) => setMcIn(e.target.value)} placeholder={t('Add by MC number')} inputMode="numeric" aria-label={t('Add by MC number')} />
            <button type="submit" disabled={adding || !mcIn.trim()}><Icon name="plus" size={14} />{adding ? t('Adding…') : t('Add')}</button>
          </form>
          <button className="primary" onClick={openLeads}><Icon name="zap" size={15} />{t('Find more in New MC leads')}</button>
        </div>
      </header>

      {!list.length ? (
        <div className="pl-empty">
          <span className="pl-empty-ico"><Icon name="funnel" size={22} /></span>
          <b>{t('Your pipeline is empty')}</b>
          <p>{t('In New MC leads, press “Save” next to a carrier you want to call. It lands here, and you keep track of every call until they sign.')}</p>
          <ol>
            <li>{t('Save carriers from New MC leads')}</li>
            <li>{t('Call, write a note, set the next call-back day')}</li>
            <li>{t('Signed? One click makes it a carrier on your board')}</li>
          </ol>
          <button className="primary" onClick={openLeads}><Icon name="zap" size={15} />{t('Open New MC leads')}</button>
        </div>
      ) : (
        <section className="ig-sec">
          <div className="ig-tabs" role="tablist">
            {tabs.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={shownFilter === id} className={shownFilter === id ? 'on' : ''} onClick={() => setFilter(id)}>
                {id === 'due' && <Icon name="phone" size={13} />}{label} <em>{counts[id] ?? 0}</em>
              </button>
            ))}
          </div>
          {!shown.length ? (
            <p className="ig-muted pl-none">{shownFilter === 'due' ? t('No call-backs due today. Set a call-back day on a lead and it shows up here (and in your morning email).') : t('Nobody here yet.')}</p>
          ) : (
            <div className="pl-table" role="table">
              <div className="pl-tr pl-th" role="row">
                <span role="columnheader">{t('Company')}</span>
                <span role="columnheader">{t('Phone')}</span>
                <span role="columnheader">{t('Email')}</span>
                <span role="columnheader">{t('Status')}</span>
                <span role="columnheader">{t('Next call')}</span>
                <span role="columnheader">{t('Notes')}</span>
                <span role="columnheader" aria-label={t('Actions')} />
              </div>
              {shown.map((p) => <Row key={p.id} p={p} due={isDue(p)} today={today} patch={patch} sign={sign} remove={remove} openCarriers={openCarriers} />)}
            </div>
          )}
        </section>
      )}
    </div>
  )
}

function Row({ p, due, today, patch, sign, remove, openCarriers }: {
  p: Prospect; due: boolean; today: string
  patch: (p: Prospect, c: { status?: ProspectStatus; notes?: string; nextOn?: string | null }) => void
  sign: (p: Prospect) => void; remove: (p: Prospect) => void; openCarriers: () => void
}) {
  const [notes, setNotes] = useState(p.notes)
  useEffect(() => setNotes(p.notes), [p.notes])
  const signed = p.status === 'signed'
  const closed = signed || p.status === 'lost'
  const meta = [`MC ${p.mc}`, p.state, p.trucks ? tn(p.trucks, '{n} truck', '{n} trucks') : ''].filter(Boolean).join(' · ')
  return (
    <div role="row" className={`pl-tr ${due ? 'due' : ''} ${closed ? 'closed' : ''}`}>
      <span role="cell" className="pl-co" title={p.name}>
        <b>{p.name}</b>
        <small>{meta}</small>
      </span>
      <span role="cell" className="pl-ph">
        {p.phone ? <a href={`tel:${p.phone.replace(/[^\d+]/g, '')}`} onClick={() => track('pipeline_call')}>{formatPhone(p.phone)}</a> : <i>—</i>}
      </span>
      <span role="cell" className="pl-em" title={p.email}>
        {p.email ? <a href={`mailto:${p.email}`} onClick={() => track('pipeline_email')}>{p.email}</a> : <i>—</i>}
      </span>
      <span role="cell">
        <select className={`pl-st st-${p.status}`} aria-label={t('Status')} value={p.status} onChange={(e) => {
          const s = e.target.value as ProspectStatus
          // "Signed" from the list does what the button does: the carrier goes on the board.
          if (s === 'signed') sign(p)
          else patch(p, { status: s })
        }}>
          {(Object.keys(STATUS_LABEL) as ProspectStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </span>
      <span role="cell">{closed ? <i className="pl-dim">—</i> : <NextCall p={p} due={due} today={today} set={(d) => patch(p, { nextOn: d })} />}</span>
      <span role="cell">
        <input className="pl-note" value={notes} title={notes || undefined} placeholder={t('Add a note…')}
          onChange={(e) => setNotes(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setNotes(p.notes); (e.target as HTMLInputElement).blur() } }}
          onBlur={() => { if (notes !== p.notes) patch(p, { notes }) }} />
      </span>
      <span role="cell" className="pl-acts">
        {signed
          ? <button className="pl-btn ok" onClick={openCarriers} title={t('On your board')}><Icon name="building" size={14} />{t('Carrier')}</button>
          : p.status !== 'lost' && <button className="pl-btn" onClick={() => sign(p)} title={t('Signed? One click makes it a carrier on your board')}><Icon name="check" size={14} />{t('Mark signed')}</button>}
        <button className="pl-x" title={t('Remove')} aria-label={t('Remove')} onClick={() => remove(p)}><Icon name="x" size={14} /></button>
      </span>
    </div>
  )
}

/** The call-back day: a compact chip; a click opens quick picks and a calendar. */
function NextCall({ p, due, today, set }: { p: Prospect; due: boolean; today: string; set: (d: string | null) => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    addEventListener('mousedown', off)
    return () => removeEventListener('mousedown', off)
  }, [open])
  const label = !p.nextOn ? t('Set')
    : p.nextOn < today ? t('Overdue · {date}', { date: niceDay(p.nextOn) })
    : p.nextOn === today ? t('Today')
    : p.nextOn === dayStr(1) ? t('Tomorrow') : niceDay(p.nextOn)
  const pick = (d: string | null) => { set(d); setOpen(false) }
  return (
    <span className="pl-nc" ref={box}>
      <button className={`pl-chip ${due ? 'due' : ''} ${p.nextOn ? '' : 'empty'}`} onClick={() => setOpen(!open)} aria-expanded={open} title={t('Call-back day')}>
        <Icon name="calendar" size={13} />{label}
      </button>
      {open && (
        <span className="pl-pop" role="dialog" aria-label={t('Call-back day')}>
          <button onClick={() => pick(dayStr(0))}>{t('Today')}</button>
          <button onClick={() => pick(dayStr(1))}>{t('Tomorrow')}</button>
          <button onClick={() => pick(dayStr(3))}>{t('In 3 days')}</button>
          <button onClick={() => pick(dayStr(7))}>{t('In a week')}</button>
          <input type="date" value={p.nextOn ?? ''} onChange={(e) => pick(e.target.value || null)} aria-label={t('Call-back day')} />
          {p.nextOn && <button className="pl-clear" onClick={() => pick(null)}>{t('Clear')}</button>}
        </span>
      )}
    </span>
  )
}

function niceDay(iso: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(LOCALE[LANG], { weekday: 'short', month: 'short', day: 'numeric' })
}

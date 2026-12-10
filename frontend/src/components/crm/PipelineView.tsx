import { useCallback, useEffect, useMemo, useState } from 'react'
import { Icon } from '../Icon'
import { track } from '../../lib/analytics'
import { crm, type Prospect, type ProspectStatus } from '../../lib/crm'
import { formatPhone } from '../../lib/format'
import { LOCALE, LANG, t, tn } from '../../i18n'

/** Today and a few days ahead, as YYYY-MM-DD in the person's own time zone. */
const dayStr = (plus = 0) => { const d = new Date(); d.setDate(d.getDate() + plus); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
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
          <p>{t('Carriers you saved from New MC leads. Log each call, set a call-back day, and mark them signed — they move to your Carriers with their contacts.')}</p>
        </div>
        <button className="primary" onClick={openLeads}><Icon name="zap" size={15} />{t('Find more in New MC leads')}</button>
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
            <div className="pl-list">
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
  const when = p.nextOn
    ? (p.nextOn < today ? t('Overdue · {date}', { date: niceDay(p.nextOn) }) : p.nextOn === today ? t('Today') : niceDay(p.nextOn))
    : ''
  return (
    <article className={`pl-row ${due ? 'due' : ''} st-${p.status}`}>
      <div className="pl-who">
        <b>{p.name}</b>
        <span className="pl-ids">
          MC-{p.mc}{p.dot && ` · USDOT ${p.dot}`}{p.state && ` · ${p.state}`}
          {p.trucks != null && p.trucks > 0 && ` · ${tn(p.trucks, '{n} truck', '{n} trucks')}`}
        </span>
        <span className="pl-contact">
          {p.phone && <a href={`tel:${p.phone.replace(/[^\d+]/g, '')}`} onClick={() => track('pipeline_call')}><Icon name="phone" size={13} />{formatPhone(p.phone)}</a>}
          {p.email && <a href={`mailto:${p.email}`} onClick={() => track('pipeline_email')}><Icon name="mail" size={13} />{p.email}</a>}
        </span>
      </div>

      <div className="pl-work">
        <div className="pl-controls">
          <select aria-label={t('Status')} value={p.status} onChange={(e) => {
            const s = e.target.value as ProspectStatus
            // "Signed" from the list does what the button does: the carrier goes on the board.
            if (s === 'signed') sign(p)
            else patch(p, { status: s })
          }}>
            {(Object.keys(STATUS_LABEL) as ProspectStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
          {!signed && p.status !== 'lost' && (
            <label className={`pl-next ${due ? 'due' : ''}`} title={t('Call-back day')}>
              <Icon name="calendar" size={13} />
              <input type="date" value={p.nextOn ?? ''} onChange={(e) => patch(p, { nextOn: e.target.value || null })} aria-label={t('Call-back day')} />
              {when && <em>{when}</em>}
            </label>
          )}
          {!signed && p.status !== 'lost' && (
            <span className="pl-quick">
              <button onClick={() => patch(p, { nextOn: dayStr(1) })}>{t('Tomorrow')}</button>
              <button onClick={() => patch(p, { nextOn: dayStr(3) })}>{t('In 3 days')}</button>
            </span>
          )}
        </div>
        <textarea className="pl-notes" rows={notes ? 2 : 1} value={notes} placeholder={t('Notes — what they said, rate, lanes, trucks…')}
          onChange={(e) => setNotes(e.target.value)} onBlur={() => { if (notes !== p.notes) patch(p, { notes }) }} />
      </div>

      <div className="pl-act">
        {signed
          ? <button className="pl-onboard" onClick={openCarriers}><Icon name="check" size={14} />{t('On your board')}</button>
          : p.status !== 'lost' && <button className="primary" onClick={() => sign(p)}><Icon name="check" size={14} />{t('Signed')}</button>}
        <button className="pl-x" title={t('Remove')} aria-label={t('Remove')} onClick={() => remove(p)}><Icon name="x" size={14} /></button>
      </div>
    </article>
  )
}

function niceDay(iso: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(LOCALE[LANG], { weekday: 'short', month: 'short', day: 'numeric' })
}

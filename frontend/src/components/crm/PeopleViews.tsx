import { Fragment, useState, type FormEvent } from 'react'
import { api } from '../../api'
import {
  addDays, driverPayLabel, dutyLabel, feeLabel, fmtMiles, fmtRpm, gross, hoursLeft, isBroker, payBase, rpm, today, usd, weekStart, words,
  type CarrierInput, type CrmCarrier, type CrmState, type Dispatcher, type FeeType, type Truck, type TruckInput,
} from '../../lib/crm'
import { formatPhone } from '../../lib/format'
import { lp, t, tn } from '../../i18n'
import { Icon } from '../Icon'
import { EditSelect, EditText } from './LoadsTable'
import { CheckBadge, savedCheck, useCheck } from './CheckBadge'
import { CarrierDocs, coiStatus, type CarrierDocsApi } from './CarrierDocs'
import type { CheckRole, CompanyCheck } from '../../lib/crm'

/** A carrier's FMCSA check under its name (re-checked daily on the server; the owner is emailed when it gets worse). */
function CarrierCheck({ state, mc, run }: { state: CrmState; mc: string; run: (mc: string, role: CheckRole) => Promise<CompanyCheck> }) {
  const r = useCheck(mc, 'carrier', run, savedCheck(state, mc, 'carrier'))
  if (mc.replace(/\D/g, '').length < 3) return null
  return <div className="pv-check"><CheckBadge {...r} /></div>
}

const blankCarrier: CarrierInput = { name: '', mc: '', dot: '', phone: '', email: '', notes: '', feeType: 'percent', fee: 0, factoring: '' }

/** Loads, miles and gross this week and this month for one carrier, truck or dispatcher. */
function totals(state: CrmState, key: 'carrierId' | 'dispatcherId' | 'truckId', id: number, value: (l: CrmState['loads'][number]) => number = gross) {
  const week = weekStart(today())
  const weekEnd = addDays(week, 6)
  const month = today().slice(0, 7)
  let week$ = 0, weekLoads = 0, weekMiles = 0, weekMiles$ = 0, month$ = 0, all = 0
  for (const l of state.loads) {
    if (l[key] !== id) continue
    all++
    if (l.date >= week && l.date <= weekEnd) {
      week$ += value(l)
      weekLoads++
      weekMiles += l.loadedMiles
      if (l.loadedMiles) weekMiles$ += gross(l)
    }
    if (l.date.startsWith(month)) month$ += value(l)
  }
  return { week: week$, weekLoads, weekMiles, weekRpm: rpm(weekMiles$, weekMiles), month: month$, all }
}

/** "8", "8%" → 8% of gross; "$300", "300/wk", "300 a week" → $300 flat per week. */
export function parseFee(text: string): { feeType: FeeType; fee: number } {
  const flat = /\$|\/\s*w|wk|week|flat/i.test(text)
  const fee = Math.max(0, Number(text.replace(/[^\d.]/g, '')) || 0)
  return flat ? { feeType: 'flat', fee } : { feeType: 'percent', fee: Math.min(fee, 100) }
}
/** "25%" → 25% of gross; "$0.65/mi" → per loaded mile; "$0.55/mi all" → per mile incl. empty; "$300/load" or "$300" → flat per load. */
export function parseDriverPay(text: string): Pick<Truck, 'payType' | 'payRate'> {
  const n = Math.max(0, Number(text.replace(/[^\d.]/g, '')) || 0)
  if (!n) return { payType: '', payRate: 0 }
  if (/%/.test(text) || (!/\$|mi|load|flat/i.test(text) && n <= 100 && n >= 5)) return { payType: 'percent', payRate: Math.min(n, 100) }
  if (/mi/i.test(text)) return { payType: /all|empty|total/i.test(text) ? 'allmile' : 'mile', payRate: n }
  if (!/load|flat/i.test(text) && n < 5) return { payType: 'mile', payRate: n }
  return { payType: 'flat', payRate: n }
}
// The short forms below ("/load", "/mi", " all", "/wk") are the typing syntax that parseDriverPay / parseFee read
// back, so they stay as they are in every language.
const driverPayShort = (tk: Truck) => !tk.payType || !tk.payRate ? '' : tk.payType === 'percent' ? `${tk.payRate}%`
  : tk.payType === 'flat' ? `${usd(tk.payRate)}/load` : `$${tk.payRate.toFixed(2)}/mi${tk.payType === 'allmile' ? ' all' : ''}`
const feeShort = (c: CrmCarrier) => (!c.fee ? '' : c.feeType === 'flat' ? `${usd(c.fee)}/wk` : `${c.fee}%`)

const RemoveButton = ({ name, onRemove }: { name: string; onRemove: () => void }) => (
  <button className="row-del" title={t('Remove')} aria-label={t('Remove {name}', { name })}
    onClick={() => confirm(t('Remove {name}? Their loads stay in the journal.', { name })) && onRemove()}>×</button>
)

/** Carriers the dispatcher works for: add by MC (filled from FMCSA) or by hand; every cell edits in place. */
export function CarriersView({ state, add, update, remove, check, docs, toast, changed }: {
  state: CrmState
  check: (mc: string, role: CheckRole) => Promise<CompanyCheck>
  add: (c: CarrierInput) => Promise<unknown>
  update: (c: CrmCarrier) => Promise<unknown>
  remove: (id: number) => Promise<unknown>
  /** W-9, COI, authority and the setup packet (not in the demo). */
  docs?: CarrierDocsApi
  toast: (m: string) => void
  changed: () => void
}) {
  const [v, setV] = useState<CarrierInput>(blankCarrier)
  const [open, setOpen] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const set = (k: keyof CarrierInput, value: string) => setV((x) => ({ ...x, [k]: value }))
  const save = (c: CrmCarrier, patch: Partial<CarrierInput>) => { update({ ...c, ...patch }).catch(() => undefined) }

  const fill = async () => {
    const mc = v.mc.replace(/\D/g, '')
    if (!mc) return setNote(t('Enter an MC number first'))
    setNote(t('Looking up MC…'))
    try {
      const r = await api.lookup(mc, 'mc')
      const c = r.profiles[0]
      if (!c) return setNote(t('No carrier found for this MC'))
      setV((x) => ({ ...x, name: c.legalName, dot: c.dot, phone: formatPhone(c.phone || c.cellPhone), email: c.email }))
      setNote(t('Filled from FMCSA — check and press Add'))
    } catch (e) {
      setNote((e as Error).message)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await add(v)
      setV(blankCarrier)
      setNote('')
    } finally {
      setBusy(false)
    }
  }

  // A brokerage pays its carriers: their columns show carrier pay, and there is no dispatch fee.
  const broker = isBroker(state)
  const rows = state.carriers.map((c) => ({ c, t: totals(state, 'carrierId', c.id, broker ? (l) => l.carrierPay ?? 0 : gross) }))
  const sum = (k: 'week' | 'month') => rows.reduce((s, r) => s + r.t[k], 0)

  return (
    <div className="lt">
      <form className="pv-add" onSubmit={submit}>
        <b>{t('Add carrier')}</b>
        <input className="w-mc" placeholder={t('MC number')} aria-label="MC" value={v.mc} onChange={(e) => set('mc', e.target.value)} />
        <button type="button" className="ghost" onClick={fill}><Icon name="search" size={14} />{t('Fill from FMCSA')}</button>
        <input className="w-grow" required placeholder={t('Carrier name')} aria-label={t('Name')} value={v.name} onChange={(e) => set('name', e.target.value)} />
        <input placeholder="USDOT" aria-label="USDOT" value={v.dot} onChange={(e) => set('dot', e.target.value)} />
        <input placeholder={t('Phone')} aria-label={t('Phone')} value={v.phone} onChange={(e) => set('phone', e.target.value)} />
        <input className="w-grow" type="email" placeholder={t('Email')} aria-label={t('Email')} value={v.email} onChange={(e) => set('email', e.target.value)} />
        <button className="primary" disabled={busy}>{t('+ Add carrier')}</button>
      </form>
      {note && <p className="pv-note">{note}</p>}

      <div className="lt-scroll">
        <table className="lt-table pv-table">
          <colgroup>
            <col /><col style={{ width: '8%' }} /><col style={{ width: '10%' }} /><col style={{ width: '13%' }} />{!broker && <col style={{ width: '7%' }} />}
            <col style={{ width: '10%' }} /><col style={{ width: '13%' }} /><col style={{ width: '5%' }} /><col style={{ width: '8%' }} /><col style={{ width: '8%' }} /><col style={{ width: '48px' }} />
          </colgroup>
          <thead>
            <tr>
              <th>{t('Carrier')}</th><th>MC</th><th>{t('Phone')}</th><th>{t('Email')}</th>
              {!broker && <th className="num" title={t('Dispatch fee: a percent of gross (8%) or a flat amount per week ($300/wk)')}>{t('Fee')}</th>}<th>{t('Factoring')}</th><th>{t('Papers')}</th>
              <th className="num">{t('Trucks')}</th><th className="num">{broker ? t('Paid this week') : t('This week')}</th><th className="num">{broker ? t('Paid this month') : t('This month')}</th><th />
            </tr>
          </thead>
          <tbody>
            {!rows.length && <tr className="lt-empty"><td colSpan={11}>{t('No carriers yet. Add one by MC above — each carrier works like a tab of your spreadsheet.')}</td></tr>}
            {rows.map(({ c, t: tt }) => (
              <Fragment key={c.id}>
              <tr className="lt-row">
                <td className="pv-name"><EditText value={c.name} onSave={(x) => x && save(c, { name: x })} /><CarrierCheck state={state} mc={c.mc} run={check} /></td>
                <td className="pv-muted"><EditText value={c.mc} display={c.mc.replace(/\D/g, '') || undefined} onSave={(x) => save(c, { mc: x })} /></td>
                <td><EditText value={c.phone} onSave={(x) => save(c, { phone: x })} /></td>
                <td><EditText value={c.email} onSave={(x) => save(c, { email: x })} /></td>
                {!broker && <td className="num-edit" title={feeLabel(c)}>
                  <EditText align="right" value={feeShort(c)} placeholder={t('set')} onSave={(x) => save(c, parseFee(x))} />
                </td>}
                <td className="pv-muted"><EditText value={c.factoring} placeholder={t('none')} onSave={(x) => save(c, { factoring: x })} /></td>
                <td>
                  <button type="button" className={`cd-chip ${coiStatus(c).tone}`} aria-expanded={open === c.id} onClick={() => setOpen((x) => (x === c.id ? null : c.id))}>
                    {coiStatus(c).text}
                    <small>{(() => { const n = (state.files ?? []).filter((f) => f.carrierId === c.id && f.loadId == null).length; return n ? tn(n, '{n} doc', '{n} docs') : t('Add W-9, COI…') })()}</small>
                  </button>
                </td>
                <td className="num">{state.trucks.filter((tr) => tr.carrierId === c.id).length || '—'}</td>
                <td className="num">{usd(tt.week)}</td>
                <td className="num strong">{usd(tt.month)}</td>
                <td className="c-del"><RemoveButton name={c.name} onRemove={() => void remove(c.id)} /></td>
              </tr>
              {open === c.id && (
                <tr className="cu-loads"><td colSpan={11}>
                  <CarrierDocs carrier={c} state={state} api={docs} save={(patch) => save(c, patch)} toast={toast} changed={changed} broker={broker} />
                </td></tr>
              )}
              </Fragment>
            ))}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={broker ? 6 : 7}>{tn(rows.length, '{n} carrier', '{n} carriers')}{broker ? '' : ` · ${t('fee: type “8%” or “$300/wk”')}`} · {t('authority and insurance re-checked daily, you get an email if something changes')}</td>
                <td className="num">{state.trucks.filter((tr) => tr.carrierId != null).length}</td>
                <td className="num">{usd(sum('week'))}</td>
                <td className="num wk-gross">{usd(sum('month'))}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  )
}

/** Dispatchers (the BB column) and the percent each one earns; name and percent edit in place. */
export interface TeamActions {
  invite: (dispatcherId: number, email: string) => Promise<unknown>
  cancel: (inviteId: number) => Promise<unknown>
  removeMember: (userId: number) => Promise<unknown>
}

/** A dispatcher's own sign-in: invite them by email; they then see only their own loads, documents and pay. */
function TeamAccess({ d, state, team }: { d: Dispatcher; state: CrmState; team: TeamActions }) {
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const member = state.team?.members.find((m) => m.dispatcherId === d.id)
  const invite = state.team?.invites.find((i) => i.dispatcherId === d.id)
  if (member) return (
    <div className="tm"><span className="tm-on">{t('✓ Signs in as {email}', { email: member.email })}</span>
      <button className="w-link" onClick={() => { if (confirm(t('Remove {email}’s access to this board?', { email: member.email }))) void team.removeMember(member.userId) }}>{t('Remove access')}</button></div>
  )
  if (invite && !open) return (
    <div className="tm"><span className="tm-wait">{t('Invite sent to {email}', { email: invite.email })}</span>
      <button className="w-link" onClick={() => { setEmail(invite.email); setOpen(true) }}>{t('Resend')}</button>
      <button className="w-link" onClick={() => void team.cancel(invite.id)}>{t('Cancel')}</button></div>
  )
  if (!open) return <div className="tm"><button className="w-link" onClick={() => setOpen(true)}>{t('+ Invite to sign in')}</button></div>
  return (
    <form className="tm tm-form" onSubmit={(e) => { e.preventDefault(); void team.invite(d.id, email.trim()).then(() => setOpen(false), () => undefined) }}>
      <input type="email" required autoFocus placeholder={`${d.name.toLowerCase().replace(/\W+/g, '')}@email.com`} value={email} onChange={(e) => setEmail(e.target.value)} />
      <button className="primary">{t('Send invite')}</button>
      <button type="button" className="w-link" onClick={() => setOpen(false)}>{t('Cancel')}</button>
    </form>
  )
}

export function DispatchersView({ state, add, save, remove, team }: {
  state: CrmState
  add: (d: Omit<Dispatcher, 'id'>) => Promise<unknown>
  save: (d: Dispatcher) => Promise<unknown>
  remove: (id: number) => Promise<unknown>
  /** Owner only (not in the demo): invite each dispatcher to their own sign-in. */
  team?: TeamActions
}) {
  const [name, setName] = useState('')
  const [percent, setPercent] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    await add({ name: name.trim(), percent: Number(percent) || 0 })
    setName('')
    setPercent('')
  }
  const update = (d: Dispatcher, patch: Partial<Dispatcher>) => { save({ ...d, ...patch }).catch(() => undefined) }

  const broker = isBroker(state)
  const w = words(broker)
  const rows = state.dispatchers.map((d) => {
    const tot = totals(state, 'dispatcherId', d.id)
    const base = totals(state, 'dispatcherId', d.id, (l) => payBase(l, broker))
    return { d, tot, payWeek: (base.week * d.percent) / 100, payMonth: (base.month * d.percent) / 100 }
  })
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0)

  return (
    <div className="lt">
      <form className="pv-add" onSubmit={submit}>
        <b>{broker ? t('Add agent') : t('Add dispatcher')}</b>
        <input className="w-grow" required placeholder={t('Name, e.g. Sergo')} aria-label={t('Name')} value={name} onChange={(e) => setName(e.target.value)} />
        <label className="pv-pct"><input inputMode="decimal" placeholder="5" aria-label={t('Percent of each load')} value={percent} onChange={(e) => setPercent(e.target.value)} /><span>{broker ? t('% of margin') : t('% of each load')}</span></label>
        <button className="primary">{broker ? t('+ Add agent') : t('+ Add dispatcher')}</button>
      </form>

      <div className="lt-scroll">
        <table className="lt-table pv-table">
          <colgroup>
            <col /><col style={{ width: '10%' }} /><col style={{ width: '12%' }} /><col style={{ width: '14%' }} />
            <col style={{ width: '13%' }} /><col style={{ width: '13%' }} /><col style={{ width: '48px' }} />
          </colgroup>
          <thead>
            <tr>
              <th>{w.dispatcher}</th><th className="num">{broker ? t('% of margin') : t('Percent')}</th><th className="num">{t('Loads this week')}</th><th className="num">{t('Booked this week')}</th>
              <th className="num">{t('Pay this week')}</th><th className="num">{t('Pay this month')}</th><th />
            </tr>
          </thead>
          <tbody>
            {!rows.length && <tr className="lt-empty"><td colSpan={7}>{broker
              ? t('No agents yet. Each one gets their own percent of the margin on the loads they book.')
              : t('No dispatchers yet. Each one gets their own percent of the loads they book.')}</td></tr>}
            {rows.map(({ d, tot, payWeek, payMonth }) => (
              <tr key={d.id} className="lt-row">
                <td className="pv-name"><EditText value={d.name} onSave={(x) => x && update(d, { name: x })} />{team && <TeamAccess d={d} state={state} team={team} />}</td>
                <td className="num-edit"><EditText align="right" value={String(d.percent)} display={`${d.percent}%`} onSave={(x) => update(d, { percent: Number(x.replace(/[%\s]/g, '')) || 0 })} /></td>
                <td className="num">{tot.weekLoads}</td>
                <td className="num">{usd(tot.week)}</td>
                <td className="num strong">{usd(Math.round(payWeek))}</td>
                <td className="num">{usd(Math.round(payMonth))}</td>
                <td className="c-del"><RemoveButton name={d.name} onRemove={() => void remove(d.id)} /></td>
              </tr>
            ))}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={2}>{broker ? tn(rows.length, '{n} agent', '{n} agents') : tn(rows.length, '{n} dispatcher', '{n} dispatchers')}</td>
                <td className="num">{sum((r) => r.tot.weekLoads)}</td>
                <td className="num">{usd(sum((r) => r.tot.week))}</td>
                <td className="num wk-gross">{usd(Math.round(sum((r) => r.payWeek)))}</td>
                <td className="num">{usd(Math.round(sum((r) => r.payMonth)))}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  )
}

/** Trucks and drivers of the carriers: what each truck grossed this week, its miles and RPM. */
export interface DriverActions { link: (truckId: number) => Promise<{ url: string; web: string }>; disconnect: (truckId: number) => Promise<unknown> }

const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  return m < 1 ? t('just now') : m < 60 ? t('{n} min ago', { n: m }) : m < 48 * 60 ? t('{n} h ago', { n: Math.round(m / 60) }) : tn(Math.round(m / 1440), '{n} day ago', '{n} days ago')
}

/**
 * The driver's links: Telegram (loads, BOL/POD, live location) and a no-login web page the driver opens on the phone
 * to send pickup / delivery condition photos. Once connected, status and location come in by themselves.
 */
function DriverApp({ tk, state, actions }: { tk: Truck; state: CrmState; actions: DriverActions }) {
  const [links, setLinks] = useState<{ url: string; web: string } | null>(null)
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState('')
  const driver = state.drivers?.find((d) => d.truckId === tk.id)
  const pos = state.positions?.find((p) => p.truckId === tk.id)
  const first = tk.driver ? ` ${tk.driver.split(' ')[0]}` : ''
  const gen = () => { setErr(''); void actions.link(tk.id).then(setLinks, (e: Error) => setErr(e.message)) }
  const tgMsg = links && t('Hi{first}, tap this link to connect to our dispatch in Telegram (loads, BOL/POD photos, location): {url}', { first, url: links.url })
  const webMsg = links && t('Hi{first}, open this link on your phone to send pickup and delivery photos — no app, no login: {url}', { first, url: links.web })
  return (
    <div className="tm">
      {driver && <span className="tm-on">{t('✓ {name} on Telegram', { name: driver.name || t('Driver') })}{pos ? ` · ${pos.live ? `📍 ${t('live')}, ` : '📍 '}${ago(pos.at)}` : ''}</span>}
      {!links && (
        <button className="w-link" onClick={gen}>{driver ? t('Photo link') : t('+ Connect driver')}</button>
      )}
      {driver && <button className="w-link" onClick={() => { if (confirm(t('Disconnect this driver’s Telegram from the truck?'))) void actions.disconnect(tk.id) }}>{t('Disconnect')}</button>}
      {links && (
        <div className="tm-links">
          {links.url && (
            <div className="tm-link">
              <code title={links.url}>Telegram: {links.url.replace(/^https:\/\//, '')}</code>
              <button className="w-link" onClick={() => void navigator.clipboard.writeText(tgMsg!).then(() => setCopied('tg'))}>{copied === 'tg' ? t('Copied ✓') : t('Copy')}</button>
            </div>
          )}
          <div className="tm-link">
            <code title={links.web}>{t('Photos (web)')}: {links.web.replace(/^https:\/\//, '')}</code>
            <button className="w-link" onClick={() => void navigator.clipboard.writeText(webMsg!).then(() => setCopied('web'))}>{copied === 'web' ? t('Copied ✓') : t('Copy')}</button>
            {tk.phone && <a className="w-link" href={`sms:${tk.phone.replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(webMsg!)}`}>{t('Text')}</a>}
          </div>
        </div>
      )}
      {err && <span className="tm-wait">{err}</span>}
    </div>
  )
}

/** What the truck's ELD says now: where it is, and the driver's duty status and hours left. */
function EldLine({ tk, state }: { tk: Truck; state: CrmState }) {
  const u = state.eld?.find((x) => x.truckId === tk.id)
  if (!u) return null
  const low = u.hos?.driveLeftMin != null && u.hos.driveLeftMin < 120
  return (
    <div className="tm tm-eld">
      <span className="tm-on" title={t('{provider} · vehicle {name}', { provider: u.provider === 'samsara' ? 'Samsara' : 'Motive', name: u.name })}>
        📍 {u.address || t('Location unknown')}{u.at ? ` · ${ago(u.at)}` : ''}{u.speedMph ? ` · ${Math.round(u.speedMph)} mph` : ''}
      </span>
      {u.hos && (
        <span className={`tm-hos ${low ? 'low' : ''}`}>
          {dutyLabel(u.hos.status) || 'HOS'}{u.hos.driveLeftMin != null && ` · ${t('{time} drive', { time: hoursLeft(u.hos.driveLeftMin) })}`}{u.hos.cycleLeftMin != null && ` · ${t('{time} cycle', { time: hoursLeft(u.hos.cycleLeftMin) })}`}
        </span>
      )}
    </div>
  )
}

export function TrucksView({ state, add, update, remove, drivers }: {
  state: CrmState
  /** Not in the demo: connect each driver's Telegram. */
  drivers?: DriverActions
  add: (t: TruckInput) => Promise<unknown>
  update: (t: Truck) => Promise<unknown>
  remove: (id: number) => Promise<unknown>
}) {
  const blank = { unit: '', carrierId: state.carriers.length === 1 ? String(state.carriers[0].id) : '', driver: '', phone: '', trailer: '' }
  const [v, setV] = useState(blank)
  const set = (k: keyof typeof v, value: string) => setV((x) => ({ ...x, [k]: value }))
  const save = (tk: Truck, patch: Partial<TruckInput>) => { update({ ...tk, ...patch }).catch(() => undefined) }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    await add({ unit: v.unit.trim(), driver: v.driver.trim(), phone: v.phone.trim(), carrierId: v.carrierId ? Number(v.carrierId) : null, trailerSlots: v.trailer ? Number(v.trailer) : 0 })
    setV((x) => ({ ...blank, carrierId: x.carrierId }))
  }
  const carrierName = new Map(state.carriers.map((c) => [c.id, c.name]))
  const rows = state.trucks
    .map((tk) => ({ tk, s: totals(state, 'truckId', tk.id) }))
    .sort((a, b) => (carrierName.get(a.tk.carrierId ?? -1) ?? '').localeCompare(carrierName.get(b.tk.carrierId ?? -1) ?? '')
      || a.tk.unit.localeCompare(b.tk.unit, undefined, { numeric: true }))
  const sum = (k: 'week' | 'month' | 'weekMiles' | 'weekLoads') => rows.reduce((x, r) => x + r.s[k], 0)

  return (
    <div className="lt">
      <form className="pv-add" onSubmit={submit}>
        <b>{t('Add truck')}</b>
        <input className="w-mc" placeholder={t('Truck #')} aria-label={t('Truck number')} value={v.unit} onChange={(e) => set('unit', e.target.value)} />
        <select className="pv-select" aria-label={t('Carrier')} value={v.carrierId} onChange={(e) => set('carrierId', e.target.value)}>
          <option value="">{t('Carrier')}</option>
          {state.carriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input className="w-grow" placeholder={t('Driver')} aria-label={t('Driver')} value={v.driver} onChange={(e) => set('driver', e.target.value)} />
        <input placeholder={t('Driver phone')} aria-label={t('Driver phone')} value={v.phone} onChange={(e) => set('phone', e.target.value)} />
        <input className="w-mc" placeholder={t('Trailer (cars)')} aria-label={t('Trailer car slots')} inputMode="numeric" title={t('How many cars the trailer holds (3, 4, 7…)')} value={v.trailer} onChange={(e) => set('trailer', e.target.value.replace(/\D/g, '').slice(0, 2))} />
        <button className="primary" disabled={!v.unit.trim() && !v.driver.trim()}>{t('+ Add truck')}</button>
      </form>

      <div className="lt-scroll">
        <table className="lt-table pv-table">
          <colgroup>
            <col style={{ width: '7%' }} /><col style={{ width: '13%' }} /><col /><col style={{ width: '10%' }} /><col style={{ width: '11%' }} />
            <col style={{ width: '5%' }} /><col style={{ width: '7%' }} /><col style={{ width: '8%' }} /><col style={{ width: '6%' }} /><col style={{ width: '8%' }} /><col style={{ width: '48px' }} />
          </colgroup>
          <thead>
            <tr>
              <th>{t('Truck')}</th><th>{t('Carrier')}</th><th>{t('Driver')}</th><th>{t('Phone')}</th><th title={t('How the driver is paid: 25%, $0.65/mi, $0.55/mi all, $300/load')}>{t('Driver pay')}</th>
              <th className="num">{t('Loads')}</th><th className="num">{t('Miles')}</th><th className="num">{t('Gross')}</th><th className="num">RPM</th>
              <th className="num">{t('This month')}</th><th />
            </tr>
            <tr className="pv-sub"><th colSpan={5} /><th colSpan={4} className="pv-group">{t('this week')}</th><th colSpan={2} /></tr>
          </thead>
          <tbody>
            {!rows.length && <tr className="lt-empty"><td colSpan={12}>{t('No trucks yet. Add each truck and its driver to see weekly gross per truck and plan deadhead.')}</td></tr>}
            {rows.map(({ tk, s }) => (
              <tr key={tk.id} className="lt-row">
                <td className="pv-name">
                  <EditText value={tk.unit} display={tk.unit ? `#${tk.unit}` : undefined} onSave={(x) => save(tk, { unit: x })} />
                  <div className="tm tm-trailer"><span className="pv-trailer-l">{t('Trailer')}</span>
                    <EditText value={tk.trailerSlots ? String(tk.trailerSlots) : ''} placeholder={t('cars')} display={tk.trailerSlots ? t('{n}-car', { n: tk.trailerSlots }) : undefined}
                      onSave={(x) => save(tk, { trailerSlots: Math.max(0, Math.min(20, parseInt(x, 10) || 0)) })} />
                  </div>
                </td>
                <td>
                  <EditSelect value={String(tk.carrierId ?? '')} label={t('Carrier')} onSave={(x) => save(tk, { carrierId: x ? Number(x) : null })}
                    options={[['', '—'], ...state.carriers.map((c): [string, string] => [String(c.id), c.name])]} />
                </td>
                <td><EditText value={tk.driver} onSave={(x) => save(tk, { driver: x })} /><EldLine tk={tk} state={state} />{drivers && !state.eld?.some((u) => u.truckId === tk.id) && <DriverApp tk={tk} state={state} actions={drivers} />}</td>
                <td><EditText value={tk.phone} onSave={(x) => save(tk, { phone: x })} /></td>
                <td title={driverPayLabel(tk) || t('Type 25%, $0.65/mi, $0.55/mi all or $300/load')}>
                  <EditText value={driverPayShort(tk)} placeholder={t('set')} onSave={(x) => save(tk, parseDriverPay(x))} />
                </td>
                <td className="num">{s.weekLoads}</td>
                <td className="num">{fmtMiles(s.weekMiles)}</td>
                <td className="num strong">{usd(s.week)}</td>
                <td className="num">{fmtRpm(s.weekRpm)}</td>
                <td className="num">{usd(s.month)}</td>
                <td className="c-del"><RemoveButton name={tk.unit ? t('truck #{unit}', { unit: tk.unit }) : tk.driver} onRemove={() => void remove(tk.id)} /></td>
              </tr>
            ))}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={5}>{tn(rows.length, '{n} truck', '{n} trucks')} · {t('driver pay: type “25%”, “$0.65/mi”, “$0.55/mi all” or “$300/load”')} · <a className="help-link" href={lp('/help/driver-pay-and-trips')} target="_blank" rel="noopener">{t('How it works')}</a></td>
                <td className="num">{sum('weekLoads')}</td>
                <td className="num">{fmtMiles(sum('weekMiles'))}</td>
                <td className="num wk-gross">{usd(sum('week'))}</td>
                <td className="num" />
                <td className="num">{usd(sum('month'))}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  )
}

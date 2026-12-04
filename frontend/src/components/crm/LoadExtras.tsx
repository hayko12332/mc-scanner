import { useEffect, useRef, useState } from 'react'
import {
  billed, CHARGE_NAMES, codPart, daysBetween, driverPayLabel, driverPayOf, gross, tripDriverPay, PAY_LABEL, PAY_METHODS, payOf, shortDate, today, usd, vehicleSlots,
  type Auction, type Charge, type CrmCarrier, type CrmState, type Flag, type FlagInput, type FlagLevel, type Load, type LoadInput, type PayMethod, type Vehicle,
} from '../../lib/crm'
import { flagsFor } from '../../lib/flags'
import { Icon } from '../Icon'
import { lp, t, tn } from '../../i18n'
import { place } from './LoadsTable'

// Parts of the load panel for dispatch boards: the board's own warnings on the broker and lane, how the load is paid
// (factoring / QuickPay / direct / COD), named accessorials, the cars on it with the auction pickup, and the trip it
// belongs to (several cars from different brokers on one truck run → one trip sheet for the driver).

const money = (s: string) => Math.max(0, Number(s.replace(/[$,\s]/g, '')) || 0)
const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export interface FlagsApi { add: (f: FlagInput) => Promise<unknown>; remove: (id: number) => Promise<unknown>; creditCheck?: (loadId: number) => Promise<unknown> }

/** "How it works" link to the help article (opens the site's help in a new tab). */
export function HelpLink({ topic, label = t('How it works') }: { topic: string; label?: string }) {
  return <a className="help-link" href={lp(`/help/${topic}`)} target="_blank" rel="noopener"><Icon name="help" size={13} />{label}</a>
}

/** Text input that saves when you leave it. */
function Cell({ value, onSave, placeholder, className, inputMode, label }: {
  value: string; onSave: (v: string) => void; placeholder?: string; className?: string; inputMode?: 'decimal' | 'numeric'; label: string
}) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return (
    <input className={className} aria-label={label} placeholder={placeholder} inputMode={inputMode} value={v}
      onChange={(e) => setV(e.target.value)} onBlur={() => { if (v.trim() !== value) onSave(v.trim()) }}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
  )
}

const LEVEL: Record<FlagLevel, string> = { block: 'Do not book', warn: 'Careful', ok: 'Approved' }

/**
 * What the board knows about this broker and lane: warnings and "do not book" notes any dispatcher left, and the
 * carrier's factoring company's credit answer. Notes are added right here and the whole team sees them.
 */
export function FlagsBox({ load, state, carrier, api, toast, changed }: {
  load: Load; state: CrmState; carrier?: CrmCarrier; api?: FlagsApi; toast: (m: string) => void; changed: () => void
}) {
  const factor = carrier?.factoring ?? ''
  const hits = flagsFor(state.flags, load, factor)
  const credit = hits.find((f) => f.kind === 'credit')
  const warnings = hits.filter((f) => f.kind !== 'credit')
  const [form, setForm] = useState<null | 'broker' | 'lane'>(null)
  const [level, setLevel] = useState<FlagLevel>('warn')
  const [note, setNote] = useState('')
  const [laneFrom, setLaneFrom] = useState('')
  const [laneTo, setLaneTo] = useState('')
  const [limit, setLimit] = useState('')
  const [manual, setManual] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => { setForm(null); setNote(''); setManual(false) }, [load.id])
  const hasBroker = !!(load.broker.trim() || load.brokerMc)
  // A carrier connected to its factor (Carriers → Papers): the broker's credit is asked by itself, again after 24 hours.
  const link = state.factorLinks?.find((l) => l.carrierId === carrier?.id && l.status !== 'error')
  const [checking, setChecking] = useState(false)
  const asked = useRef('')
  const runCheck = async () => {
    if (!api?.creditCheck) return
    setChecking(true)
    try { await api.creditCheck(load.id); changed() } catch (e) { toast((e as Error).message) } finally { setChecking(false) }
  }
  useEffect(() => {
    const key = `${load.id}:${load.brokerMc}:${carrier?.id}`
    if (!link || !load.brokerMc || !api?.creditCheck || asked.current === key) return
    const fresh = credit && Date.now() - new Date(credit.at).getTime() < 24 * 3600_000
    asked.current = key
    if (!fresh) void runCheck()
  }, [link, load.id, load.brokerMc, carrier?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (f: FlagInput, done: string) => {
    if (!api) return toast(t('Sign in to keep notes for your team'))
    setBusy(true)
    try { await api.add(f); toast(done); setForm(null); setNote(''); setLimit(''); setManual(false); changed() } catch (e) { toast((e as Error).message) } finally { setBusy(false) }
  }
  const base = { broker: load.broker.trim(), brokerMc: load.brokerMc ?? '', origin: '', destination: '', factor: '', amount: 0 }
  const save = () => {
    if (!note.trim()) return toast(t('Write a short note so the other dispatchers know why'))
    if (form === 'broker') void run({ ...base, kind: 'broker', level, note: note.trim() }, level === 'block' ? t('{name} marked “do not book”', { name: load.broker || t('Broker') }) : t('Note saved for the team'))
    else void run({ ...base, broker: '', brokerMc: '', kind: 'lane', level, origin: laneFrom.trim(), destination: laneTo.trim(), note: note.trim() }, t('Lane note saved for the team'))
  }
  const answer = (lv: FlagLevel) => void run({ ...base, kind: 'credit', level: lv, factor, amount: money(limit), note: '' },
    lv === 'ok' ? t('{factor}: approved — saved for this broker', { factor }) : t('{factor}: declined — saved for this broker', { factor }))
  const remove = async (f: Flag) => {
    if (!api || !confirm(t('Remove this note for everyone?'))) return
    await api.remove(f.id).then(changed, (e: Error) => toast(e.message))
  }
  const stateOf = (p: string) => /,\s*([A-Za-z]{2})\b/.exec(p)?.[1]?.toUpperCase() ?? ''
  const who = load.broker.trim() || (load.brokerMc ? `MC ${load.brokerMc}` : t('this broker'))
  const creditText = !credit ? '' : credit.level === 'ok' ? `${t('Approved')}${credit.amount ? ` · ${t('limit {sum}', { sum: usd(credit.amount) })}` : ''}` : credit.level === 'block' ? t('Declined') : t('Call the office')

  return (
    <section className="lxf">
      {warnings.map((f) => (
        <div key={f.id} className={`fl-item ${f.level}`}>
          <Icon name={f.level === 'block' ? 'alert' : 'flag'} size={16} />
          <div className="flx-body">
            <b>{t(LEVEL[f.level])}{f.kind === 'lane' ? ` · ${t('lane {from} → {to}', { from: f.origin || t('anywhere'), to: f.destination || t('anywhere') })}` : ` · ${f.broker || `MC ${f.brokerMc}`}`}</b>
            <span>{f.note}</span>
            <small>{f.by} · {shortDate(f.at.slice(0, 10))}</small>
          </div>
          {api && <button className="x-btn" aria-label={t('Remove note')} title={t('Remove for everyone')} onClick={() => void remove(f)}><Icon name="x" size={14} /></button>}
        </div>
      ))}

      {factor && hasBroker && (
        <div className="fl-credit">
          <Icon name="shield" size={16} />
          <div className="flx-body">
            <b>{t('Credit with {factor}', { factor })}</b>
            {checking ? <span>{t('Asking {factor} about {who}…', { factor, who })}</span>
              : credit ? <span><span className={`tag-pill ${credit.level}`}>{creditText}</span></span>
                : link && !load.brokerMc ? <span>{t('Add the broker’s MC — {factor} is then asked by itself.', { factor })}</span>
                  : <span>{t('Not checked yet.')} {link ? '' : t('Check {who} in {factor}’s app and save the answer.', { who, factor })}</span>}
            {credit && <small>{[credit.note.replace(/ · checked automatically$/, '').replace(/^your approval: \w+ · /, ''), credit.note.includes('automatically') ? t('checked automatically') : t('saved by {name}', { name: credit.by }), shortDate(credit.at.slice(0, 10))].filter(Boolean).join(' · ')}</small>}
          </div>
          <div className="fl-act">
            {link && load.brokerMc && <button className="btn-sm" disabled={checking} onClick={() => void runCheck()}><Icon name="refresh" size={13} />{credit ? t('Check again') : t('Check now')}</button>}
            {!manual && <button className="btn-sm ghost" onClick={() => setManual(true)}>{credit ? t('Change') : t('Save answer')}</button>}
          </div>
          {manual && (
            <div className="fl-manual">
              <span className="ld-input"><i>$</i><input aria-label={t('Credit limit')} placeholder={t('Limit (optional)')} inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} /></span>
              <button className="btn-sm ok" disabled={busy} onClick={() => answer('ok')}>{t('Approved')}</button>
              <button className="btn-sm bad" disabled={busy} onClick={() => answer('block')}>{t('Declined')}</button>
              <button className="btn-sm ghost" onClick={() => setManual(false)}>{t('Cancel')}</button>
            </div>
          )}
        </div>
      )}

      {form ? (
        <div className="fl-form">
          <div className="fl-form-head">
            <b>{form === 'broker' ? t('Team note on {who}', { who }) : t('Team note on a lane')}</b>
            <HelpLink topic="broker-and-lane-notes" />
          </div>
          {form === 'lane' && (
            <div className="ld-grid">
              <label className="ld-field"><span>{t('From')}</span><div className="ld-input"><input aria-label={t('Lane from')} placeholder={t('{st} or a city', { st: stateOf(load.origin) || 'TX' })} value={laneFrom} onChange={(e) => setLaneFrom(e.target.value)} /></div></label>
              <label className="ld-field"><span>{t('To')}</span><div className="ld-input"><input aria-label={t('Lane to')} placeholder={t('{st} or a city', { st: stateOf(load.destination) || 'NY' })} value={laneTo} onChange={(e) => setLaneTo(e.target.value)} /></div></label>
            </div>
          )}
          <div className="fl-level" role="radiogroup" aria-label={t('How serious')}>
            {(['warn', 'block'] as const).map((lv) => (
              <button key={lv} role="radio" aria-checked={level === lv} className={`seg ${level === lv ? 'on' : ''} ${lv}`} onClick={() => setLevel(lv)}>{t(LEVEL[lv])}</button>
            ))}
          </div>
          <label className="ld-field">
            <span>{t('Why')}</span>
            <div className="ld-input"><input aria-label={t('Note')} autoFocus placeholder={form === 'broker' ? t('Pays 60+ days late, double-brokers…') : t('Tolls, no truck parking, appointment only…')} value={note} onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') save() }} /></div>
          </label>
          <div className="fl-form-foot">
            <button className="ghost" onClick={() => setForm(null)}>{t('Cancel')}</button>
            <button className="primary" disabled={busy} onClick={save}>{t('Save for the team')}</button>
          </div>
        </div>
      ) : (
        <div className="fl-add">
          {hasBroker && <button className="link-btn" onClick={() => { setForm('broker'); setLevel('warn') }}><Icon name="flag" size={13} />{t('Note on {who}', { who })}</button>}
          <button className="link-btn" onClick={() => { setForm('lane'); setLevel('warn'); setLaneFrom(stateOf(load.origin)); setLaneTo(stateOf(load.destination)) }}><Icon name="route" size={13} />{t('Note on this lane')}</button>
        </div>
      )}
    </section>
  )
}

/** How the broker pays this load, and what the driver collects COD. */
export function PaymentBox({ load, carrier, set }: { load: Load; carrier?: CrmCarrier; set: (p: Partial<LoadInput>) => void }) {
  const pay = payOf(load, carrier)
  const cod = codPart(load)
  return (
    <div className="lx-block">
      <div className="lx-block-head"><b>{t('Payment')}</b><HelpLink topic="cod-and-accessorials" /></div>
      <div className="ld-grid">
        <label className="ld-field">
          <span>{t('Paid by')}</span>
          <div className="ld-input">
            <select value={load.payMethod ?? ''} onChange={(e) => set({ payMethod: e.target.value as PayMethod })}>
              {PAY_METHODS.map(([v, label]) => <option key={v} value={v}>{v === '' ? `${t(label)} (${carrier?.factoring || t('direct')})` : t(label)}</option>)}
            </select>
          </div>
        </label>
        {pay !== 'cod' ? (
          <label className="ld-field">
            <span>{t('COD the driver collects')}</span>
            <div className="ld-input"><i>$</i><Cell label={t('COD amount')} value={load.cod ? String(load.cod) : ''} placeholder="0" inputMode="decimal" onSave={(v) => set({ cod: money(v) })} /></div>
          </label>
        ) : <div />}
      </div>
      <dl className="ld-math lx-pay-sum">
        {cod > 0 && <div><dt>{t('Driver collects at delivery (COD)')}</dt><dd>{usd(cod)}</dd></div>}
        <div><dt>{pay === 'cod' ? t('Billed to the broker') : pay === 'factoring' && carrier?.factoring ? t('Billed through {name}', { name: carrier.factoring }) : `${t('Billed')} · ${t(PAY_LABEL[pay])}`}</dt><dd>{pay === 'cod' ? '—' : usd(billed(load))}</dd></div>
      </dl>
    </div>
  )
}

/** Accessorials with their own names (winch, storage, dry run…), each its own invoice line. */
export function ChargesBox({ load, set }: { load: Load; set: (p: Partial<LoadInput>) => void }) {
  const list = load.charges ?? []
  const put = (next: Charge[]) => set({ charges: next.filter((c) => c.label.trim() || c.amount) })
  const unused = CHARGE_NAMES.filter((n) => !list.some((c) => c.label.toLowerCase() === n.toLowerCase()))
  return (
    <div className="lx-charges">
      {list.map((c, i) => (
        <div key={i} className="lx-charge">
          <div className="ld-input"><Cell label={t('Charge name')} value={c.label} onSave={(v) => put(list.map((x, j) => (j === i ? { ...x, label: v } : x)))} /></div>
          <div className="ld-input"><i>$</i><Cell label={t('{name} amount', { name: c.label })} value={c.amount ? String(c.amount) : ''} placeholder="0" inputMode="decimal"
            onSave={(v) => put(list.map((x, j) => (j === i ? { ...x, amount: money(v) } : x)))} /></div>
          <button className="x-btn" aria-label={t('Remove {name}', { name: c.label })} onClick={() => put(list.filter((_, j) => j !== i))}><Icon name="x" size={14} /></button>
        </div>
      ))}
      <label className="add-select">
        <Icon name="plus" size={14} />{t('Add a charge')}
        <select aria-label={t('Add a charge')} value="" onChange={(e) => { if (e.target.value) set({ charges: [...list, { label: e.target.value, amount: 0 }] }) }}>
          <option value="">{t('Add a charge')}</option>
          {unused.map((n) => <option key={n} value={n}>{t(n)}</option>)}
          <option value="Other">{t('Other…')}</option>
        </select>
      </label>
    </div>
  )
}

const blankCar = (): Vehicle => ({ year: '', make: '', model: '', vin: '', color: '', inop: false })
/** A VIN is 17 letters and digits without I, O or Q. */
const vinOk = (v: string) => !v || /^[A-HJ-NPR-Z0-9]{17}$/.test(v)

/** The cars on the load and the auction pickup (Copart / IAAI lot, gate pass, last free storage day). */
export function VehiclesBox({ load, set }: { load: Load; set: (p: Partial<LoadInput>) => void }) {
  const cars = load.vehicles ?? []
  const a: Auction = load.auction ?? { name: '', lot: '', gatePass: '', freeUntil: null }
  const [showAuction, setShowAuction] = useState(!!load.auction)
  useEffect(() => setShowAuction(!!load.auction), [load.id, load.auction])
  const put = (next: Vehicle[]) => set({ vehicles: next })
  const edit = (i: number, p: Partial<Vehicle>) => put(cars.map((c, j) => (j === i ? { ...c, ...p } : c)))
  const putA = (p: Partial<Auction>) => { const n = { ...a, ...p }; set({ auction: n.name || n.lot || n.gatePass || n.freeUntil ? n : null }) }
  const left = a.freeUntil ? daysBetween(today(), a.freeUntil) : null
  const inop = cars.filter((c) => c.inop).length
  return (
    <section>
      <h3 className="lx-h3">{t('Vehicles')}{cars.length ? <span className="count">{cars.length}</span> : null}{inop ? <span className="tag-pill block">{t('{n} inop', { n: inop })}</span> : null}<HelpLink topic="vehicles-and-auctions" /></h3>
      {cars.length > 0 && (
        <div className="lx-cars">
          <div className="lx-car lx-car-head" aria-hidden="true"><span>{t('Year')}</span><span>{t('Make')}</span><span>{t('Model')}</span><span>VIN</span><span>{t('Inop')}</span><span title={t('Oversized — takes 2 trailer slots')}>{t('Big')}</span><span /></div>
          {cars.map((c, i) => (
            <div key={i} className="lx-car">
              <Cell className="y" label={t('Year')} placeholder="2021" inputMode="numeric" value={c.year} onSave={(v) => edit(i, { year: v.replace(/\D/g, '').slice(0, 4) })} />
              <Cell label={t('Make')} placeholder="Toyota" value={c.make} onSave={(v) => edit(i, { make: v })} />
              <Cell label={t('Model')} placeholder="Camry" value={c.model} onSave={(v) => edit(i, { model: v })} />
              <Cell className={`vin ${vinOk(c.vin) ? '' : 'bad'}`} label="VIN" placeholder={t('17 characters')} value={c.vin} onSave={(v) => edit(i, { vin: v.toUpperCase().replace(/[^A-Z0-9]/g, '') })} />
              <input type="checkbox" className="lx-inop-box" aria-label={t('Inoperable')} title={t('Inoperable — needs a winch')} checked={c.inop} onChange={(e) => edit(i, { inop: e.target.checked })} />
              <input type="checkbox" className="lx-big-box" aria-label={t('Oversized')} title={t('Oversized (SUV / dually / 2-axle) — takes two car slots on the trailer')} checked={!!c.oversize} onChange={(e) => edit(i, { oversize: e.target.checked })} />
              <button className="x-btn" aria-label={t('Remove vehicle')} onClick={() => put(cars.filter((_, j) => j !== i))}><Icon name="x" size={14} /></button>
            </div>
          ))}
        </div>
      )}
      {cars.some((c) => !vinOk(c.vin)) && <p className="ld-hint warn">{t('A VIN has 17 letters and digits (no I, O or Q) — check the highlighted one.')}</p>}
      {!cars.length && <p className="ld-hint">{t('Auto transport: the cars on this load. Ask AI fills them from the dispatch sheet.')}</p>}
      <div className="lx-actions">
        <button className="link-btn" onClick={() => put([...cars, blankCar()])}><Icon name="plus" size={13} />{t('Add vehicle')}</button>
        {!showAuction && <button className="link-btn" onClick={() => setShowAuction(true)}><Icon name="plus" size={13} />{t('Auction pickup')}</button>}
      </div>
      {showAuction && (
        <div className="lx-block">
          <div className="lx-block-head"><b>{t('Auction pickup')}</b>{load.auction && <button className="link-btn" onClick={() => { set({ auction: null }); setShowAuction(false) }}>{t('Remove')}</button>}</div>
          <div className="ld-grid">
            <label className="ld-field"><span>{t('Auction / yard')}</span><div className="ld-input"><Cell label={t('Auction')} placeholder="Copart, IAAI, Manheim…" value={a.name} onSave={(v) => putA({ name: v })} /></div></label>
            <label className="ld-field"><span>{t('Lot / stock #')}</span><div className="ld-input"><Cell label={t('Lot')} value={a.lot} onSave={(v) => putA({ lot: v })} /></div></label>
            <label className="ld-field"><span>{t('Gate pass / PIN')}</span><div className="ld-input"><Cell label={t('Gate pass')} value={a.gatePass} onSave={(v) => putA({ gatePass: v })} /></div></label>
            <label className="ld-field">
              <span>{t('Free storage until')}</span>
              <div className="ld-input"><input type="date" value={a.freeUntil ?? ''} onChange={(e) => putA({ freeUntil: e.target.value || null })} /></div>
              {left != null && <small className={left <= 1 ? 'bad' : left <= 3 ? 'warn' : ''}>{left < 0 ? t('Storage fees since {date}', { date: shortDate(a.freeUntil!) }) : left === 0 ? t('Last free day is today') : tn(left, '{n} day of free storage left', '{n} days of free storage left')}</small>}
            </label>
          </div>
        </div>
      )}
    </section>
  )
}

/**
 * The truck run this load is part of: loads with the same trip name are hauled together (e.g. 4 cars from 3 brokers).
 * The driver gets one trip sheet; each broker still gets its own invoice.
 */
export function TripBox({ load, state, set, toast }: { load: Load; state: CrmState; set: (p: Partial<LoadInput>) => void; toast: (m: string) => void }) {
  const trip = load.trip ?? ''
  const names = [...new Set(state.loads.filter((l) => l.trip && (load.truckId == null || l.truckId === load.truckId) && Math.abs(daysBetween(l.date, load.date)) <= 14).map((l) => l.trip!))]
  if (trip && !names.includes(trip)) names.unshift(trip)
  const inTrip = trip ? state.loads.filter((l) => l.trip === trip).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id) : []
  const nextName = () => `T-${Math.max(0, ...state.loads.map((l) => Number(/^T-(\d+)$/.exec(l.trip ?? '')?.[1] ?? 0))) + 1}`
  const tk = state.trucks.find((x) => x.id === (inTrip.find((l) => l.truckId != null)?.truckId ?? -1))
  const pay = tripDriverPay(inTrip, tk)
  const slots = inTrip.reduce((s, l) => s + vehicleSlots(l.vehicles), 0)
  const cap = tk?.trailerSlots ?? 0
  const truckName = tk?.unit ? t('truck #{unit}', { unit: tk.unit }) : t('this truck')
  return (
    <div className="lx-trip">
      <label className="ld-field">
        <span>{t('Trip')} <HelpLink topic="driver-pay-and-trips" label="" /></span>
        <div className="ld-input">
          <select aria-label={t('Trip')} value={trip} onChange={(e) => set({ trip: e.target.value === '+' ? nextName() : e.target.value })}>
            <option value="">{t('Not part of a trip')}</option>
            {names.map((n) => <option key={n} value={n}>{n}</option>)}
            <option value="+">{t('New trip ({name})', { name: nextName() })}</option>
          </select>
        </div>
        {!trip && <small>{t('Several cars from different brokers on one run: one trip sheet for the driver, separate invoices.')}</small>}
      </label>
      {inTrip.length > 0 && (
        <div className="lx-trip-card">
          <div className="lx-trip-head"><b>{t('Trip {name}', { name: trip })}</b><span>{tn(inTrip.length, '{n} load', '{n} loads')} · {cap ? tn(slots, '{n} slot of {cap}', '{n} slots of {cap}', { cap }) : tn(slots, '{n} slot', '{n} slots')}</span></div>
          {cap > 0 && slots > cap && <p className="ld-hint bad">⚠ {tn(slots, 'This trip needs {n} car slot but {truck} holds {cap}. Move a car to another truck or trip, or raise the trailer size in Trucks.', 'This trip needs {n} car slots but {truck} holds {cap}. Move a car to another truck or trip, or raise the trailer size in Trucks.', { truck: truckName, cap })}</p>}
          {cap > 0 && slots <= cap && slots > 0 && <p className="ld-hint">{inTrip.some((l) => (l.vehicles ?? []).some((v) => v.oversize))
            ? t('{free} of {cap} slots free on {truck} (an oversized car counts as 2).', { free: cap - slots, cap, truck: truckName })
            : t('{free} of {cap} slots free on {truck}.', { free: cap - slots, cap, truck: truckName })}</p>}
          {cap === 0 && tk && <p className="ld-hint">{t('Set the trailer size of {truck} in Trucks to warn when a trip overbooks it.', { truck: truckName })}</p>}
          {inTrip.map((l) => (
            <div key={l.id} className={`lx-trip-row ${l.id === load.id ? 'me' : ''}`}>
              <span><small>{shortDate(l.date)}</small> {l.broker || '—'} <em>{place(l.origin)} → {place(l.destination)}</em></span>
              <b>{usd(gross(l))}</b>
            </div>
          ))}
          <dl className="ld-math lx-trip-sum">
            <div><dt>{t('Gross')}</dt><dd>{usd(inTrip.reduce((s, l) => s + gross(l), 0))}</dd></div>
            <div><dt>{t('Driver collects COD')}</dt><dd>{usd(inTrip.reduce((s, l) => s + codPart(l), 0))}</dd></div>
            <div><dt>{t('Driver pay')}{tk?.driver ? ` · ${tk.driver}` : ''}{tk && driverPayLabel(tk) ? ` · ${driverPayLabel(tk)}` : ''}</dt><dd>{pay != null ? usd(pay) : <span className="muted">{t('set in Trucks')}</span>}</dd></div>
          </dl>
          <button className="btn-sm" onClick={() => printTripSheet(state, trip, toast)}><Icon name="file" size={13} />{t('Trip sheet for the driver')}</button>
        </div>
      )}
    </div>
  )
}

/** One printable page for the driver: every stop of the trip, the cars with VINs, gate passes and what to collect COD. */
export function printTripSheet(state: CrmState, trip: string, toast: (m: string) => void) {
  const loads = state.loads.filter((l) => l.trip === trip).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
  const w = window.open('', '_blank')
  if (!w) return toast(t('Allow pop-ups for this site to print the trip sheet'))
  const truck = state.trucks.find((t) => t.id === loads.find((l) => l.truckId != null)?.truckId)
  const carrier = state.carriers.find((c) => c.id === loads.find((l) => l.carrierId != null)?.carrierId)
  const cod = loads.reduce((s, l) => s + codPart(l), 0)
  const pay = tripDriverPay(loads, truck)
  const perMile = truck?.payType === 'mile' || truck?.payType === 'allmile'
  const rows = loads.map((l, i) => {
    const cars = (l.vehicles ?? []).map((v) => `<div class="car">${esc([v.year, v.make, v.model].filter(Boolean).join(' ') || t('Vehicle'))}${v.color ? ` · ${esc(v.color)}` : ''}${v.vin ? ` · VIN <b>${esc(v.vin)}</b>` : ''}${v.inop ? ` · <b class="inop">${esc(t('INOP — winch'))}</b>` : ''}</div>`).join('')
    const a = l.auction
    const auction = a ? `<div class="auc">${esc(a.name || t('Auction'))}${a.lot ? ` · ${esc(t('lot {n}', { n: a.lot }))}` : ''}${a.gatePass ? ` · ${esc(t('gate pass'))} <b>${esc(a.gatePass)}</b>` : ''}${a.freeUntil ? ` · ${esc(t('free storage until'))} <b>${esc(shortDate(a.freeUntil))}</b>` : ''}</div>` : ''
    const c = codPart(l)
    return `<tr><td>${i + 1}</td><td>${esc(shortDate(l.date))}</td><td><b>${esc(place(l.origin))}</b> → <b>${esc(place(l.destination))}</b>${cars}${auction}${l.notes ? `<div class="muted">${esc(l.notes)}</div>` : ''}</td>
      <td>${esc(l.broker)}${l.pro ? `<div class="muted">#${esc(l.pro)}</div>` : ''}</td><td class="n">${c ? `<b>${esc(usd(c))}</b>` : '—'}</td>
      <td class="n">${perMile && !(l.driverPay && l.driverPay > 0) ? '' : (() => { const d = driverPayOf(l, truck); return d != null ? esc(usd(d)) : '—' })()}</td></tr>`
  }).join('')
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(t('Trip {name}', { name: trip }))}</title><style>
    body{font:12.5px/1.45 -apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;margin:28px}
    h1{font-size:20px;margin:0 0 4px} .muted{color:#64748b;font-size:11.5px} table{width:100%;border-collapse:collapse;margin-top:14px}
    th,td{text-align:left;padding:7px 8px;border-bottom:1px solid #e2e8f0;vertical-align:top} th{font-size:10.5px;text-transform:uppercase;color:#64748b;border-bottom:2px solid #0f172a}
    td.n,th.n{text-align:right} .car{margin-top:3px} .auc{margin-top:3px;color:#1d4ed8} .inop{color:#b91c1c} tr{break-inside:avoid}
    .sum{margin-top:16px;font-size:14px} .sum b{font-size:16px}
  </style></head><body>
    <h1>${esc(t('Trip sheet · {name}', { name: trip }))}</h1>
    <div class="muted">${[carrier?.name, truck && [truck.unit && t('Truck #{unit}', { unit: truck.unit }), truck.driver].filter(Boolean).join(' · '), tn(loads.length, '{n} load', '{n} loads'), tn(loads.reduce((s, l) => s + (l.vehicles?.length ?? 0), 0), '{n} vehicle', '{n} vehicles')].filter(Boolean).map(esc).join(' · ')}</div>
    <table><thead><tr><th>#</th><th>${esc(t('Pickup'))}</th><th>${esc(t('Lane, vehicles, notes'))}</th><th>${esc(t('Broker'))}</th><th class="n">${esc(t('Collect COD'))}</th><th class="n">${esc(t('Driver pay'))}</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="sum">${cod ? esc(t('Collect at delivery: {sum} in total.')).replace('{sum}', `<b>${esc(usd(cod))}</b>`) : esc(t('Nothing to collect COD on this trip.'))}</p>
    <p class="sum">${pay != null ? `${esc(t('Driver pay for this trip: {sum}')).replace('{sum}', `<b>${esc(usd(pay))}</b>`)}${truck && driverPayLabel(truck) ? ` <span class="muted">(${esc(driverPayLabel(truck))}${perMile ? esc(t(', the road counted once for all loads')) : ''})</span>` : ''}` : `<span class="muted">${esc(t('Driver pay: not set (Trucks → Driver pay).'))}</span>`}</p>
    <script>onload=()=>setTimeout(()=>print(),300)</script></body></html>`)
  w.document.close()
}

import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import {
  addDays, carrierFee, daysBetween, driverPayLabel, driverPayOf, extras, feeLabel, fmtRpm, gross, isBroker, LOAD_EXTRAS, looksLikePlace, margin, overdueDays, PAY_TERMS_DAYS, payBase, rpm, shortDate, STATUSES, today, usd, words,
  withStatusDates, type CrmCarrier, type CrmState, type LaneResult, type Load, type LoadInput, type LoadStatus, type MilesResult,
} from '../../lib/crm'
import { RouteMap } from './MapView'
import { Icon } from '../Icon'
import { LoadDocs, prepare, type DocsApi } from './LoadDocs'
import type { RateConFields } from '../../lib/crm'
import { CheckBadge, companyName, savedCheck, useCheck } from './CheckBadge'
import type { CheckRole, CompanyCheck } from '../../lib/crm'
import { place } from './LoadsTable'
import { PlaceInput } from './PlaceInput'
import { ChargesBox, FlagsBox, PaymentBox, TripBox, VehiclesBox, type FlagsApi } from './LoadExtras'
import { flagsFor } from '../../lib/flags'
import type { Auction, PayMethod, Vehicle } from '../../lib/crm'

const money = (s: string) => Math.max(0, Number(s.replace(/[$,\s]/g, '')) || 0)
const whole = (s: string) => Math.max(0, Math.round(Number(s.replace(/[,\s]/g, '')) || 0))

/** An input that keeps what you type and saves when you leave it (or press Enter). */
function Field({ label, value, onSave, type = 'text', prefix, suffix, hint, placeholder, wide, action }: {
  label: string; value: string; onSave: (v: string) => void; type?: 'text' | 'date' | 'number'
  prefix?: string; suffix?: string; hint?: ReactNode; placeholder?: string; wide?: boolean; action?: ReactNode
}) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  const commit = () => { if (v.trim() !== value) onSave(v.trim()) }
  return (
    <label className={`ld-field ${wide ? 'wide' : ''}`}>
      <span>{label}</span>
      <div className="ld-input">
        {prefix && <i>{prefix}</i>}
        <input type={type === 'number' ? 'text' : type} inputMode={type === 'number' ? 'decimal' : undefined} value={v} placeholder={placeholder}
          onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
        {suffix && <i>{suffix}</i>}
        {action}
      </div>
      {hint && <small>{hint}</small>}
    </label>
  )
}

/** Origin / destination on an existing load: suggestions while typing; a picked city saves at once. */
function PlaceField({ label, value, onSave, recent, hint }: { label: string; value: string; onSave: (v: string) => void; recent: string[]; hint?: ReactNode }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  const commit = (x = v) => { if (x.trim() !== value) onSave(x.trim()) }
  return (
    <div className="ld-field">
      <span>{label}</span>
      <PlaceInput value={v} onChange={setV} onPick={commit} onBlur={() => commit()} recent={recent} />
      {hint && <small>{hint}</small>}
    </div>
  )
}

function Pick({ label, value, options, onSave }: { label: string; value: string; options: [string, string][]; onSave: (v: string) => void }) {
  return (
    <label className="ld-field">
      <span>{label}</span>
      <div className="ld-input"><select value={value} onChange={(e) => onSave(e.target.value)}>{options.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select></div>
    </label>
  )
}

/**
 * Everything about one load in a side panel: the trip (truck, lane, loaded and empty miles), the pay
 * (rate, accessorials, gross, RPM, dispatch fee) and billing (invoice and payment dates against 30-day terms).
 */
export function LoadDrawer({ load, state, save, remove, close, miles, lane, check, theme, saveCarrier, docs, toast, changed, demo, tracking, onAskAi, flags }: {
  load: Load
  state: CrmState
  save: (l: LoadInput) => void
  /** Sets a carrier's dispatch fee right from the load, when it isn't set yet. */
  saveCarrier: (c: CrmCarrier) => void
  remove: () => void
  close: () => void
  miles: (from: string, to: string) => Promise<MilesResult>
  lane: (from: string, to: string) => Promise<LaneResult>
  check: (mc: string, role: CheckRole) => Promise<CompanyCheck>
  theme: 'light' | 'dark'
  docs: DocsApi
  toast: (m: string) => void
  /** Reload the board after documents or invoices change. */
  changed: () => void
  demo: boolean
  /** Makes (or gives back) the broker's tracking link of a load; not in the demo. */
  tracking?: (loadId: number) => Promise<{ url: string }>
  /** Opens the AI Assistant about this load (when AI is on). */
  onAskAi?: () => void
  /** Broker / lane notes for the team (not in the demo). */
  flags?: FlagsApi
}) {
  const [busy, setBusy] = useState<'' | 'loaded' | 'empty'>('')
  const broker = isBroker(state)
  const w = words(broker)
  const brokerCheck = useCheck(load.brokerMc ?? '', 'broker', check, savedCheck(state, load.brokerMc ?? '', 'broker'))
  const [note, setNote] = useState('')
  const set = (patch: Partial<LoadInput>) => save({ ...load, ...patch })
  const carrier = state.carriers.find((c) => c.id === load.carrierId)
  const places = useMemo(() => recent(state.loads, (l) => [l.origin, l.destination]), [state.loads])
  const truck = state.trucks.find((t) => t.id === load.truckId)
  const dispatcher = state.dispatchers.find((d) => d.id === load.dispatcherId)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [close])
  useEffect(() => setNote(''), [load.id])

  // Deadhead: from where this truck delivered its previous load to this pickup.
  const previous = load.truckId == null ? null : state.loads
    .filter((l) => l.truckId === load.truckId && l.id !== load.id && l.destination && (l.date < load.date || (l.date === load.date && l.id < load.id)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)[0] ?? null

  const calc = async (kind: 'loaded' | 'empty') => {
    const [from, to] = kind === 'loaded' ? [load.origin, load.destination] : [previous?.destination ?? '', load.origin]
    if (!from || !to) return setNote(kind === 'loaded' ? 'Enter origin and destination first' : 'Assign a truck with an earlier load first')
    if (!looksLikePlace(from) || !looksLikePlace(to)) return setNote('Type the city and state for both ends, e.g. Santa Monica, CA — then calculate.')
    setBusy(kind)
    setNote('')
    try {
      const r = await miles(from, to)
      set(kind === 'loaded' ? { loadedMiles: r.miles } : { emptyMiles: r.miles })
      if (r.estimate) setNote('Estimated from a straight line — the map router is busy; check the miles.')
    } catch (e) {
      setNote((e as Error).message)
    } finally {
      setBusy('')
    }
  }

  const g = gross(load)
  const fee = carrier?.feeType === 'percent' ? carrierFee(carrier, [load]) : null
  const pay = dispatcher ? (payBase(load, broker) * dispatcher.percent) / 100 : 0
  const m = margin(load)
  const late = overdueDays(load)
  const due = load.invoicedOn ? addDays(load.invoicedOn, PAY_TERMS_DAYS) : null
  const billing = load.paidOn && load.invoicedOn
    ? <span className="ok">Paid {daysBetween(load.invoicedOn, load.paidOn)} days after the invoice</span>
    : late > 0 ? <span className="bad">{late} days overdue — due {shortDate(due!)}</span>
      : due ? <span>Due {shortDate(due)} · net {PAY_TERMS_DAYS}</span>
        : <span>Mark it invoiced when you send the invoice — the 30-day clock starts then.</span>

  return (
    <div className="ld-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) close() }}>
      <aside className="ld" role="dialog" aria-label="Load details">
        <header className="ld-head">
          <div>
            <small>{shortDate(load.date)}{load.pro ? ` · PRO# ${load.pro}` : ''}</small>
            <h2>{load.broker || 'Load'}</h2>
            <p>{place(load.origin) || '—'} <span>→</span> {place(load.destination) || '—'}</p>
          </div>
          <span className="ld-head-r">
            {onAskAi && <button className="ld-ai" onClick={onAskAi} title="Ask the AI Assistant about this load">✦ Ask AI</button>}
            <button className="ld-x" aria-label="Close" onClick={close}>×</button>
          </span>
        </header>

        <div className="ld-body">
          {!broker && <FlagsBox load={load} state={state} carrier={carrier} api={flags} toast={toast} changed={changed} />}
          {broker ? (
            <section className="ld-sum">
              <div><span>Customer pays</span><b>{usd(g)}</b></div>
              <div><span>Carrier pay</span><b>{load.carrierPay ? usd(load.carrierPay) : '—'}</b></div>
              <div><span>Margin</span><b className={m != null && m < 0 ? 'bad' : ''}>{m != null ? usd(Math.round(m * 100) / 100) : '—'}</b></div>
              <div><span>Margin %</span><b>{m != null && g > 0 ? `${Math.round((m / g) * 100)}%` : '—'}</b></div>
            </section>
          ) : (
            <section className="ld-sum">
              <div><span>Gross</span><b>{usd(g)}</b></div>
              <div><span>RPM</span><b>{fmtRpm(rpm(g, load.loadedMiles))}</b></div>
              <div><span>All-in RPM</span><b>{fmtRpm(rpm(g, load.loadedMiles + load.emptyMiles))}</b></div>
              <div><span>Dispatch fee</span><b>{fee != null ? usd(Math.round(fee * 100) / 100) : carrier?.feeType === 'flat' ? 'Weekly' : '—'}</b></div>
            </section>
          )}

          <section>
            <h3>Trip</h3>
            <div className="ld-grid">
              <Field label="Date" type="date" value={load.date} onSave={(v) => v && set({ date: v })} />
              <Pick label="Status" value={load.status} onSave={(v) => set(withStatusDates(load, v as LoadStatus))}
                options={STATUSES.map((s): [string, string] => [s.id, s.label])} />
              <Pick label="Carrier" value={String(load.carrierId ?? '')}
                onSave={(v) => set({ carrierId: v ? Number(v) : null, truckId: truck && String(truck.carrierId) !== v ? null : load.truckId })}
                options={[['', '—'], ...state.carriers.map((c): [string, string] => [String(c.id), c.name])]} />
              <Pick label="Truck / driver" value={String(load.truckId ?? '')}
                onSave={(v) => { const t = state.trucks.find((x) => String(x.id) === v); set({ truckId: t?.id ?? null, carrierId: t?.carrierId ?? load.carrierId }) }}
                options={[['', '—'], ...state.trucks.filter((t) => load.carrierId == null || t.carrierId === load.carrierId || t.id === load.truckId)
                  .map((t): [string, string] => [String(t.id), [t.unit && `#${t.unit}`, t.driver].filter(Boolean).join(' · ')])]} />
              <Pick label={w.dispatcher} value={String(load.dispatcherId ?? '')} onSave={(v) => set({ dispatcherId: v ? Number(v) : null })}
                options={[['', '—'], ...state.dispatchers.map((d): [string, string] => [String(d.id), `${d.name} · ${d.percent}%`])]} />
              <Field label={w.customer} value={load.broker} onSave={(v) => set({ broker: v })} />
              {!broker && <Field label="Broker MC" value={load.brokerMc ?? ''} placeholder="To check the broker" onSave={(v) => set({ brokerMc: v.replace(/\D/g, '') })} />}
              {!broker && (load.brokerMc ?? '').length >= 3 && <div className="ld-field ld-check"><CheckBadge {...brokerCheck} details /></div>}
              <Field label="PRO# / load #" value={load.pro} onSave={(v) => set({ pro: v })} />
              <PlaceField label="Origin" value={load.origin} recent={places} onSave={(v) => set({ origin: v, loadedMiles: 0 })}
                hint={load.origin && !looksLikePlace(load.origin) ? <span className="warn">Pick the city from the list or type City, ST</span> : undefined} />
              <PlaceField label="Destination" value={load.destination} recent={places} onSave={(v) => set({ destination: v, loadedMiles: 0 })}
                hint={load.destination && !looksLikePlace(load.destination) ? <span className="warn">Pick the city from the list or type City, ST</span> : undefined} />
              <Field label="Loaded miles" type="number" value={load.loadedMiles ? String(load.loadedMiles) : ''} suffix="mi" placeholder="0"
                onSave={(v) => set({ loadedMiles: whole(v) })}
                action={<button type="button" className="ld-calc" disabled={busy !== ''} onClick={() => void calc('loaded')}>{busy === 'loaded' ? '…' : 'Calculate'}</button>} />
              <Field label="Empty miles (deadhead)" type="number" value={load.emptyMiles ? String(load.emptyMiles) : ''} suffix="mi" placeholder="0"
                onSave={(v) => set({ emptyMiles: whole(v) })}
                hint={previous ? `From ${place(previous.destination)} — where this truck delivered on ${shortDate(previous.date)}` : undefined}
                action={previous ? <button type="button" className="ld-calc" disabled={busy !== ''} onClick={() => void calc('empty')}>{busy === 'empty' ? '…' : 'Calculate'}</button> : undefined} />
            </div>
            {note && <p className="ld-note">{note}</p>}
            {!broker && <TripBox load={load} state={state} set={set} toast={toast} />}
            <RouteMap from={load.origin} to={load.destination} theme={theme} lane={lane} />
            {tracking && <TrackingLink loadId={load.id} make={tracking} toast={toast} hasDriver={load.truckId != null && !!(state.drivers?.some((d) => d.truckId === load.truckId) || state.eld?.some((u) => u.truckId === load.truckId) || state.positions?.some((p) => p.truckId === load.truckId))} who={w.customerLower} />}
          </section>

          <section>
            <h3>Pay</h3>
            <div className="ld-grid three">
              <Field label={broker ? 'Customer rate' : 'Linehaul rate'} type="number" prefix="$" value={String(load.rate || '')} placeholder="0" onSave={(v) => set({ rate: money(v) })} />
              <Field label="Detention" type="number" prefix="$" value={load.detention ? String(load.detention) : ''} placeholder="0" onSave={(v) => set({ detention: money(v) })} />
              <Field label="Layover" type="number" prefix="$" value={load.layover ? String(load.layover) : ''} placeholder="0" onSave={(v) => set({ layover: money(v) })} />
              <Field label="TONU" type="number" prefix="$" value={load.tonu ? String(load.tonu) : ''} placeholder="0" onSave={(v) => set({ tonu: money(v) })} />
              <Field label="Other" type="number" prefix="$" value={load.other ? String(load.other) : ''} placeholder="0" onSave={(v) => set({ other: money(v) })} />
              <Field label="Lumper (reimbursed)" type="number" prefix="$" value={load.lumper ? String(load.lumper) : ''} placeholder="0" onSave={(v) => set({ lumper: money(v) })} />
            </div>
            {!broker && <ChargesBox load={load} set={set} />}
            {!broker && <PaymentBox load={load} carrier={carrier} set={set} />}
            {broker && (
              <div className="ld-grid">
                <Field label="Carrier pay" type="number" prefix="$" value={load.carrierPay ? String(load.carrierPay) : ''} placeholder="What the carrier gets"
                  onSave={(v) => set({ carrierPay: money(v) })} hint={!load.carrierPay ? 'Needed for the margin and the carrier’s rate con' : undefined} />
                <Field label="Carrier paid on" type="date" value={load.carrierPaidOn ?? ''} onSave={(v) => set({ carrierPaidOn: v || null })}
                  action={!load.carrierPaidOn && load.carrierPay ? <button type="button" className="ld-calc" onClick={() => set({ carrierPaidOn: today() })}>Today</button> : undefined} />
              </div>
            )}
            <dl className="ld-math">
              <div><dt>Rate {extras(load) ? `+ accessorials ${usd(extras(load))}` : ''}</dt><dd>{usd(g)} gross</dd></div>
              {load.lumper > 0 && <div><dt>Lumper — paid back to the carrier, not in gross</dt><dd>{usd(load.lumper)}</dd></div>}
              {broker ? <>
                <div><dt>Carrier pay{carrier ? ` · ${carrier.name}` : ''}</dt><dd>{load.carrierPay ? `− ${usd(load.carrierPay)}` : '—'}</dd></div>
                <div><dt>Margin</dt><dd>{m != null ? usd(Math.round(m * 100) / 100) : '—'}</dd></div>
              </> : <>
              <div>
                <dt>Dispatch fee · {carrier ? feeLabel(carrier) : 'no carrier'}</dt>
                <dd>{fee != null && carrier?.fee ? usd(Math.round(fee * 100) / 100) : carrier?.feeType === 'flat' && carrier.fee ? 'on the weekly statement' : '—'}</dd>
              </div>
              {carrier && !carrier.fee && <FeeSetter carrier={carrier} save={saveCarrier} />}
              {!carrier && <p className="ld-hint">Pick the carrier above — its dispatch fee is counted here.</p>}
              </>}
              {!broker && (
                <div className="ld-driver">
                  <dt>Driver pay{truck?.driver ? ` · ${truck.driver}` : ''}{truck && driverPayLabel(truck) && !(load.driverPay && load.driverPay > 0) ? ` · ${driverPayLabel(truck)}` : ''}</dt>
                  <dd>
                    <span className="ld-input ld-driver-in"><i>$</i>
                      <input inputMode="decimal" aria-label="Driver pay" key={`${load.id}-${load.driverPay}`}
                        placeholder={driverPayOf({ ...load, driverPay: 0 }, truck) != null ? String(driverPayOf({ ...load, driverPay: 0 }, truck)) : '—'}
                        defaultValue={load.driverPay ? String(load.driverPay) : ''}
                        onBlur={(e) => { const v = money(e.target.value); if (v !== (load.driverPay ?? 0)) set({ driverPay: v }) }}
                        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
                    </span>
                  </dd>
                </div>
              )}
              {!broker && truck && !driverPayLabel(truck) && !load.driverPay && <p className="ld-hint">Set how {truck.driver || 'the driver'} is paid in Trucks (25%, $0.65/mi or $300/load) — or type the amount here.</p>}
              <div><dt>{dispatcher ? `${dispatcher.name}’s pay · ${dispatcher.percent}%${broker ? ' of margin' : ''}` : `${w.dispatcher} pay`}</dt><dd>{dispatcher ? usd(Math.round(pay * 100) / 100) : '—'}</dd></div>
              {!dispatcher && <p className="ld-hint">{state.dispatchers.length ? `Pick the ${w.dispatcher.toLowerCase()} above to count their pay.` : `Add your ${w.dispatchers.toLowerCase()} and their percent in the ${w.dispatchers} tab.`}</p>}
            </dl>
          </section>

          {!broker && <VehiclesBox load={load} set={set} />}

          <section>
            <h3>Billing</h3>
            <div className="ld-grid">
              <Field label="Invoiced on" type="date" value={load.invoicedOn ?? ''}
                onSave={(v) => set(v ? { invoicedOn: v, status: load.status === 'paid' ? 'paid' : 'invoiced' } : { invoicedOn: null })} />
              <Field label="Paid on" type="date" value={load.paidOn ?? ''}
                onSave={(v) => set(v ? { paidOn: v, invoicedOn: load.invoicedOn ?? v, status: 'paid' } : { paidOn: null })} />
            </div>
            <p className="ld-billing">{billing}</p>
            {carrier?.factoring && <p className="ld-billing">{broker ? 'Carrier factors with' : 'Factoring'}: <b>{carrier.factoring}</b>{broker ? ' — pay the carrier through them' : ''}</p>}
            {!load.paidOn && (
              <div className="ld-quick">
                {!load.invoicedOn && <button onClick={() => set(withStatusDates(load, 'invoiced'))}>Invoiced today</button>}
                <button onClick={() => set(withStatusDates(load, 'paid', today()))}>Paid today</button>
              </div>
            )}
          </section>

          <LoadDocs load={load} state={state} api={docs} toast={toast} changed={changed} demo={demo}
            onPod={load.status === 'booked' || load.status === 'in_transit' ? () => { set({ status: 'delivered' }); toast('POD added — the load is marked delivered') } : undefined} />

          <section>
            <h3>Notes</h3>
            <NotesBox value={load.notes} onSave={(v) => set({ notes: v })} />
          </section>
        </div>

        <footer className="ld-foot">
          <button className="ld-del" onClick={() => { if (confirm('Delete this load?')) remove() }}>Delete load</button>
          <button className="primary" onClick={close}>Done</button>
        </footer>
      </aside>
    </div>
  )
}

/** The broker's tracking link: copied in one click; it shows the truck on the lane (from the ELD or the driver's Telegram). */
function TrackingLink({ loadId, make, toast, hasDriver, who }: { loadId: number; make: (id: number) => Promise<{ url: string }>; toast: (m: string) => void; hasDriver: boolean; who: string }) {
  const [url, setUrl] = useState('')
  const get = async () => {
    try {
      const r = await make(loadId)
      setUrl(r.url)
      await navigator.clipboard.writeText(r.url).then(() => toast(`Tracking link copied — send it to the ${who}`), () => undefined)
    } catch (e) {
      toast((e as Error).message)
    }
  }
  return (
    <div className="ld-track">
      <button type="button" onClick={() => void get()}>🔗 Tracking link for the {who}</button>
      {url ? <a href={url} target="_blank" rel="noopener">{url.replace(/^https?:\/\//, '')}</a>
        : <small>{hasDriver ? 'Shows the truck on this lane, no rates.' : 'Pick the truck, and link it to Samsara (Integrations) or the driver’s Telegram (Trucks) to show where it is.'}</small>}
    </div>
  )
}

/** Where a truck finished its last load on or before a date: the start of the deadhead to the next pickup. */
function lastDrop(state: CrmState, truckId: number | null, date: string, exceptId?: number): Load | null {
  if (truckId == null) return null
  return state.loads
    .filter((l) => l.truckId === truckId && l.id !== exceptId && l.destination && l.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)[0] ?? null
}

/** Distinct values, most recently used first: brokers and places for the form's suggestions. */
function recent(loads: Load[], pick: (l: Load) => string[]): string[] {
  const out = new Map<string, string>()
  for (const l of [...loads].sort((a, b) => b.date.localeCompare(a.date))) {
    for (const s of pick(l)) { const t = place(s.trim()); if (t && !out.has(t.toLowerCase())) out.set(t.toLowerCase(), t) }
  }
  return [...out.values()].slice(0, 300)
}

/** Looks up the miles between two places a moment after both are typed; `off` when the miles were typed by hand. */
function useAutoMiles(from: string, to: string, off: boolean, miles: (a: string, b: string) => Promise<MilesResult>, got: (n: number) => void) {
  const [busy, setBusy] = useState(false)
  const ok = looksLikePlace(from) && looksLikePlace(to)
  const latest = useRef(got)
  latest.current = got
  useEffect(() => {
    if (!ok || off) return
    let stale = false
    const t = setTimeout(() => {
      setBusy(true)
      miles(from, to).then((r) => { if (!stale && r.miles) latest.current(r.miles) }, () => undefined)
        .finally(() => { if (!stale) setBusy(false) })
    }, 700)
    return () => { stale = true; clearTimeout(t); setBusy(false) }
  }, [from, to, ok, off, miles])
  return busy
}

type Draft = {
  date: string; broker: string; brokerMc: string; pro: string; origin: string; destination: string; loadedMiles: string; emptyMiles: string
  rate: string; carrierId: string; truckId: string; dispatcherId: string; notes: string; carrierPay: string
}

/**
 * New load as a form in the side panel, the way TMSs take a rate confirmation: broker and load #, lane and pickup date,
 * who hauls it, the rate. Brokers and cities are suggested from earlier loads, loaded miles and the deadhead from the
 * truck's last drop are calculated while you type, and RPM shows before you save.
 */
export function NewLoadDrawer({ state, defaults, add, close, miles, check, ai }: {
  state: CrmState
  defaults: { carrierId: string; dispatcherId: string }
  add: (l: LoadInput) => Promise<unknown>
  close: () => void
  miles: (from: string, to: string) => Promise<MilesResult>
  check: (mc: string, role: CheckRole) => Promise<CompanyCheck>
  /** AI reads a rate con into the form (when switched on); the file is then kept with the new load. */
  ai?: { read: (f: Blob) => Promise<RateConFields>; attach: (loadId: number, f: Blob, name: string) => Promise<unknown> }
}) {
  const [rc, setRc] = useState<{ blob: Blob; name: string; note: string; busy: boolean } | null>(null)
  const rcPicker = useRef<HTMLInputElement>(null)
  const broker = isBroker(state)
  const w = words(broker)
  const only = (xs: { id: number }[]) => (xs.length === 1 ? String(xs[0].id) : '')
  const blank = (keep?: Partial<Draft>): Draft => ({
    date: today(), broker: '', brokerMc: '', pro: '', origin: '', destination: '', loadedMiles: '', emptyMiles: '', rate: '', notes: '', carrierPay: '',
    carrierId: defaults.carrierId || only(state.carriers), truckId: '', dispatcherId: defaults.dispatcherId || only(state.dispatchers), ...keep,
  })
  const [v, setV] = useState<Draft>(() => blank())
  /** Read from the rate con by AI and saved with the load: cars, auction, COD, how it's paid. */
  const [auto, setAuto] = useState<{ vehicles: Vehicle[]; auction: Auction | null; cod: number; payMethod: PayMethod }>({ vehicles: [], auction: null, cod: 0, payMethod: '' })
  const [touched, setTouched] = useState({ loaded: false, empty: false })
  const [added, setAdded] = useState('')
  const [err, setErr] = useState('')
  const first = useRef<HTMLInputElement>(null)
  const set = (patch: Partial<Draft>) => { setV((x) => ({ ...x, ...patch })); setErr('') }

  useEffect(() => { first.current?.focus() }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [close])

  const brokers = useMemo(() => recent(state.loads, (l) => [l.broker]), [state.loads])
  const places = useMemo(() => recent(state.loads, (l) => [l.origin, l.destination]), [state.loads])
  const trucks = state.trucks.filter((t) => !v.carrierId || String(t.carrierId) === v.carrierId)
  const truckId = v.truckId ? Number(v.truckId) : null
  const drop = lastDrop(state, truckId, v.date)

  // Miles fill themselves in a moment after both ends of the lane are typed (unless you typed the miles yourself).
  const busy = {
    loaded: useAutoMiles(v.origin, v.destination, touched.loaded, miles, (n) => setV((x) => ({ ...x, loadedMiles: String(n) }))),
    empty: useAutoMiles(drop?.destination ?? '', v.origin, touched.empty, miles, (n) => setV((x) => ({ ...x, emptyMiles: String(n) }))),
  }

  // The broker's MC is checked with FMCSA as it is typed; its name fills the Broker field when that is still empty.
  const brokerCheck = useCheck(v.brokerMc, 'broker', check, savedCheck(state, v.brokerMc, 'broker'))
  useEffect(() => {
    const name = brokerCheck.check?.name
    if (name) setV((x) => (x.broker.trim() ? x : { ...x, broker: companyName(name) }))
  }, [brokerCheck.check])
  const carrier = state.carriers.find((c) => String(c.id) === v.carrierId)
  const dispatcher = state.dispatchers.find((d) => String(d.id) === v.dispatcherId)
  const rate = money(v.rate)
  const loaded = whole(v.loadedMiles)
  const emptyMi = whole(v.emptyMiles)
  const fee = carrier?.feeType === 'percent' ? (rate * carrier.fee) / 100 : null
  const cpay = money(v.carrierPay)
  const newMargin = cpay > 0 ? rate - cpay : null

  // The dispatcher who last worked this truck (or carrier) comes along, if none is chosen yet.
  const usualDispatcher = (match: (l: Load) => boolean) => {
    if (v.dispatcherId) return v.dispatcherId
    const last = state.loads.filter((l) => match(l) && l.dispatcherId != null).sort((a, b) => b.date.localeCompare(a.date))[0]
    return last ? String(last.dispatcherId) : ''
  }
  const pickCarrier = (id: string) => {
    const keepTruck = state.trucks.find((t) => String(t.id) === v.truckId && String(t.carrierId) === id)
    set({ carrierId: id, truckId: keepTruck ? v.truckId : '', dispatcherId: usualDispatcher((l) => String(l.carrierId) === id) })
  }
  const pickTruck = (id: string) => {
    const t = state.trucks.find((x) => String(x.id) === id)
    setTouched((x) => ({ ...x, empty: false }))
    set({
      truckId: id, emptyMiles: '', carrierId: t?.carrierId != null ? String(t.carrierId) : v.carrierId,
      dispatcherId: usualDispatcher((l) => String(l.truckId) === id),
    })
  }

  const submit = (again: boolean) => {
    if (!v.date) return setErr('Pick the pickup date')
    if (!v.broker.trim() && !rate) return setErr(`Enter at least the ${w.customerLower} or the rate`)
    const load: LoadInput = {
      ...LOAD_EXTRAS,
      date: v.date, broker: v.broker.trim(), brokerMc: v.brokerMc.replace(/\D/g, ''), pro: v.pro.trim(), origin: v.origin.trim(), destination: v.destination.trim(),
      loadedMiles: loaded, emptyMiles: emptyMi, rate, notes: v.notes.trim(), status: 'booked',
      carrierId: v.carrierId ? Number(v.carrierId) : null, truckId, dispatcherId: v.dispatcherId ? Number(v.dispatcherId) : null,
      carrierPay: broker ? cpay : 0,
      ...(broker ? {} : auto),
    }
    const typed = v
    const file = rc && !rc.busy ? rc : null
    add(load).then((saved) => {
      const id = (saved as { id?: number } | undefined)?.id
      if (file && ai && id && id > 0) void ai.attach(id, file.blob, file.name).catch(() => undefined)
    }, () => { setV(typed); setAdded('') })
    setRc(null)
    if (!again) return close()
    setAdded(`Added ${load.broker || 'load'}${rate ? ` · ${usd(rate)}` : ''}${newMargin != null ? ` · margin ${usd(Math.round(newMargin))}` : ''}`)
    setTouched({ loaded: false, empty: false })
    setAuto({ vehicles: [], auction: null, cod: 0, payMethod: '' })
    setV(blank({ date: v.date, carrierId: v.carrierId, dispatcherId: v.dispatcherId }))
    first.current?.focus()
  }
  /** Reads the rate con with AI and fills the form; the carrier, truck and dispatcher you picked stay. */
  const readRateCon = async (f: File) => {
    if (!ai) return
    let prepared: { blob: Blob; name: string }
    try { prepared = await prepare(f) } catch (e) { return setErr((e as Error).message) }
    setRc({ ...prepared, note: 'Reading the rate con…', busy: true })
    try {
      const r = await ai.read(prepared.blob)
      setV((x) => ({
        ...x,
        broker: r.broker || x.broker, brokerMc: r.brokerMc.replace(/\D/g, '') || x.brokerMc, pro: r.loadNumber || x.pro,
        date: /^\d{4}-\d{2}-\d{2}$/.test(r.pickupDate) ? r.pickupDate : x.date,
        origin: r.origin || x.origin, destination: r.destination || x.destination,
        rate: r.rate ? String(r.rate) : x.rate, loadedMiles: r.miles ? String(Math.round(r.miles)) : x.loadedMiles,
        notes: [x.notes, r.notes, r.deliveryDate ? `Delivery ${r.deliveryDate}` : '', r.brokerEmail ? `Billing: ${r.brokerEmail}` : ''].filter(Boolean).join(' · ').slice(0, 1000),
      }))
      if (r.miles) setTouched((t) => ({ ...t, loaded: true }))
      const cars = (r.vehicles ?? []).filter((c) => c.make || c.model || c.vin)
      const a = r.auction && (r.auction.name || r.auction.lot || r.auction.gatePass) ? { ...r.auction, freeUntil: /^\d{4}-\d{2}-\d{2}$/.test(r.auction.freeUntil ?? '') ? r.auction.freeUntil : null } : null
      setAuto({ vehicles: cars, auction: a, cod: Math.max(0, r.cod ?? 0), payMethod: r.payMethod ?? '' })
      const got = [cars.length && `${cars.length} ${cars.length === 1 ? 'vehicle' : 'vehicles'}${cars.some((c) => c.inop) ? ' (inop!)' : ''}`, a && (a.name || 'auction'), r.cod && `COD ${usd(r.cod)}`].filter(Boolean).join(', ')
      setRc({ ...prepared, busy: false, note: r.isRateConfirmation && !r.advice
        ? `✓ Filled from ${prepared.name}${got ? ` — also ${got}` : ''} — check the fields; the file is kept with the load`
        : `⚠ ${r.advice || `${prepared.name} doesn’t look like a rate confirmation.`} Check every field.` })
      setErr('')
    } catch (e) {
      setRc(null)
      setErr((e as Error).message)
    }
  }

  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); submit(e.shiftKey) }
  }

  const input = (k: keyof Draft, label: string, o: { placeholder?: string; list?: string; prefix?: string; suffix?: string; hint?: ReactNode; type?: string; numeric?: boolean; wide?: boolean; ref?: typeof first; onChange?: (s: string) => void } = {}) => (
    <label className={`ld-field ${o.wide ? 'wide' : ''}`}>
      <span>{label}</span>
      <div className="ld-input">
        {o.prefix && <i>{o.prefix}</i>}
        <input ref={o.ref} type={o.type ?? 'text'} inputMode={o.numeric ? 'decimal' : undefined} list={o.list} placeholder={o.placeholder}
          value={v[k]} onChange={(e) => (o.onChange ? o.onChange(e.target.value) : set({ [k]: e.target.value }))} autoComplete="off" />
        {o.suffix && <i>{o.suffix}</i>}
      </div>
      {o.hint && <small>{o.hint}</small>}
    </label>
  )

  const lane = (k: 'origin' | 'destination', label: string) => (
    <div className="ld-field">
      <span>{label}</span>
      <PlaceInput value={v[k]} onChange={(s) => set({ [k]: s })} recent={places} />
    </div>
  )

  return (
    <div className="ld-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) close() }}>
      <aside className="ld" role="dialog" aria-label="New load" onKeyDown={onKey}>
        <header className="ld-head">
          <div>
            <small>New load{added ? '' : broker ? ' · from the customer’s order' : ' · from the rate confirmation'}</small>
            <h2>{v.broker.trim() || 'New load'}</h2>
            <p>{place(v.origin) || 'Origin'} <span>→</span> {place(v.destination) || 'Destination'}</p>
            {added && <p className="ld-added">✓ {added}. Next one:</p>}
          </div>
          <button className="ld-x" aria-label="Close" onClick={close}>×</button>
        </header>

        <div className="ld-body">
          {ai && (
            <div className={`ai-drop ${rc?.busy ? 'busy' : ''}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void readRateCon(f) }}>
              <span className="ai-spark" aria-hidden="true">✦</span>
              {rc ? <span className="ai-note">{rc.note}</span> : (
                <span className="ai-note"><b>{broker ? 'Fill from the order' : 'Fill from the rate con'}</b> — drop the PDF or a photo here, AI reads {w.customerLower}, load #, lane, dates and rate</span>
              )}
              <button type="button" disabled={rc?.busy} onClick={() => rcPicker.current?.click()}>{rc ? 'Another file' : 'Choose file'}</button>
              <input ref={rcPicker} type="file" hidden accept="application/pdf,image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) void readRateCon(f); e.target.value = '' }} />
            </div>
          )}
          {broker ? (
            <section className="ld-sum">
              <div><span>Customer pays</span><b>{rate ? usd(rate) : '—'}</b></div>
              <div><span>Carrier pay</span><b>{cpay ? usd(cpay) : '—'}</b></div>
              <div><span>Margin</span><b className={newMargin != null && newMargin < 0 ? 'bad' : ''}>{newMargin != null ? usd(Math.round(newMargin)) : '—'}</b></div>
              <div><span>RPM to carrier</span><b>{fmtRpm(rpm(cpay, loaded))}</b></div>
            </section>
          ) : (
          <section className="ld-sum">
            <div><span>Rate</span><b>{rate ? usd(rate) : '—'}</b></div>
            <div><span>RPM</span><b>{fmtRpm(rpm(rate, loaded))}</b></div>
            <div><span>All-in RPM</span><b>{fmtRpm(rpm(rate, loaded + emptyMi))}</b></div>
            <div><span>{dispatcher ? `${dispatcher.name}’s pay` : 'Dispatch fee'}</span>
              <b>{dispatcher ? usd(Math.round((rate * dispatcher.percent) / 100)) : fee != null ? usd(Math.round(fee)) : '—'}</b></div>
          </section>
          )}

          <section>
            <h3>Load</h3>
            <div className="ld-grid">
              {input('broker', w.customer, { placeholder: broker ? 'Acme Foods' : 'C.H. Robinson', list: 'nl-brokers', ref: first })}
              {!broker && input('brokerMc', 'Broker MC', { placeholder: 'Checked with FMCSA', numeric: true })}
              {!broker && v.brokerMc.replace(/\D/g, '').length >= 3 && <div className="ld-field ld-check"><CheckBadge {...brokerCheck} details /></div>}
              {input('pro', 'Load # / PRO#', { placeholder: broker ? 'Order / PO #' : 'From the rate con' })}
              {input('rate', broker ? 'Customer rate' : 'Rate', { prefix: '$', numeric: true, placeholder: '0' })}
              {broker && input('carrierPay', 'Carrier pay', { prefix: '$', numeric: true, placeholder: '0', hint: rate && cpay ? `Margin ${usd(Math.round(rate - cpay))} · ${Math.round(((rate - cpay) / rate) * 100)}%` : 'What you pay the carrier' })}
              {input('date', 'Pickup date', { type: 'date' })}
            </div>
          </section>

          <section>
            <h3>Lane</h3>
            <div className="ld-grid">
              {lane('origin', 'Pickup')}
              {lane('destination', 'Delivery')}
              {input('loadedMiles', 'Loaded miles', {
                numeric: true, suffix: 'mi', placeholder: busy.loaded ? 'calculating…' : 'auto',
                hint: busy.loaded ? 'Calculating from the map…' : (v.origin && !looksLikePlace(v.origin)) || (v.destination && !looksLikePlace(v.destination))
                  ? <span className="warn">Type city and state for both ends, e.g. Santa Monica, CA</span> : touched.loaded ? undefined : 'Filled from the map; type to change',
                onChange: (s) => { setTouched((x) => ({ ...x, loaded: s !== '' })); set({ loadedMiles: s }) },
              })}
              {input('emptyMiles', 'Empty miles (deadhead)', {
                numeric: true, suffix: 'mi', placeholder: busy.empty ? 'calculating…' : '0',
                hint: drop ? `From ${place(drop.destination)}, the truck’s last drop (${shortDate(drop.date)})` : 'Pick a truck to calculate it',
                onChange: (s) => { setTouched((x) => ({ ...x, empty: s !== '' })); set({ emptyMiles: s }) },
              })}
            </div>
          </section>

          <section>
            <h3>Who hauls it</h3>
            <div className="ld-grid">
              <label className="ld-field">
                <span>Carrier</span>
                <div className="ld-input">
                  <select value={v.carrierId} onChange={(e) => pickCarrier(e.target.value)}>
                    <option value="">—</option>
                    {state.carriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                {!state.carriers.length && <small>Add carriers in the Carriers tab</small>}
              </label>
              <label className="ld-field">
                <span>Truck / driver</span>
                <div className="ld-input">
                  <select value={v.truckId} onChange={(e) => pickTruck(e.target.value)}>
                    <option value="">—</option>
                    {trucks.map((t) => <option key={t.id} value={t.id}>{[t.unit && `#${t.unit}`, t.driver].filter(Boolean).join(' · ')}</option>)}
                  </select>
                </div>
                {drop && <small>Last drop: {place(drop.destination)}, {shortDate(drop.date)}</small>}
              </label>
              <label className="ld-field">
                <span>{w.dispatcher}</span>
                <div className="ld-input">
                  <select value={v.dispatcherId} onChange={(e) => set({ dispatcherId: e.target.value })}>
                    <option value="">—</option>
                    {state.dispatchers.map((d) => <option key={d.id} value={d.id}>{d.name} · {d.percent}%</option>)}
                  </select>
                </div>
              </label>
              {input('notes', 'Notes', { placeholder: 'Appointment, reference, contact…' })}
            </div>
          </section>
          {!broker && flagsFor(state.flags, { broker: v.broker, brokerMc: v.brokerMc.replace(/\D/g, ''), origin: v.origin, destination: v.destination }).filter((f) => f.kind !== 'credit').map((f) => (
            <div key={f.id} className={`fl-item ${f.level}`}><Icon name={f.level === 'block' ? 'alert' : 'flag'} size={16} /><div className="flx-body"><b>{f.level === 'block' ? 'Do not book' : 'Careful'}</b><span>{f.note}</span><small>{f.by}</small></div></div>
          ))}
          {err && <p className="ld-note bad">{err}</p>}
        </div>

        <footer className="ld-foot">
          <button className="ghost" onClick={close}>Cancel</button>
          <span className="ld-foot-r">
            <button className="ghost" onClick={() => submit(true)} title="Shift + Enter">Add &amp; next</button>
            <button className="primary" onClick={() => submit(false)} title="Enter">Add load</button>
          </span>
        </footer>
        <datalist id="nl-brokers">{brokers.map((b) => <option key={b} value={b} />)}</datalist>
      </aside>
    </div>
  )
}

/** "No fee set" on a load: set the carrier's fee right here (it applies to all of this carrier's loads). */
function FeeSetter({ carrier, save }: { carrier: CrmCarrier; save: (c: CrmCarrier) => void }) {
  const [v, setV] = useState('')
  const [type, setType] = useState<'percent' | 'flat'>(carrier.feeType || 'percent')
  const n = money(v)
  return (
    <div className="ld-fee">
      <span>Set {carrier.name}’s dispatch fee</span>
      <div className="ld-fee-row">
        <div className="ld-input"><input inputMode="decimal" placeholder={type === 'percent' ? '8' : '300'} value={v} onChange={(e) => setV(e.target.value)} /></div>
        <div className="ld-input"><select value={type} onChange={(e) => setType(e.target.value as 'percent' | 'flat')}>
          <option value="percent">% of gross</option><option value="flat">$ per week</option>
        </select></div>
        <button className="primary" disabled={!n} onClick={() => save({ ...carrier, feeType: type, fee: n })}>Save</button>
      </div>
    </div>
  )
}

function NotesBox({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return (
    <textarea className="ld-notes" rows={3} placeholder="Appointment, contact at the shipper, anything to remember…" value={v}
      onChange={(e) => setV(e.target.value)} onBlur={() => { if (v !== value) onSave(v) }} />
  )
}

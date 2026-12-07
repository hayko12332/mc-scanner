import { flagsFor } from '../../lib/flags'
import { Fragment, useEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react'
import { saveFile } from '../../lib/export'
import {
  addDays, carrierFee, extras, fmtMiles, fmtRpm, gross, isBroker, margin, overdueDays, payBase, rpm, shortDate, STATUSES, today, usd, weekStart, words,
  withStatusDates, type CrmState, type ImportRow, type Load, type LoadInput, type LoadStatus,
} from '../../lib/crm'
import { track } from '../../lib/analytics'
import { buildXlsx } from '../../lib/xlsx'
import { Icon } from '../Icon'
import { LANG, LOCALE, t, tn } from '../../i18n'
import { ImportDialog } from './ImportDialog'
import { KpiDrawer, type KpiKind } from './KpiDrawer'

type Period = 'week' | 'last' | 'month' | 'all'
type SortKey = 'date' | 'carrier' | 'broker' | 'rate' | 'miles' | 'rpm' | 'dispatcher' | 'status'
type Tab = LoadStatus | 'all' | 'overdue'

const PERIODS: [Period, string][] = [['week', 'This week'], ['last', 'Last week'], ['month', 'This month'], ['all', 'All time']]
const statusLabel = (s: LoadStatus) => STATUSES.find((x) => x.id === s)?.label ?? s
const weekday = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString(LOCALE[LANG], { weekday: 'short', timeZone: 'UTC' })

/** "SHOW LOW, AZ 85901" → "Show Low, AZ 85901"; text typed in mixed case is left alone. */
export function place(s: string) {
  if (!s || /[a-z]/.test(s)) return s
  return s.toLowerCase().replace(/\b([a-z])([a-z]*)\b/g, (w, a: string, b: string) => (w.length <= 2 ? w.toUpperCase() : a.toUpperCase() + b))
}

/** Date range of a period, and of the period before it (for "vs last week"). */
function range(p: Period): { cur: [string, string] | null; prev: [string, string] | null; label: string } {
  const week = weekStart(today())
  if (p === 'week') return { cur: [week, addDays(week, 6)], prev: [addDays(week, -7), addDays(week, -1)], label: 'vs last week' }
  if (p === 'last') return { cur: [addDays(week, -7), addDays(week, -1)], prev: [addDays(week, -14), addDays(week, -8)], label: 'vs week before' }
  if (p === 'month') {
    const m = today().slice(0, 7)
    const d = new Date(m + '-15T12:00:00Z')
    d.setUTCMonth(d.getUTCMonth() - 1)
    const pm = d.toISOString().slice(0, 7)
    return { cur: [m + '-01', m + '-31'], prev: [pm + '-01', pm + '-31'], label: 'vs last month' }
  }
  return { cur: null, prev: null, label: '' }
}
const inRange = (l: Load, r: [string, string] | null) => !r || (l.date >= r[0] && l.date <= r[1])

/** A cell that turns into an input on click; Enter or leaving the cell saves, Esc cancels. */
export function EditText({ value, onSave, display, align, type = 'text', placeholder = '—' }: {
  value: string; onSave: (v: string) => void; display?: ReactNode; align?: 'right'; type?: 'text' | 'date'; placeholder?: string
}) {
  const [editing, setEditing] = useState(false)
  const [v, setV] = useState(value)
  if (!editing) {
    return (
      <button type="button" className={`cell-btn ${align ?? ''} ${value ? '' : 'is-empty'}`} onClick={() => { setV(value); setEditing(true) }}>
        {display ?? (value || placeholder)}
      </button>
    )
  }
  const done = (save: boolean) => {
    setEditing(false)
    if (save && v.trim() !== value) onSave(v.trim())
  }
  return (
    <input
      className={`cell-input ${align ?? ''}`} type={type} value={v} autoFocus
      onChange={(e) => setV(e.target.value)}
      onBlur={() => done(true)}
      onKeyDown={(e) => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false) }}
    />
  )
}

export function EditSelect({ value, options, onSave, label }: { value: string; options: [string, string][]; onSave: (v: string) => void; label?: string }) {
  return (
    <select className="cell-select" value={value} aria-label={label} onChange={(e) => onSave(e.target.value)}>
      {options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
    </select>
  )
}

interface Props {
  state: CrmState
  updateLoad: (id: number, l: LoadInput) => Promise<unknown>
  /** Applies a change to several loads; the change can depend on each load (e.g. keep its own invoice date). */
  updateMany: (loads: Load[], patch: (l: Load) => Partial<LoadInput>) => Promise<unknown>
  removeMany: (ids: number[]) => Promise<unknown>
  importLoads: (rows: ImportRow[]) => Promise<unknown>
  openLoad: (id: number) => void
  /** Opens the new-load form; the current carrier/dispatcher filters become its defaults. */
  newLoad: (defaults: { carrierId: string; dispatcherId: string }) => void
  /** Opens another section of the board (KPI details and the getting-started steps link there). */
  goTab: (tab: 'statements' | 'carriers' | 'trucks' | 'dispatchers') => void
  /** Opens "Add BOL / POD" (AI reads the documents and finds their loads); only when AI is on. */
  addDocs?: () => void
  /** A new account: open the example board with sample loads. */
  example?: () => void
}

/**
 * The load board, laid out like the load lists of common TMSs: one row per load with two-line cells
 * (broker over load #, lane over miles, carrier over truck/driver, rate over RPM), status changed right in the row,
 * everything else in the load panel that opens on a click. Weekly subtotals, KPIs, bulk actions.
 */
/** A red or amber flag before the broker when the team marked it (or the lane) "do not book" / "careful". */
function flagMark(state: Props['state'], l: Props['state']['loads'][number]) {
  const f = flagsFor(state.flags, l).find((x) => x.kind !== 'credit' && x.level !== 'ok')
  return f ? <span className={`lb-flag ${f.level}`} title={`${f.level === 'block' ? t('Do not book') : t('Careful')}: ${f.note}`}><Icon name="flag" size={13} /></span> : null
}

export function LoadsTable({ state, updateLoad, updateMany, removeMany, importLoads, openLoad, newLoad, goTab, addDocs, example }: Props) {
  const { carriers, dispatchers, trucks } = state
  const broker = isBroker(state)
  const wd = words(broker)
  const dispLabel = broker ? t('Agent') : t('Dispatcher')
  const periodName = (p: Period) => t(PERIODS.find(([id]) => id === p)![1])
  const [tab, setTab] = useState<Tab>('all')
  const [period, setPeriod] = useState<Period>('all')
  const [carrierId, setCarrierId] = useState('')
  const [dispatcherId, setDispatcherId] = useState('')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'date', desc: true })
  const [importing, setImporting] = useState(false)
  const [kpi, setKpiState] = useState<KpiKind | null>(null)
  const setKpi = (k: KpiKind | null) => { if (k) track('kpi_open', { kind: k }); setKpiState(k) }
  const [selected, setSelected] = useState<Set<number>>(new Set())

  const carrierById = useMemo(() => new Map(carriers.map((c) => [c.id, c])), [carriers])
  const truckById = useMemo(() => new Map(trucks.map((t) => [t.id, t])), [trucks])
  const dispatcherName = useMemo(() => new Map(dispatchers.map((d) => [d.id, d.name])), [dispatchers])
  const percent = useMemo(() => new Map(dispatchers.map((d) => [d.id, d.percent])), [dispatchers])
  const pay = (l: Load) => (l.dispatcherId != null ? (payBase(l, broker) * (percent.get(l.dispatcherId) ?? 0)) / 100 : 0)
  const truckLabel = (id: number | null) => {
    const t = id == null ? null : truckById.get(id)
    return t ? (t.unit ? `#${t.unit}` : t.driver) : ''
  }
  const add = () => newLoad({ carrierId, dispatcherId })

  // "N" opens the new-load form, unless you are typing somewhere or a panel is open.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key.toLowerCase() === 'n' && !e.metaKey && !e.ctrlKey && !e.altKey && !/INPUT|SELECT|TEXTAREA/.test(t.tagName)
        && !document.querySelector('.ld-backdrop')) {
        e.preventDefault()
        newLoad({ carrierId, dispatcherId })
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [newLoad, carrierId, dispatcherId])

  const r = range(period)
  const filtersOk = (l: Load) => {
    const needle = q.trim().toLowerCase()
    const t = l.truckId == null ? null : truckById.get(l.truckId)
    return (!carrierId || String(l.carrierId) === carrierId)
      && (!dispatcherId || String(l.dispatcherId) === dispatcherId)
      && (!needle || [l.broker, l.pro, l.origin, l.destination, carrierById.get(l.carrierId ?? -1)?.name ?? '', t?.unit ?? '', t?.driver ?? '']
        .some((s) => s.toLowerCase().includes(needle)))
  }
  // Everything except the status tab, so the tab counts match the other filters.
  const base = state.loads.filter((l) => inRange(l, r.cur) && filtersOk(l))
  const prevGross = r.prev ? state.loads.filter((l) => inRange(l, r.prev) && filtersOk(l)).reduce((s, l) => s + gross(l), 0) : null
  const counts = new Map<string, number>()
  for (const l of base) counts.set(l.status, (counts.get(l.status) ?? 0) + 1)
  const overdueCount = base.filter((l) => overdueDays(l) > 0).length

  const loadRpm = (l: Load) => rpm(gross(l), l.loadedMiles)
  const key = (l: Load): string | number =>
    sort.key === 'date' ? l.date + String(l.id).padStart(10, '0')
      : sort.key === 'rate' ? gross(l)
        : sort.key === 'miles' ? l.loadedMiles
          : sort.key === 'rpm' ? (loadRpm(l) ?? -1)
            : sort.key === 'carrier' ? (carrierById.get(l.carrierId ?? -1)?.name ?? '').toLowerCase()
              : sort.key === 'dispatcher' ? (dispatcherName.get(l.dispatcherId ?? -1) ?? '').toLowerCase()
                : sort.key === 'status' ? STATUSES.findIndex((s) => s.id === l.status)
                  : l.broker.toLowerCase()
  const rows = (tab === 'all' ? base : tab === 'overdue' ? base.filter((l) => overdueDays(l) > 0) : base.filter((l) => l.status === tab))
    .sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * (sort.desc ? -1 : 1) })

  const weeks = new Map<string, { gross: number; count: number; miles: number; milesGross: number; pay: Map<number, number> }>()
  for (const l of rows) {
    const w = weekStart(l.date)
    const e = weeks.get(w) ?? { gross: 0, count: 0, miles: 0, milesGross: 0, pay: new Map() }
    e.gross += gross(l)
    e.count++
    e.miles += l.loadedMiles
    if (l.loadedMiles > 0) e.milesGross += gross(l)
    if (l.dispatcherId != null) e.pay.set(l.dispatcherId, (e.pay.get(l.dispatcherId) ?? 0) + pay(l))
    weeks.set(w, e)
  }

  const total = rows.reduce((s, l) => s + gross(l), 0)
  const loaded = rows.reduce((s, l) => s + l.loadedMiles, 0)
  const empty = rows.reduce((s, l) => s + l.emptyMiles, 0)
  // Average RPM only over loads that have miles, so a load without miles doesn't drag it down.
  const withMiles = rows.filter((l) => l.loadedMiles > 0)
  const milesGross = withMiles.reduce((s, l) => s + gross(l), 0)
  const avgRpm = rpm(milesGross, withMiles.reduce((s, l) => s + l.loadedMiles, 0))
  const allInRpm = rpm(milesGross, withMiles.reduce((s, l) => s + l.loadedMiles + l.emptyMiles, 0))
  const totalPay = rows.reduce((s, l) => s + pay(l), 0)
  // Dispatch fees: each carrier's fee for each week (percent of that week's gross, or the flat weekly amount).
  const feeGroups = new Map<string, Load[]>()
  for (const l of rows) {
    if (l.carrierId == null) continue
    const k = `${l.carrierId}|${weekStart(l.date)}`
    feeGroups.set(k, [...(feeGroups.get(k) ?? []), l])
  }
  const fees = [...feeGroups].reduce((s, [k, ls]) => s + carrierFee(carrierById.get(Number(k.split('|')[0])), ls), 0)
  // Brokerage boards: margin over the loads whose carrier pay is set.
  const priced = rows.filter((l) => margin(l) != null)
  const marginSum = priced.reduce((s, l) => s + (margin(l) ?? 0), 0)
  const pricedGross = priced.reduce((s, l) => s + gross(l), 0)
  const carrierUnpaid = broker ? rows.filter((l) => (l.carrierPay ?? 0) > 0 && !l.carrierPaidOn && ['delivered', 'invoiced', 'paid'].includes(l.status)) : []
  const unpaid = rows.filter((l) => l.status !== 'paid')
  const overdue = rows.filter((l) => overdueDays(l) > 0)
  const delta = prevGross ? Math.round(((total - prevGross) / prevGross) * 100) : null
  const thisWeek = weekStart(today())

  const visibleIds = rows.map((l) => l.id)
  const chosen = rows.filter((l) => selected.has(l.id))
  const allChosen = rows.length > 0 && chosen.length === rows.length
  const toggle = (id: number) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  // Changes show at once; a failed save is reported by the page and the data reloads, so nothing to do here.
  const quiet = (p: Promise<unknown>) => { p.catch(() => undefined) }
  const save = (l: Load, patch: Partial<LoadInput>) => quiet(updateLoad(l.id, { ...l, ...patch }))
  const sortBy = (k: SortKey) => setSort((s) => ({ key: k, desc: s.key === k ? !s.desc : ['date', 'rate', 'miles', 'rpm'].includes(k) }))
  const sortBtn = (k: SortKey, label: string) => (
    <button type="button" className={`th-sort ${sort.key === k ? 'on' : ''}`} onClick={() => sortBy(k)}>
      {label}<span className="arrow">{sort.key === k ? (sort.desc ? '↓' : '↑') : ''}</span>
    </button>
  )

  const exportXlsx = () => {
    const data = rows.map((l) => {
      const v = loadRpm(l)
      return [
        l.date, carrierById.get(l.carrierId ?? -1)?.name ?? '', truckLabel(l.truckId), l.broker, l.pro, place(l.origin), place(l.destination),
        l.loadedMiles || '', l.emptyMiles || '', l.rate, extras(l) || '', gross(l), l.lumper || '', v == null ? '' : Math.round(v * 100) / 100,
        dispatcherName.get(l.dispatcherId ?? -1) ?? '', Math.round(pay(l) * 100) / 100, statusLabel(l.status), l.invoicedOn ?? '', l.paidOn ?? '',
        ...(broker ? [l.carrierPay || '', margin(l) ?? '', l.carrierPaidOn ?? ''] : []),
      ]
    })
    saveFile(buildXlsx('Loads', [
      'Date', 'Carrier', 'Truck', wd.customer, 'PRO#', 'Origin', 'Destination', 'Loaded miles', 'Empty miles', 'Rate', 'Accessorials', 'Gross',
      'Lumper', 'RPM', wd.dispatcher, `${wd.dispatcher} pay`, 'Status', 'Invoiced', 'Paid', ...(broker ? ['Carrier pay', 'Margin', 'Carrier paid'] : []),
    ], data), `loads_${today()}.xlsx`)
  }

  /** A click anywhere on a row opens the load, except on its checkbox and in-row menus. */
  const onRowClick = (e: MouseEvent, id: number) => {
    if ((e.target as HTMLElement).closest('input, select, button, a, label')) return
    if (getSelection()?.toString()) return
    openLoad(id)
  }

  const COLS = 8

  /** Subtotal row (a week, or everything shown): each number sits in its own column, two lines like the loads. */
  const sumRow = (cls: string, label: string, x: { count: number; miles: number; milesGross: number; gross: number; pay: Map<number, number> }) => {
    const payTotal = [...x.pay.values()].reduce((a, b) => a + b, 0)
    const payBy = [...x.pay].sort((a, b) => b[1] - a[1]).map(([id, p]) => `${dispatcherName.get(id) ?? '—'} ${usd(Math.round(p))}`).join(' · ')
    return (
      <tr className={cls}>
        <td className="lb-check" />
        <td colSpan={2}><b>{label}</b><small>{tn(x.count, '{n} load', '{n} loads')}</small></td>
        <td><b>{x.miles ? `${fmtMiles(x.miles)} mi` : ''}</b><small>{x.miles ? t('loaded') : ''}</small></td>
        <td />
        <td className="lb-num lb-rate"><b className="wk-gross">{usd(x.gross)}</b><small>{x.miles ? `${fmtRpm(rpm(x.milesGross, x.miles))}/mi` : ''}</small></td>
        <td className="lb-disp" title={payBy ? (broker ? t('Agent pay: {list}', { list: payBy }) : t('Dispatcher pay: {list}', { list: payBy })) : undefined}>
          {payTotal > 0 && <><b>{usd(Math.round(payTotal))}</b><small>{broker ? t('agent pay') : t('dispatcher pay')}</small></>}
        </td>
        <td />
      </tr>
    )
  }

  // A brand-new board: a short setup guide instead of empty KPIs and an empty table.
  if (!state.loads.length) {
    return (
      <>
        <GettingStarted state={state} add={() => { track('setup_step', { step: 'new_load' }); add() }}
          importFile={() => { track('setup_step', { step: 'import' }); setImporting(true) }}
          goTab={(t) => { track('setup_step', { step: t }); goTab(t) }} example={example} />
        {importing && (
          <ImportDialog carriers={carriers} onClose={() => setImporting(false)}
            onImport={async (rows2) => { await importLoads(rows2); setImporting(false) }} />
        )}
      </>
    )
  }

  return (
    <div className="lt">
      <div className="lt-top">
        <div className="lt-status" role="tablist" aria-label={t('Status')}>
          <button className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>{t('All')} <span>{base.length}</span></button>
          {STATUSES.map((s) => (
            <button key={s.id} className={tab === s.id ? 'on' : ''} onClick={() => setTab(s.id)}>
              <i className={`dot st-${s.id}`} />{t(s.label)} <span>{counts.get(s.id) ?? 0}</span>
            </button>
          ))}
          {overdueCount > 0 && (
            <button className={`overdue-tab ${tab === 'overdue' ? 'on' : ''}`} onClick={() => setTab('overdue')} title={t('Invoiced more than 30 days ago and not paid')}>
              {t('Overdue')} <span>{overdueCount}</span>
            </button>
          )}
        </div>
        <div className="lt-actions">
          {addDocs && <button className="ghost" onClick={addDocs} title={t('Drop BOLs and PODs — AI finds each one’s load')}><Icon name="file" size={14} />BOL / POD</button>}
          <button className="ghost" onClick={() => setImporting(true)}><Icon name="database" size={14} />{t('Import')}</button>
          <button className="ghost" onClick={() => { track('loads_export', { rows: rows.length }); exportXlsx() }} disabled={!rows.length}><Icon name="download" size={14} />{t('Export')}</button>
          <button className="primary" onClick={add} title={t('New load (N)')}>{t('+ New load')}</button>
        </div>
      </div>

      <div className="lt-filters">
        <label className="lt-search"><Icon name="search" size={14} /><input placeholder={broker ? t('Search customer, load #, city, truck, driver…') : t('Search broker, load #, city, truck, driver…')} value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <select value={carrierId} onChange={(e) => setCarrierId(e.target.value)} aria-label={t('Carrier')}>
          <option value="">{t('All carriers')}</option>
          {carriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={dispatcherId} onChange={(e) => setDispatcherId(e.target.value)} aria-label={dispLabel}>
          <option value="">{broker ? t('All agents') : t('All dispatchers')}</option>
          {dispatchers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <div className="lt-period" role="radiogroup" aria-label={t('Period')}>
          {PERIODS.map(([id, label]) => (
            <button key={id} role="radio" aria-checked={period === id} className={period === id ? 'on' : ''} onClick={() => setPeriod(id)}>{t(label)}</button>
          ))}
        </div>
      </div>

      <div className="lt-kpis five kpi-click">
        <button type="button" onClick={() => setKpi('gross')}>
          <span>{t('Gross')}<Icon name="chevron" size={13} /></span><b>{usd(total)}</b>
          {delta != null && <small className={delta >= 0 ? 'up' : 'down'}>{delta >= 0 ? '▲' : '▼'} {Math.abs(delta)}% {t(r.label)}</small>}
          {delta == null && <small>{tn(rows.length, '{n} load · avg {avg}', '{n} loads · avg {avg}', { avg: usd(rows.length ? Math.round(total / rows.length) : 0) })}</small>}
        </button>
        <button type="button" onClick={() => setKpi('rpm')}>
          <span>{t('Rate per mile')}<Icon name="chevron" size={13} /></span><b>{fmtRpm(avgRpm)}</b>
          <small>{empty ? t('{miles} loaded mi · all-in {rpm}', { miles: fmtMiles(loaded), rpm: fmtRpm(allInRpm) }) : t('{miles} loaded mi', { miles: fmtMiles(loaded) })}</small>
        </button>
        {broker ? (
          <button type="button" onClick={() => setKpi('gross')}>
            <span>{t('Margin')}<Icon name="chevron" size={13} /></span><b>{usd(Math.round(marginSum))}</b>
            <small>{pricedGross ? t('{pct}% of gross', { pct: Math.round((marginSum / pricedGross) * 100) }) : t('set the carrier pay on loads')}{priced.length < rows.length ? ` · ${t('{n} without carrier pay', { n: rows.length - priced.length })}` : ''}</small>
          </button>
        ) : (
          <button type="button" onClick={() => setKpi('fees')}>
            <span>{t('Dispatch fees')}<Icon name="chevron" size={13} /></span><b>{usd(Math.round(fees))}</b><small>{t('owed by carriers')}</small>
          </button>
        )}
        {broker ? (
          <button type="button" onClick={() => setKpi('carriers')}>
            <span>{t('Owed to carriers')}<Icon name="chevron" size={13} /></span><b>{usd(Math.round(carrierUnpaid.reduce((s, l) => s + (l.carrierPay ?? 0), 0)))}</b>
            <small>{tn(carrierUnpaid.length, '{n} delivered load not paid to the carrier', '{n} delivered loads not paid to the carrier')} · {t('agents {sum}', { sum: usd(Math.round(totalPay)) })}</small>
          </button>
        ) : (
          <button type="button" onClick={() => setKpi('pay')}>
            <span>{t('Dispatcher pay')}<Icon name="chevron" size={13} /></span><b>{usd(Math.round(totalPay))}</b><small>{t('by each dispatcher’s %')}</small>
          </button>
        )}
        <button type="button" onClick={() => setKpi('unpaid')}>
          <span>{t('Not paid yet')}<Icon name="chevron" size={13} /></span><b>{usd(unpaid.reduce((s, l) => s + gross(l), 0))}</b>
          {overdue.length > 0
            ? <small className="down">{t('{n} overdue', { n: overdue.length })} · {usd(overdue.reduce((s, l) => s + gross(l), 0))}</small>
            : <small>{tn(unpaid.length, '{n} load not marked paid', '{n} loads not marked paid')}</small>}
        </button>
      </div>

      <div className="lt-scroll">
        <table className="lb">
          <colgroup>
            <col className="lb-w-check" /><col className="lb-w-date" /><col className="lb-w-load" /><col className="lb-w-lane" />
            <col className="lb-w-carrier" /><col className="lb-w-rate" /><col className="lb-w-disp" /><col className="lb-w-status" />
          </colgroup>
          <thead>
            <tr>
              <th className="lb-check">
                <input type="checkbox" aria-label={t('Select all')} checked={allChosen}
                  onChange={() => setSelected(allChosen ? new Set() : new Set(visibleIds))} />
              </th>
              <th>{sortBtn('date', t('Pickup'))}</th>
              <th>{sortBtn('broker', broker ? t('Customer · load #') : t('Broker · load #'))}</th>
              <th>{sortBtn('miles', t('Lane · miles'))}</th>
              <th>{sortBtn('carrier', t('Carrier · truck'))}</th>
              <th className="lb-num">{sortBtn('rate', t('Rate'))}{sortBtn('rpm', 'RPM')}</th>
              <th className="lb-disp">{sortBtn('dispatcher', dispLabel)}</th>
              <th>{sortBtn('status', t('Status'))}</th>
            </tr>
          </thead>
          <tbody>
            {!rows.length && (
              <tr className="lt-empty"><td colSpan={COLS}>
                <div className="lb-none"><b>{t('No loads match these filters')}</b><span>{t('Try another period, status or search.')}</span></div>
              </td></tr>
            )}
            {rows.map((l, i) => {
              const w = weekStart(l.date)
              const newWeek = sort.key === 'date' && (i === 0 || weekStart(rows[i - 1].date) !== w)
              const sub = weeks.get(w)
              const late = overdueDays(l)
              const acc = extras(l)
              const carrier = l.carrierId == null ? undefined : carrierById.get(l.carrierId)
              const truck = l.truckId == null ? undefined : truckById.get(l.truckId)
              const v = loadRpm(l)
              return (
                <Fragment key={l.id}>
                  {newWeek && sub && (
                    sumRow(`lb-sum ${w === thisWeek ? 'current' : ''}`,
                      w === thisWeek ? t('This week · {range}', { range: `${shortDate(w)} – ${shortDate(addDays(w, 6))}` }) : t('Week of {range}', { range: `${shortDate(w)} – ${shortDate(addDays(w, 6))}` }), sub)
                  )}
                  <tr className={`lb-row ${selected.has(l.id) ? 'sel' : ''}`} onClick={(e) => onRowClick(e, l.id)}>
                    <td className="lb-check"><input type="checkbox" aria-label={t('Select load')} checked={selected.has(l.id)} onChange={() => toggle(l.id)} /></td>
                    <td className="lb-date"><b>{shortDate(l.date)}</b><small>{weekday(l.date)}</small></td>
                    <td className="lb-load">
                      <b title={l.broker}>{flagMark(state, l)}{l.broker || <em>{broker ? t('No customer') : t('No broker')}</em>}</b>
                      <small>{l.pro ? `# ${l.pro}` : <em>{t('no load #')}</em>}{l.trip ? ` · ${l.trip}` : ''}{l.vehicles?.length ? ` · ${tn(l.vehicles.length, '{n} car', '{n} cars')}` : ''}</small>
                    </td>
                    <td className="lb-lane">
                      <div className="lb-route" title={`${place(l.origin)} → ${place(l.destination)}`}>
                        <span>{place(l.origin) || <em>{t('Origin')}</em>}</span><i>→</i><span>{place(l.destination) || <em>{t('Destination')}</em>}</span>
                      </div>
                      <small>
                        {l.loadedMiles ? `${fmtMiles(l.loadedMiles)} mi` : l.origin && l.destination ? t('miles…') : ''}
                        {l.emptyMiles > 0 && ` · ${t('{n} empty', { n: fmtMiles(l.emptyMiles) })}`}
                      </small>
                    </td>
                    <td className="lb-carrier">
                      <b title={carrier?.name}>{carrier?.name ?? <em>{t('No carrier')}</em>}</b>
                      <small>{truck ? [truck.unit && `#${truck.unit}`, truck.driver].filter(Boolean).join(' · ') : ''}</small>
                    </td>
                    <td className="lb-num lb-rate">
                      <b title={acc ? t('Rate {rate} + accessorials {extra}', { rate: usd(l.rate), extra: usd(acc) }) : undefined}>{usd(gross(l))}{acc > 0 && <i className="plus">+</i>}</b>
                      <small>{broker && margin(l) != null ? t('margin {sum}', { sum: usd(Math.round(margin(l)!)) }) : v == null ? '' : `${fmtRpm(v)}/mi`}</small>
                    </td>
                    <td className="lb-disp">
                      <EditSelect value={String(l.dispatcherId ?? '')} label={dispLabel} onSave={(x) => save(l, { dispatcherId: x ? Number(x) : null })}
                        options={[['', '—'], ...dispatchers.map((d): [string, string] => [String(d.id), d.name])]} />
                    </td>
                    <td className="lb-status">
                      <label className={`pill st-${l.status}`}>
                        <select value={l.status} aria-label={t('Status')} onChange={(e) => save(l, withStatusDates(l, e.target.value as LoadStatus))}>
                          {STATUSES.map((s) => <option key={s.id} value={s.id}>{t(s.label)}</option>)}
                        </select>
                      </label>
                      {late > 0 && <small className="late" title={t('Invoiced {date} — {n} days past 30-day terms', { date: shortDate(l.invoicedOn!), n: late })}>{tn(late, '{n} day late', '{n} days late')}</small>}
                    </td>
                  </tr>
                </Fragment>
              )
            })}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              {sumRow('lb-sum total', period === 'all' ? t('All loads') : periodName(period), {
                count: rows.length, miles: loaded, milesGross, gross: total,
                pay: new Map([...weeks.values()].flatMap((x) => [...x.pay]).reduce((m, [id, p]) => m.set(id, (m.get(id) ?? 0) + p), new Map<number, number>())),
              })}
            </tfoot>
          )}
        </table>
      </div>

      {chosen.length > 0 && (
        <div className="lt-bulk" role="toolbar" aria-label={t('Selected loads')}>
          <b>{t('{n} selected', { n: chosen.length })}</b>
          <span className="sum">{usd(chosen.reduce((s, l) => s + gross(l), 0))}</span>
          <span className="sep" />
          <span className="lbl">{t('Mark as')}</span>
          {STATUSES.map((s) => (
            <button key={s.id} onClick={() => { quiet(updateMany(chosen, (l) => withStatusDates(l, s.id))); setSelected(new Set()) }}>
              <i className={`dot st-${s.id}`} />{t(s.label)}
            </button>
          ))}
          <span className="sep" />
          <button className="danger" onClick={() => { if (confirm(tn(chosen.length, 'Delete {n} load?', 'Delete {n} loads?'))) { quiet(removeMany(chosen.map((l) => l.id))); setSelected(new Set()) } }}>{t('Delete')}</button>
          <button className="close" aria-label={t('Clear selection')} onClick={() => setSelected(new Set())}>×</button>
        </div>
      )}

      {kpi && (
        <KpiDrawer kind={kpi} rows={rows} state={state} close={() => setKpi(null)} openLoad={openLoad}
          periodLabel={`${periodName(period)}${carrierId ? ` · ${carrierById.get(Number(carrierId))?.name ?? ''}` : ''}${dispatcherId ? ` · ${dispatcherName.get(Number(dispatcherId)) ?? ''}` : ''}`}
          markPaid={(ls) => { track('mark_paid', { from: 'kpi' }); quiet(updateMany(ls, (l) => withStatusDates(l, 'paid'))) }}
          goStatements={() => goTab('statements')}
          markCarrierPaid={broker ? (ls) => { track('carrier_paid', { from: 'kpi' }); quiet(updateMany(ls, () => ({ carrierPaidOn: today() }))) } : undefined} />
      )}

      {importing && (
        <ImportDialog carriers={carriers} onClose={() => setImporting(false)}
          onImport={async (rows2) => { await importLoads(rows2); setImporting(false) }} />
      )}
    </div>
  )
}

/** First steps for a new account, the way TMS onboarding checklists look: carriers, trucks, first loads. */
function GettingStarted({ state, add, importFile, goTab, example }: {
  state: CrmState; add: () => void; importFile: () => void; goTab: Props['goTab']; example?: () => void
}) {
  const broker = isBroker(state)
  const added = (n: number) => t('{n} added · Manage', { n })
  const steps: { done: boolean; title: string; text: string; action: ReactNode }[] = [
    {
      done: state.carriers.length > 0, title: t('Add your carriers'),
      text: broker ? t('Type an MC number — the name, USDOT and phone fill in from FMCSA, and authority and insurance are checked.') : t('Type an MC number — the name, USDOT and phone fill in from FMCSA. Set each carrier’s dispatch fee.'),
      action: <button className={state.carriers.length ? 'ghost' : 'primary'} onClick={() => goTab('carriers')}>{state.carriers.length ? added(state.carriers.length) : t('Add carriers')}</button>,
    },
    {
      done: state.trucks.length > 0, title: t('Add trucks and drivers'),
      text: t('Optional. Loads get a truck, and deadhead is counted from the truck’s last drop.'),
      action: <button className="ghost" onClick={() => goTab('trucks')}>{state.trucks.length ? added(state.trucks.length) : t('Add trucks')}</button>,
    },
    {
      done: state.dispatchers.length > 0, title: broker ? t('Add your agents') : t('Add your dispatchers'),
      text: broker ? t('Optional. Each agent’s percent of the margin becomes their pay.') : t('Optional. Each dispatcher’s percent of gross becomes their weekly pay.'),
      action: <button className="ghost" onClick={() => goTab('dispatchers')}>{state.dispatchers.length ? added(state.dispatchers.length) : broker ? t('Add agents') : t('Add dispatchers')}</button>,
    },
  ]
  const [tip1, tip2] = t('Tip: press {key} anywhere on the board to add a load.').split('{key}')
  return (
    <div className="gs">
      <div className="gs-head">
        <h2>{state.company?.name ? t('Welcome to HaulPanel, {name}', { name: state.company.name }) : t('Welcome to HaulPanel')}</h2>
        <p>{t('Set up your board in a few minutes. You can change everything later.')}</p>
        {example && <button type="button" className="fs-example" onClick={example}>{t('See an example board with sample loads →')}</button>}
      </div>
      <div className="gs-grid">
        <ol className="gs-steps">
          {steps.map((st, i) => (
            <li key={st.title} className={st.done ? 'done' : ''}>
              <span className="gs-num">{st.done ? <Icon name="check" size={14} /> : i + 1}</span>
              <div><b>{st.title}</b><p>{st.text}</p></div>
              {st.action}
            </li>
          ))}
        </ol>
        <div className="gs-loads">
          <span className="gs-icon"><Icon name="file" size={20} /></span>
          <h3>{t('Add your loads')}</h3>
          <p>{t('Enter loads one by one, or bring your whole history from a spreadsheet.')}</p>
          <button className="primary" onClick={add}>{t('+ New load')}</button>
          <button className="ghost" onClick={importFile}><Icon name="download" size={14} />{t('Import Excel, CSV or Google Sheets')}</button>
          <small>{tip1}<kbd>N</kbd>{tip2}</small>
        </div>
      </div>
    </div>
  )
}

import { useEffect, type ReactNode } from 'react'
import {
  addDays, carrierFee, daysBetween, feeLabel, fmtMiles, fmtRpm, gross, isBroker, overdueDays, PAY_TERMS_DAYS, payBase, rpm, shortDate, STATUSES, today, usd, weekStart,
  type CrmState, type Load,
} from '../../lib/crm'
import { Icon } from '../Icon'
import { place } from './LoadsTable'
import { t, tn } from '../../i18n'

export type KpiKind = 'gross' | 'rpm' | 'fees' | 'pay' | 'unpaid' | 'carriers'

interface Props {
  kind: KpiKind
  rows: Load[]
  state: CrmState
  periodLabel: string
  close: () => void
  openLoad: (id: number) => void
  markPaid: (loads: Load[]) => void
  goStatements: () => void
  /** Brokerage boards: the carrier of each load was paid today. */
  markCarrierPaid?: (loads: Load[]) => void
}

const round = (n: number) => Math.round(n)
const nLoads = (n: number) => tn(n, '{n} load', '{n} loads')
const statusLabel = (s: string) => { const l = STATUSES.find((x) => x.id === s)?.label; return l ? t(l) : s }

/** Horizontal bars: label, the bar sized to the largest value, the value. */
function Bars({ items }: { items: { key: string; label: ReactNode; sub?: ReactNode; value: number; text: string; onClick?: () => void }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value))
  if (!items.length) return <p className="kd-empty">{t('Nothing here for this period.')}</p>
  return (
    <div className="kd-bars">
      {items.map((i) => (
        <div key={i.key} className={`kd-bar ${i.onClick ? 'click' : ''}`} onClick={i.onClick}>
          <div className="kd-bar-label"><b>{i.label}</b>{i.sub && <small>{i.sub}</small>}</div>
          <div className="kd-bar-track"><i style={{ width: `${Math.max(2, (i.value / max) * 100)}%` }} /></div>
          <span className="kd-bar-val">{i.text}</span>
        </div>
      ))}
    </div>
  )
}

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="kd-sec">
      <div className="kd-sec-head"><h3>{title}</h3>{aside}</div>
      {children}
    </section>
  )
}

function group<K>(loads: Load[], key: (l: Load) => K) {
  const m = new Map<K, Load[]>()
  for (const l of loads) m.set(key(l), [...(m.get(key(l)) ?? []), l])
  return m
}
const sumGross = (ls: Load[]) => ls.reduce((s, l) => s + gross(l), 0)
const loadsRpm = (ls: Load[]) => {
  const withMi = ls.filter((l) => l.loadedMiles > 0)
  return rpm(sumGross(withMi), withMi.reduce((s, l) => s + l.loadedMiles, 0))
}

/**
 * Details behind a KPI tile, the way TMS dashboards drill down: gross by week, carrier and broker; RPM by truck,
 * carrier and lane; dispatch fees per carrier; dispatcher pay; unpaid loads by age with "Mark paid".
 */
export function KpiDrawer({ kind, rows, state, periodLabel, close, openLoad, markPaid, goStatements, markCarrierPaid }: Props) {
  const broker = isBroker(state)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [close])

  const carrierName = (id: number | null) => state.carriers.find((c) => c.id === id)?.name ?? t('No carrier')
  const truckName = (id: number | null) => {
    const tk = state.trucks.find((x) => x.id === id)
    return tk ? [tk.unit && `#${tk.unit}`, tk.driver].filter(Boolean).join(' · ') : t('No truck')
  }
  const open = (id: number) => { close(); openLoad(id) }
  const total = sumGross(rows)

  let title = ''
  let big = ''
  let sub = ''
  let body: ReactNode = null

  if (kind === 'gross') {
    title = t('Gross')
    big = usd(total)
    sub = t('{loads} · avg {avg} per load', { loads: nLoads(rows.length), avg: usd(rows.length ? round(total / rows.length) : 0) })
    const weeks = [...group(rows, (l) => weekStart(l.date))].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12)
    const carriers = [...group(rows, (l) => l.carrierId)].sort((a, b) => sumGross(b[1]) - sumGross(a[1]))
    const brokers = [...group(rows, (l) => l.broker.trim() || t('No broker'))].sort((a, b) => sumGross(b[1]) - sumGross(a[1])).slice(0, 10)
    body = (
      <>
        <Section title={t('By week')}>
          <Bars items={weeks.map(([w, ls]) => ({ key: w, label: `${shortDate(w)} – ${shortDate(addDays(w, 6))}`, sub: `${nLoads(ls.length)}`, value: sumGross(ls), text: usd(sumGross(ls)) }))} />
        </Section>
        <Section title={t('By carrier')}>
          <Bars items={carriers.map(([id, ls]) => ({
            key: String(id), label: carrierName(id), sub: `${nLoads(ls.length)} · ${total ? round((sumGross(ls) / total) * 100) : 0}%`, value: sumGross(ls), text: usd(sumGross(ls)),
          }))} />
        </Section>
        <Section title={t('Top brokers')}>
          <table className="kd-table">
            <thead><tr><th>{t('Broker')}</th><th className="r">{t('Loads')}</th><th className="r">RPM</th><th className="r">{t('Gross')}</th></tr></thead>
            <tbody>{brokers.map(([b, ls]) => <tr key={b}><td>{b}</td><td className="r">{ls.length}</td><td className="r">{fmtRpm(loadsRpm(ls))}</td><td className="r b">{usd(sumGross(ls))}</td></tr>)}</tbody>
          </table>
        </Section>
      </>
    )
  } else if (kind === 'rpm') {
    const withMi = rows.filter((l) => l.loadedMiles > 0)
    const loaded = withMi.reduce((s, l) => s + l.loadedMiles, 0)
    const empty = withMi.reduce((s, l) => s + l.emptyMiles, 0)
    title = t('Rate per mile')
    big = fmtRpm(loadsRpm(rows))
    sub = t('{loaded} loaded mi · all-in {rpm} with {empty} empty mi', { loaded: fmtMiles(loaded), rpm: fmtRpm(rpm(sumGross(withMi), loaded + empty)), empty: fmtMiles(empty) })
    const byTruck = [...group(withMi, (l) => l.truckId)].sort((a, b) => (loadsRpm(b[1]) ?? 0) - (loadsRpm(a[1]) ?? 0))
    const byCarrier = [...group(withMi, (l) => l.carrierId)].sort((a, b) => (loadsRpm(b[1]) ?? 0) - (loadsRpm(a[1]) ?? 0))
    const ranked = [...withMi].sort((a, b) => (rpm(gross(b), b.loadedMiles) ?? 0) - (rpm(gross(a), a.loadedMiles) ?? 0))
    const loadRow = (l: Load) => (
      <tr key={l.id} className="click" onClick={() => open(l.id)}>
        <td>{shortDate(l.date)}</td><td>{place(l.origin)} → {place(l.destination)}</td><td className="r">{fmtMiles(l.loadedMiles)}</td>
        <td className="r">{usd(gross(l))}</td><td className="r b">{fmtRpm(rpm(gross(l), l.loadedMiles))}</td>
      </tr>
    )
    body = (
      <>
        <div className="kd-stats">
          <div><span>{t('Loaded miles')}</span><b>{fmtMiles(loaded)}</b></div>
          <div><span>{t('Empty miles')}</span><b>{fmtMiles(empty)}</b></div>
          <div><span>{t('Deadhead')}</span><b>{loaded + empty ? round((empty / (loaded + empty)) * 100) : 0}%</b></div>
          <div><span>{t('No miles yet')}</span><b>{rows.length - withMi.length}</b></div>
        </div>
        <Section title={t('By truck')}>
          <Bars items={byTruck.map(([id, ls]) => ({ key: String(id), label: truckName(id), sub: t('{loads} · {miles} mi', { loads: nLoads(ls.length), miles: fmtMiles(ls.reduce((s, l) => s + l.loadedMiles, 0)) }), value: loadsRpm(ls) ?? 0, text: fmtRpm(loadsRpm(ls)) }))} />
        </Section>
        <Section title={t('By carrier')}>
          <Bars items={byCarrier.map(([id, ls]) => ({ key: String(id), label: carrierName(id), sub: `${nLoads(ls.length)}`, value: loadsRpm(ls) ?? 0, text: fmtRpm(loadsRpm(ls)) }))} />
        </Section>
        <Section title={t('Best-paying loads')}>
          <table className="kd-table"><thead><tr><th>{t('Date')}</th><th>{t('Lane')}</th><th className="r">{t('Miles')}</th><th className="r">{t('Gross')}</th><th className="r">RPM</th></tr></thead>
            <tbody>{ranked.slice(0, 5).map(loadRow)}</tbody></table>
        </Section>
        {ranked.length > 5 && (
          <Section title={t('Lowest-paying loads')}>
            <table className="kd-table"><thead><tr><th>{t('Date')}</th><th>{t('Lane')}</th><th className="r">{t('Miles')}</th><th className="r">{t('Gross')}</th><th className="r">RPM</th></tr></thead>
              <tbody>{ranked.slice(-5).reverse().map(loadRow)}</tbody></table>
          </Section>
        )}
      </>
    )
  } else if (kind === 'fees') {
    const perCarrier = state.carriers.map((c) => {
      const mine = rows.filter((l) => l.carrierId === c.id)
      const fee = [...group(mine, (l) => weekStart(l.date)).values()].reduce((s, ls) => s + carrierFee(c, ls), 0)
      return { c, loads: mine, gross: sumGross(mine), fee }
    }).filter((x) => x.loads.length).sort((a, b) => b.fee - a.fee)
    const totalFee = perCarrier.reduce((s, x) => s + x.fee, 0)
    const noFee = perCarrier.filter((x) => !x.c.fee)
    title = t('Dispatch fees')
    big = usd(round(totalFee))
    sub = tn(perCarrier.length, 'owed by {n} carrier for {gross} gross', 'owed by {n} carriers for {gross} gross', { gross: usd(sumGross(perCarrier.flatMap((x) => x.loads))) })
    body = (
      <>
        {noFee.length > 0 && <p className="kd-warn"><Icon name="lifebuoy" size={15} />{tn(noFee.length, '{names} has no fee set — set it in Carriers.', '{names} have no fee set — set it in Carriers.', { names: noFee.map((x) => x.c.name).join(', ') })}</p>}
        <Section title={t('By carrier')} aside={<button className="ghost kd-act" onClick={() => { close(); goStatements() }}>{t('Weekly statements →')}</button>}>
          <table className="kd-table">
            <thead><tr><th>{t('Carrier')}</th><th>{t('Fee')}</th><th className="r">{t('Loads')}</th><th className="r">{t('Gross')}</th><th className="r">{t('Fee due')}</th></tr></thead>
            <tbody>{perCarrier.map((x) => (
              <tr key={x.c.id}><td>{x.c.name}</td><td className={x.c.fee ? '' : 'bad'}>{x.c.fee ? feeLabel(x.c) : t('Not set')}</td><td className="r">{x.loads.length}</td>
                <td className="r">{usd(x.gross)}</td><td className="r b">{usd(Math.round(x.fee * 100) / 100)}</td></tr>
            ))}</tbody>
            <tfoot><tr><td colSpan={4}>{t('Total')}</td><td className="r b">{usd(Math.round(totalFee * 100) / 100)}</td></tr></tfoot>
          </table>
        </Section>
      </>
    )
  } else if (kind === 'pay') {
    const per = state.dispatchers.map((d) => {
      const mine = rows.filter((l) => l.dispatcherId === d.id)
      return { d, loads: mine, gross: sumGross(mine), pay: (mine.reduce((s, l) => s + payBase(l, broker), 0) * d.percent) / 100 }
    }).sort((a, b) => b.pay - a.pay)
    const unassigned = rows.filter((l) => l.dispatcherId == null)
    const totalPay = per.reduce((s, x) => s + x.pay, 0)
    title = broker ? t('Agent pay') : t('Dispatcher pay')
    big = usd(round(totalPay))
    const working = per.filter((x) => x.loads.length).length
    sub = broker
      ? tn(working, '{n} agent · by each one’s percent of margin', '{n} agents · by each one’s percent of margin')
      : tn(working, '{n} dispatcher · by each one’s percent of gross', '{n} dispatchers · by each one’s percent of gross')
    body = (
      <>
        {unassigned.length > 0 && <p className="kd-warn"><Icon name="lifebuoy" size={15} />{(broker ? t('{loads} ({sum}) have no agent — they are not in anyone’s pay.', { loads: nLoads(unassigned.length), sum: usd(sumGross(unassigned)) }) : t('{loads} ({sum}) have no dispatcher — they are not in anyone’s pay.', { loads: nLoads(unassigned.length), sum: usd(sumGross(unassigned)) }))}</p>}
        <Section title={broker ? t('By agent') : t('By dispatcher')}>
          <table className="kd-table">
            <thead><tr><th>{broker ? t('Agent') : t('Dispatcher')}</th><th className="r">{t('Percent')}</th><th className="r">{t('Loads')}</th><th className="r">{t('Gross')}</th><th className="r">{t('Pay')}</th></tr></thead>
            <tbody>{per.map((x) => (
              <tr key={x.d.id}><td>{x.d.name}</td><td className="r">{x.d.percent}%</td><td className="r">{x.loads.length}</td><td className="r">{usd(x.gross)}</td><td className="r b">{usd(Math.round(x.pay * 100) / 100)}</td></tr>
            ))}</tbody>
            <tfoot><tr><td colSpan={4}>{t('Total')}</td><td className="r b">{usd(Math.round(totalPay * 100) / 100)}</td></tr></tfoot>
          </table>
        </Section>
        <Section title={t('Pay by week')}>
          <Bars items={[...group(rows.filter((l) => l.dispatcherId != null), (l) => weekStart(l.date))].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 10).map(([w, ls]) => {
            const p = ls.reduce((s, l) => s + (payBase(l, broker) * (state.dispatchers.find((d) => d.id === l.dispatcherId)?.percent ?? 0)) / 100, 0)
            return { key: w, label: `${shortDate(w)} – ${shortDate(addDays(w, 6))}`, sub: `${nLoads(ls.length)}`, value: p, text: usd(round(p)) }
          })} />
        </Section>
      </>
    )
  } else if (kind === 'carriers') {
    // Brokerage boards: what is owed to carriers for loads they delivered (by delivery, the carrier sends its invoice).
    const owed = rows.filter((l) => (l.carrierPay ?? 0) > 0 && !l.carrierPaidOn && ['delivered', 'invoiced', 'paid'].includes(l.status))
      .sort((a, b) => a.date.localeCompare(b.date))
    const upcoming = rows.filter((l) => (l.carrierPay ?? 0) > 0 && !l.carrierPaidOn && (l.status === 'booked' || l.status === 'in_transit'))
    const noPay = rows.filter((l) => !(l.carrierPay && l.carrierPay > 0))
    const sum = (ls: Load[]) => ls.reduce((s, l) => s + (l.carrierPay ?? 0), 0)
    const carrierName = (id: number | null) => state.carriers.find((c) => c.id === id)?.name ?? t('No carrier')
    title = t('Owed to carriers')
    big = usd(round(sum(owed)))
    sub = tn(owed.length, '{n} load delivered, not paid to the carrier yet', '{n} loads delivered, not paid to the carrier yet')
    body = (
      <>
        {noPay.length > 0 && <p className="kd-warn"><Icon name="lifebuoy" size={15} />{tn(noPay.length, '{n} load has no carrier pay set — margin can’t be counted for it.', '{n} loads have no carrier pay set — margin can’t be counted for them.')}</p>}
        <div className="kd-aging">
          <div><span>{t('Delivered · to pay')}</span><b>{usd(round(sum(owed)))}</b><small>{nLoads(owed.length)}</small></div>
          <div><span>{t('Booked / in transit')}</span><b>{usd(round(sum(upcoming)))}</b><small>{nLoads(upcoming.length)}</small></div>
        </div>
        <Section title={t('To pay')}>
          {!owed.length ? <p className="kd-empty">{t('Nothing owed to carriers in this period.')}</p> : (
            <table className="kd-table">
              <thead><tr><th>{t('Load')}</th><th>{t('Carrier')}</th><th>{t('Status')}</th><th className="r">{t('Pay')}</th><th /></tr></thead>
              <tbody>{owed.map((l) => (
                <tr key={l.id} className="click" onClick={(e) => { if (!(e.target as HTMLElement).closest('button')) open(l.id) }}>
                  <td><b>{l.broker || t('No customer')}</b><small>{shortDate(l.date)}{l.pro ? ` · #${l.pro}` : ''}</small></td>
                  <td>{carrierName(l.carrierId)}</td>
                  <td>{statusLabel(l.status)}</td>
                  <td className="r b">{usd(l.carrierPay ?? 0)}</td>
                  <td className="r">{markCarrierPaid && <button className="kd-paid" onClick={() => markCarrierPaid([l])}>{t('Paid')}</button>}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </Section>
      </>
    )
  } else {
    const unpaid = rows.filter((l) => l.status !== 'paid')
    const notInvoiced = unpaid.filter((l) => !l.invoicedOn)
    const invoiced = unpaid.filter((l) => l.invoicedOn)
    const current = invoiced.filter((l) => overdueDays(l) === 0)
    const late30 = invoiced.filter((l) => overdueDays(l) > 0 && overdueDays(l) <= 30)
    const late60 = invoiced.filter((l) => overdueDays(l) > 30)
    title = t('Not paid yet')
    big = usd(sumGross(unpaid))
    sub = t('{loads} · net {days} from the invoice date', { loads: nLoads(unpaid.length), days: PAY_TERMS_DAYS })
    const buckets: [string, Load[], string][] = [
      [t('Not invoiced yet'), notInvoiced, ''], [t('Invoiced · on time'), current, 'ok'], [t('1–30 days late'), late30, 'warn'], [t('Over 30 days late'), late60, 'bad'],
    ]
    const sorted = [...unpaid].sort((a, b) => overdueDays(b) - overdueDays(a) || (a.invoicedOn ?? '9').localeCompare(b.invoicedOn ?? '9') || a.date.localeCompare(b.date))
    body = (
      <>
        <div className="kd-aging">
          {buckets.map(([label, ls, cls]) => (
            <div key={label} className={cls}><span>{label}</span><b>{usd(sumGross(ls))}</b><small>{nLoads(ls.length)}</small></div>
          ))}
        </div>
        <Section title={t('Unpaid loads')} aside={late30.length + late60.length > 0 ? <span className="kd-note">{t('{n} overdue', { n: late30.length + late60.length })}</span> : undefined}>
          {!sorted.length ? <p className="kd-empty">{t('Everything in this period is paid.')}</p> : (
            <table className="kd-table">
              <thead><tr><th>{t('Load')}</th><th>{t('Status')}</th><th>{t('Invoiced')}</th><th className="r">{t('Due')}</th><th className="r">{t('Amount')}</th><th /></tr></thead>
              <tbody>{sorted.map((l) => {
                const late = overdueDays(l)
                const due = l.invoicedOn ? addDays(l.invoicedOn, PAY_TERMS_DAYS) : null
                return (
                  <tr key={l.id} className="click" onClick={(e) => { if (!(e.target as HTMLElement).closest('button')) open(l.id) }}>
                    <td><b>{l.broker || t('No broker')}</b><small>{shortDate(l.date)}{l.pro ? ` · #${l.pro}` : ''}</small></td>
                    <td>{statusLabel(l.status)}</td>
                    <td>{l.invoicedOn ? shortDate(l.invoicedOn) : <span className="muted">—</span>}</td>
                    <td className={`r ${late ? 'bad' : ''}`}>{due ? (late ? t('{n}d late', { n: late }) : t('in {n}d', { n: daysBetween(today(), due) })) : '—'}</td>
                    <td className="r b">{usd(gross(l))}</td>
                    <td className="r"><button className="kd-paid" onClick={() => markPaid([l])}>{t('Mark paid')}</button></td>
                  </tr>
                )
              })}</tbody>
            </table>
          )}
        </Section>
      </>
    )
  }

  return (
    <div className="ld-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) close() }}>
      <aside className="ld kd" role="dialog" aria-label={t('{title} details', { title })}>
        <header className="ld-head kd-head">
          <div>
            <small>{periodLabel}</small>
            <h2>{title}</h2>
            <p className="kd-big">{big}</p>
            <p className="kd-sub">{sub}</p>
          </div>
          <button className="ld-x" aria-label={t('Close')} onClick={close}>×</button>
        </header>
        <div className="ld-body">{body}</div>
      </aside>
    </div>
  )
}

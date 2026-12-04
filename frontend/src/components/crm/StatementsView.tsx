import { useState } from 'react'
import { saveFile } from '../../lib/export'
import {
  addDays, carrierFee, codPart, extras, feeBaseOf, feeLabel, fmtMiles, fmtRpm, gross, PAY_LABEL, payOf, rpm, shortDate, shortDateEn, today, usd, weekStart,
  type CrmCarrier, type CrmState, type Load, type PayMethod,
} from '../../lib/crm'
import { track } from '../../lib/analytics'
import { t, tn } from '../../i18n'
import { buildXlsx } from '../../lib/xlsx'
import { Icon } from '../Icon'
import { place } from './LoadsTable'

type Pay = Exclude<PayMethod, ''>
interface Row { carrier: CrmCarrier; loads: Load[]; gross: number; miles: number; fee: number; base: number; byPay: [Pay, number][]; cod: number }

/** Gross of the week by how it is paid: factoring, QuickPay, direct, and COD (what the driver collected). */
function splitPay(c: CrmCarrier, loads: Load[]): { byPay: [Pay, number][]; cod: number } {
  const m = new Map<Pay, number>()
  let cod = 0
  for (const l of loads) {
    const p = payOf(l, c)
    const collected = codPart(l)
    cod += collected
    if (p !== 'cod') m.set(p, (m.get(p) ?? 0) + Math.max(0, gross(l) + l.lumper - collected))
  }
  if (cod > 0) m.set('cod', cod)
  return { byPay: (['factoring', 'quickpay', 'direct', 'cod'] as Pay[]).filter((p) => m.get(p)).map((p) => [p, m.get(p)!]), cod }
}
const payText = (r: Row) => r.byPay.map(([p, v]) => `${PAY_LABEL[p]} ${usd(Math.round(v))}`).join(' · ')

// The statement PDF and Excel file go to the carrier, so they stay in English whatever the app's language
// (like the statements and invoices the server sends).
const PAY_EN: Record<Pay, string> = { factoring: 'Factoring', quickpay: 'QuickPay', direct: 'Direct', cod: 'COD' }
const feeLabelEn = (c: CrmCarrier) =>
  !c.fee ? 'No fee set' : c.feeType === 'flat' ? `${usd(c.fee)} / week` : `${c.fee}% of ${c.feeBase === 'linehaul' ? 'linehaul' : 'gross'}`

/** A translated sentence with its {placeholders} filled in bold. */
const bold = (s: string, vars: Record<string, string>) =>
  s.split(/(\{\w+\})/).map((part, i) => { const k = /^\{(\w+)\}$/.exec(part)?.[1]; return k && k in vars ? <b key={i}>{vars[k]}</b> : part })

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * Weekly statements: what each carrier grossed Monday–Sunday and the dispatch fee it owes for that week
 * (percent of gross, or the flat weekly fee), printable as a PDF to send to the carrier.
 */
export function StatementsView({ state, toast }: { state: CrmState; toast: (m: string) => void }) {
  // Statements are usually made for the week that just ended.
  const [week, setWeek] = useState(() => addDays(weekStart(today()), -7))
  const end = addDays(week, 6)
  const thisWeek = weekStart(today())
  const truckById = new Map(state.trucks.map((t) => [t.id, t]))

  const rows: Row[] = state.carriers.flatMap((carrier) => {
    const loads = state.loads.filter((l) => l.carrierId === carrier.id && l.date >= week && l.date <= end).sort((a, b) => a.date.localeCompare(b.date))
    if (!loads.length) return []
    return [{
      carrier, loads, gross: loads.reduce((s, l) => s + gross(l), 0), miles: loads.reduce((s, l) => s + l.loadedMiles, 0), fee: carrierFee(carrier, loads),
      base: loads.reduce((s, l) => s + feeBaseOf(l, carrier), 0), ...splitPay(carrier, loads),
    }]
  })
  const unassigned = state.loads.filter((l) => l.carrierId == null && l.date >= week && l.date <= end).length
  const total = (k: 'gross' | 'miles' | 'fee') => rows.reduce((s, r) => s + r[k], 0)
  const label = week === thisWeek ? t('This week') : week === addDays(thisWeek, -7) ? t('Last week') : t('Week of')

  const truck = (l: Load) => {
    const t = l.truckId == null ? null : truckById.get(l.truckId)
    return t ? (t.unit ? `#${t.unit}` : t.driver) : ''
  }

  const print = (r: Row) => {
    track('statement_pdf', { loads: r.loads.length })
    const w = window.open('', '_blank')
    if (!w) return toast(t('Allow pop-ups for this site to print the statement'))
    const lumper = r.loads.reduce((s, l) => s + l.lumper, 0)
    const trips = r.loads.some((l) => l.trip)
    const body = r.loads.map((l) => {
      const p = payOf(l, r.carrier), c = codPart(l)
      const cars = l.vehicles?.length ? `<div class="muted">${l.vehicles.map((v) => esc([v.year, v.make, v.model].filter(Boolean).join(' ') || 'Vehicle')).join(', ')}</div>` : ''
      return `<tr>
      <td>${esc(shortDateEn(l.date))}</td>${trips ? `<td>${esc(l.trip ?? '')}</td>` : ''}<td>${esc(l.pro)}</td><td>${esc(l.broker)}</td>
      <td>${esc(place(l.origin))} → ${esc(place(l.destination))}${cars}</td><td>${esc(truck(l))}</td>
      <td class="n">${l.loadedMiles ? esc(fmtMiles(l.loadedMiles)) : ''}</td><td class="n">${esc(usd(l.rate))}</td>
      <td class="n">${extras(l) ? esc(usd(extras(l))) : ''}</td><td class="n b">${esc(usd(gross(l)))}</td>
      <td>${esc(PAY_EN[p])}${p !== 'cod' && c ? ` + COD ${esc(usd(c))}` : ''}</td></tr>`
    }).join('')
    const linehaulOnly = r.carrier.feeBase === 'linehaul'
    const feeLine = r.carrier.feeType === 'flat'
      ? `Flat weekly dispatch fee`
      : `Dispatch fee: ${r.carrier.fee}% of ${linehaulOnly ? 'linehaul' : 'gross'} ${esc(usd(r.base))}`
    const payLines = r.byPay.length > 1 || r.cod
      ? r.byPay.map(([p, v]) => `<div><span>${p === 'cod' ? 'Collected COD by the driver' : `Paid through ${esc(PAY_EN[p].toLowerCase())}${p === 'factoring' && r.carrier.factoring ? ` (${esc(r.carrier.factoring)})` : ''}`}</span><span>${esc(usd(Math.round(v * 100) / 100))}</span></div>`).join('')
      : ''
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Statement ${esc(r.carrier.name)} ${week}</title><style>
      body{font:12.5px/1.45 -apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;margin:32px} td .muted{font-size:11px}
      header{display:flex;justify-content:space-between;gap:24px;margin-bottom:22px}
      h1{font-size:20px;margin:0 0 4px} .muted{color:#64748b} .to b{font-size:14px}
      table{width:100%;border-collapse:collapse;margin-top:6px} th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #e2e8f0}
      th{font-size:10.5px;text-transform:uppercase;letter-spacing:.05em;color:#64748b;border-bottom:2px solid #0f172a}
      td.n,th.n{text-align:right;font-variant-numeric:tabular-nums} td.b{font-weight:700} tr{break-inside:avoid}
      .sum{margin-left:auto;width:340px;margin-top:18px} .sum div{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #e2e8f0}
      .sum .due{font-size:16px;font-weight:800;border-bottom:2px solid #0f172a} .note{margin-top:26px;font-size:11.5px;color:#64748b}
    </style></head><body>
      <header>
        <div><h1>Dispatch statement</h1><div class="muted">${esc(shortDateEn(week))} – ${esc(shortDateEn(end))}, ${week.slice(0, 4)}</div>
          <div class="muted">Prepared by ${esc(state.user.name)}${state.user.email && !state.user.email.endsWith('@leadhaul') ? ` · ${esc(state.user.email)}` : ''}</div></div>
        <div class="to"><div class="muted">To</div><b>${esc(r.carrier.name)}</b>
          <div class="muted">${[r.carrier.mc && `MC-${esc(r.carrier.mc.replace(/\D/g, ''))}`, r.carrier.dot && `USDOT ${esc(r.carrier.dot)}`].filter(Boolean).join(' · ')}</div>
          <div class="muted">${esc(r.carrier.email)}</div></div>
      </header>
      <table><thead><tr><th>Date</th>${trips ? '<th>Trip</th>' : ''}<th>Load #</th><th>Broker</th><th>Lane</th><th>Truck</th><th class="n">Miles</th><th class="n">Rate</th><th class="n">Accessorials</th><th class="n">Gross</th><th>Paid by</th></tr></thead>
      <tbody>${body}</tbody></table>
      <div class="sum">
        <div><span>${r.loads.length} loads · ${esc(fmtMiles(r.miles))} mi · ${esc(fmtRpm(rpm(r.gross, r.miles)))}/mi</span><b>${esc(usd(r.gross))}</b></div>
        ${payLines}
        <div><span>${feeLine}</span><b>${esc(usd(Math.round(r.fee * 100) / 100))}</b></div>
        <div class="due"><span>Amount due</span><span>${esc(usd(Math.round(r.fee * 100) / 100))}</span></div>
      </div>
      <p class="note">Gross = linehaul rate + detention, layover, TONU, other and named charges (winch, storage…).${linehaulOnly && r.carrier.feeType !== 'flat' ? ' The dispatch fee is counted on the linehaul rate only, without accessorials.' : ''}${r.cod ? ` COD amounts were collected by the driver at pickup or delivery; the fee applies to them too.` : ''}${lumper ? ` Lumper fees (${esc(usd(lumper))}) are reimbursements and are not part of gross.` : ''}
        ${r.carrier.factoring ? `Factoring: ${esc(r.carrier.factoring)}.` : ''}</p>
      <script>onload=()=>setTimeout(()=>print(),300)</script></body></html>`)
    w.document.close()
  }

  const excel = (r: Row) => {
    track('statement_excel', { loads: r.loads.length })
    const data: (string | number)[][] = r.loads.map((l) => [
      l.date, l.pro, l.broker, place(l.origin), place(l.destination), truck(l), l.loadedMiles || '', l.rate, extras(l) || '', gross(l),
      PAY_EN[payOf(l, r.carrier)], codPart(l) || '', l.trip ?? '',
    ])
    data.push([], ['', '', '', '', '', '', r.miles, '', 'Gross', r.gross], ['', '', '', '', '', '', '', '', feeLabelEn(r.carrier), Math.round(r.fee * 100) / 100])
    saveFile(buildXlsx('Statement', ['Date', 'Load #', 'Broker', 'Origin', 'Destination', 'Truck', 'Miles', 'Rate', 'Accessorials', 'Gross', 'Paid by', 'COD', 'Trip'], data),
      `statement_${r.carrier.name.replace(/\W+/g, '_')}_${week}.xlsx`)
  }

  return (
    <div className="lt">
      <div className="st-top">
        <div className="st-week">
          <button aria-label={t('Previous week')} onClick={() => setWeek(addDays(week, -7))}>‹</button>
          <div><small>{label}</small><b>{shortDate(week)} – {shortDate(end)}</b></div>
          <button aria-label={t('Next week')} disabled={week >= thisWeek} onClick={() => setWeek(addDays(week, 7))}>›</button>
        </div>
        <p>{bold(t('One statement per carrier for the week: loads, gross and the dispatch fee it owes you. Set each carrier’s fee in {where}.'), { where: t('Carriers') })}</p>
      </div>

      <div className="lt-kpis">
        <div><span>{t('Gross')}</span><b>{usd(total('gross'))}</b><small>{tn(rows.reduce((s, r) => s + r.loads.length, 0), '{n} load', '{n} loads')} · {tn(rows.length, '{n} carrier', '{n} carriers')}</small></div>
        <div><span>{t('Rate per mile')}</span><b>{fmtRpm(rpm(rows.reduce((s, r) => s + r.loads.filter((l) => l.loadedMiles).reduce((x, l) => x + gross(l), 0), 0), total('miles')))}</b><small>{t('{miles} loaded mi', { miles: fmtMiles(total('miles')) })}</small></div>
        <div><span>{t('Dispatch fees')}</span><b className="pos">{usd(Math.round(total('fee')))}</b><small>{t('owed to you for this week')}</small></div>
        <div><span>{t('Carriers without a fee')}</span><b>{rows.filter((r) => !r.carrier.fee).length}</b><small>{unassigned ? tn(unassigned, '{n} load has no carrier', '{n} loads have no carrier') : t('set it in Carriers')}</small></div>
      </div>

      <div className="lt-scroll">
        <table className="lt-table pv-table">
          <colgroup>
            <col /><col style={{ width: '13%' }} /><col style={{ width: '7%' }} /><col style={{ width: '9%' }} /><col style={{ width: '11%' }} />
            <col style={{ width: '8%' }} /><col style={{ width: '11%' }} /><col style={{ width: '12%' }} /><col style={{ width: 200 }} />
          </colgroup>
          <thead>
            <tr>
              <th>{t('Carrier')}</th><th>{t('Fee')}</th><th className="num">{t('Loads')}</th><th className="num">{t('Miles')}</th><th className="num">{t('Gross')}</th>
              <th className="num">RPM</th><th className="num">{t('Fee due')}</th><th>{t('Paid by')}</th><th />
            </tr>
          </thead>
          <tbody>
            {!rows.length && <tr className="lt-empty"><td colSpan={9}>{t('No loads with a carrier in this week. Use ‹ to look at earlier weeks.')}</td></tr>}
            {rows.map((r) => (
              <tr key={r.carrier.id} className="lt-row">
                <td className="pv-name st-name">{r.carrier.name}</td>
                <td className={r.carrier.fee ? 'st-fee' : 'st-fee missing'}>{r.carrier.fee ? feeLabel(r.carrier) : t('No fee set')}</td>
                <td className="num">{r.loads.length}</td>
                <td className="num">{fmtMiles(r.miles)}</td>
                <td className="num">{usd(r.gross)}</td>
                <td className="num">{fmtRpm(rpm(r.loads.filter((l) => l.loadedMiles).reduce((s, l) => s + gross(l), 0), r.miles))}</td>
                <td className="num strong st-due">{usd(Math.round(r.fee * 100) / 100)}</td>
                <td className="st-muted" title={payText(r)}>{r.byPay.length > 1 || r.cod ? payText(r) : r.byPay[0]?.[0] === 'factoring' ? r.carrier.factoring || t('Factoring') : r.byPay[0] ? PAY_LABEL[r.byPay[0][0]] : '—'}</td>
                <td className="st-act">
                  <button className="primary" onClick={() => print(r)}><Icon name="file" size={13} />{t('Statement PDF')}</button>
                  <button className="ghost" onClick={() => excel(r)} title={t('Download as Excel')}><Icon name="download" size={13} /></button>
                </td>
              </tr>
            ))}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={2}>{tn(rows.length, '{n} carrier', '{n} carriers')}</td>
                <td className="num">{rows.reduce((s, r) => s + r.loads.length, 0)}</td>
                <td className="num">{fmtMiles(total('miles'))}</td>
                <td className="num">{usd(total('gross'))}</td>
                <td className="num" />
                <td className="num wk-gross">{usd(Math.round(total('fee')))}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  )
}

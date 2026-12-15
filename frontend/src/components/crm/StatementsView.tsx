import { Fragment, useState } from 'react'
import { saveFile } from '../../lib/export'
import {
  addDays, carrierFee, codPart, crm, extras, feeBaseOf, feeLabel, fmtMiles, fmtRpm, gross, PAY_LABEL, payOf, rpm, shortDate, today, usd, weekStart,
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

/**
 * Carrier invoices: what each carrier grossed Monday–Sunday and the dispatch fee it owes for that week (percent of
 * gross, or the flat weekly fee). The dispatch fee invoice PDF is built on the server — the same file "Email to
 * carrier" sends — and a carrier without a fee gets it set right here.
 */
export function StatementsView({ state, toast, reload }: { state: CrmState; toast: (m: string) => void; reload?: () => unknown }) {
  const owner = state.me?.role !== 'dispatcher'
  const [mail, setMail] = useState<{ carrierId: number; to: string; busy?: boolean } | null>(null)
  const [feeEdit, setFeeEdit] = useState<{ carrierId: number; value: string } | null>(null)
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

  const openPdf = (r: Row) => {
    track('statement_pdf', { loads: r.loads.length })
    window.open(crm.dispatchInvoiceUrl(r.carrier.id, week), '_blank', 'noopener')
  }

  const send = async () => {
    if (!mail || mail.busy) return
    setMail({ ...mail, busy: true })
    try {
      const r = await crm.sendDispatchInvoice(mail.carrierId, week, mail.to.trim())
      track('statement_email', {})
      toast(t('Invoice {number} sent to {to}', { number: r.number, to: r.to }))
      setMail(null)
      void reload?.()
    } catch (e) {
      toast((e as Error).message)
      setMail((m) => (m ? { ...m, busy: false } : m))
    }
  }

  const saveFee = async (c: CrmCarrier) => {
    const fee = Number(feeEdit?.value.replace(',', '.'))
    if (!feeEdit || !(fee > 0 && fee <= 50)) return toast(t('Enter the percent, e.g. 8'))
    const { id, ...rest } = c
    try {
      await crm.updateCarrier(id, { ...rest, feeType: 'percent', fee })
      track('statement_fee_set', {})
      setFeeEdit(null)
      toast(t('Fee saved'))
      await reload?.()
    } catch (e) {
      toast((e as Error).message)
    }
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
        <p>{bold(t('One dispatch fee invoice per carrier for the week: its loads, gross and the fee it owes you. Download the PDF or email it to the carrier. Each carrier’s fee is set in {where}.'), { where: t('Carriers') })}</p>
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
            <col /><col style={{ width: '11%' }} /><col style={{ width: '7%' }} /><col style={{ width: '7%' }} /><col style={{ width: '9%' }} />
            <col style={{ width: '6%' }} /><col style={{ width: '8%' }} /><col style={{ width: '8%' }} /><col style={{ width: 250 }} />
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
              <Fragment key={r.carrier.id}>
              <tr className="lt-row">
                <td className="pv-name st-name">{r.carrier.name}</td>
                <td className={r.carrier.fee ? 'st-fee' : 'st-fee missing'}>
                  {r.carrier.fee ? feeLabel(r.carrier) : owner && feeEdit?.carrierId === r.carrier.id ? (
                    <form className="st-feeform" onSubmit={(e) => { e.preventDefault(); void saveFee(r.carrier) }}>
                      <input autoFocus inputMode="decimal" value={feeEdit.value} placeholder="8" aria-label={t('Percent of gross')}
                        onChange={(e) => setFeeEdit({ carrierId: r.carrier.id, value: e.target.value })} onKeyDown={(e) => e.key === 'Escape' && setFeeEdit(null)} />
                      <span>%</span><button className="primary">{t('Save')}</button>
                    </form>
                  ) : owner ? (
                    <button className="st-setfee" title={t('No fee set')} onClick={() => setFeeEdit({ carrierId: r.carrier.id, value: '' })}>+ {t('Set fee')}</button>
                  ) : t('No fee set')}
                </td>
                <td className="num">{r.loads.length}</td>
                <td className="num">{fmtMiles(r.miles)}</td>
                <td className="num">{usd(r.gross)}</td>
                <td className="num">{fmtRpm(rpm(r.loads.filter((l) => l.loadedMiles).reduce((s, l) => s + gross(l), 0), r.miles))}</td>
                <td className="num strong st-due">{usd(Math.round(r.fee * 100) / 100)}</td>
                <td className="st-muted" title={payText(r)}>{r.byPay.length > 1 || r.cod ? payText(r) : r.byPay[0]?.[0] === 'factoring' ? r.carrier.factoring || t('Factoring') : r.byPay[0] ? PAY_LABEL[r.byPay[0][0]] : '—'}</td>
                <td className="st-act">
                  {owner && <>
                    <button className="primary" disabled={!r.carrier.fee} title={r.carrier.fee ? undefined : t('Set the carrier’s fee first')}
                      onClick={() => setMail(mail?.carrierId === r.carrier.id ? null : { carrierId: r.carrier.id, to: r.carrier.email })}><Icon name="mail" size={13} />{t('Email to carrier')}</button>
                    <button className="ghost" disabled={!r.carrier.fee} onClick={() => openPdf(r)} title={t('Invoice PDF')}><Icon name="file" size={13} /></button>
                  </>}
                  <button className="ghost" onClick={() => excel(r)} title={t('Download as Excel')}><Icon name="download" size={13} /></button>
                </td>
              </tr>
              {mail?.carrierId === r.carrier.id && (
                <tr className="st-mailrow"><td colSpan={9}>
                  <form className="st-mail" onSubmit={(e) => { e.preventDefault(); void send() }}>
                    <label>{t('Carrier email')}<input type="email" required autoFocus value={mail.to} placeholder="billing@carrier.com"
                      onChange={(e) => setMail({ ...mail, to: e.target.value })} onKeyDown={(e) => e.key === 'Escape' && setMail(null)} /></label>
                    <button type="button" className="ghost" onClick={() => setMail(null)}>{t('Cancel')}</button>
                    <button className="primary" disabled={mail.busy}>{mail.busy ? t('Sending…') : t('Send invoice')}</button>
                    <small>{t('{carrier} gets the dispatch fee invoice PDF for {amount}. Replies come to your email.', { carrier: r.carrier.name, amount: usd(Math.round(r.fee * 100) / 100) })}</small>
                  </form>
                </td></tr>
              )}
              </Fragment>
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

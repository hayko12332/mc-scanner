import { useEffect, useState } from 'react'
import { TrackMap, hoursText } from '../components/crm/MapView'
import { place } from '../components/crm/LoadsTable'
import { crm, shortDate, type TrackingView } from '../lib/crm'
import { agoText, clockAt, compass, milesBetween, splitRoute, type LngLat } from '../lib/geo'
import { marked } from '../components/ui'
import { fmtNum, t } from '../i18n'

const STEPS = [['booked', t('Booked')], ['in_transit', t('In transit')], ['delivered', t('Delivered')]] as const
const bold = (s: string, k: number) => <b key={k}>{s}</b>

/**
 * The page a dispatcher sends to the broker (#/track/<token>): where the truck is on the lane and the load's status.
 * No rates, no money, nothing else of the board. Refreshes every minute.
 */
export function TrackPage({ token }: { token: string }) {
  const [v, setV] = useState<TrackingView | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let live = true
    const load = () => crm.track(token).then((x) => { if (live) { setV(x); setErr('') } }, (e: Error) => { if (live) setErr(e.message) })
    void load()
    const id = setInterval(load, 60_000)
    return () => { live = false; clearInterval(id) }
  }, [token])

  const step = v ? Math.max(0, STEPS.findIndex(([s]) => s === v.status)) : 0
  const done = v && ['delivered', 'invoiced', 'paid'].includes(v.status)
  const pos = v?.position && !done ? v.position : null
  const at: LngLat | null = pos ? [pos.lon, pos.lat] : null
  // Miles and hours left: along the road from where the truck is (plus the way back to the road if it is off it).
  const left = (() => {
    if (!at || !v?.lane || v.status !== 'in_transit') return null
    const s = splitRoute(v.lane.line, at)
    return { miles: Math.round(v.lane.miles * s.leftShare + s.offMiles * 1.2), hours: v.lane.hours * s.leftShare + (s.offMiles * 1.2) / 50 }
  })()
  const moving = pos?.speedMph != null ? pos.speedMph > 3 : null
  const trail = (v?.trail ?? []).map((p) => [p[0], p[1]] as LngLat)
  const toPickup = at && v?.lane && v.status === 'booked' ? Math.round(milesBetween(at, v.lane.a) * 1.2) : null

  return (
    <div className="work theme-light tk">
      <header className="tk-top">
        <a href="https://haulpanel.com" className="w-brand"><img src="/logo.svg" alt="" width="22" height="22" /><b>HaulPanel</b></a>
        <span>{t('Shipment tracking')}</span>
      </header>
      {err && !v && <p className="tk-msg">{err}</p>}
      {!v && !err && <p className="tk-msg">{t('Loading…')}</p>}
      {v && (
        <main className="tk-main">
          <section className="tk-card">
            <small>{v.company ? t('Hauled by {company}', { company: v.company }) : t('Shipment')}{v.pro ? ` · ${t('Load #{pro}', { pro: v.pro })}` : ''}</small>
            <h1>{place(v.origin) || '—'} <span>→</span> {place(v.destination) || '—'}</h1>
            <p className="tk-sub">{t('Pickup {date}', { date: shortDate(v.date) })}{v.miles || v.lane?.miles ? ` · ${fmtNum(v.miles || v.lane!.miles)} mi` : ''}{v.truck ? ` · ${t('Truck #{unit}', { unit: v.truck })}` : ''}</p>
            <ol className="tk-steps">
              {STEPS.map(([id, label], i) => <li key={id} className={done || i <= step ? 'on' : ''}><i>{done || i < step ? '✓' : i + 1}</i>{label}</li>)}
            </ol>
            <p className="tk-where">
              {done ? `✅ ${t('Delivered.')}`
                : pos ? <>
                    <span className={`tk-live ${moving ? 'on' : ''}`}>{moving
                      ? `${pos.speedMph ? t('Moving · {speed} mph', { speed: Math.round(pos.speedMph) }) : t('Moving')}${pos.heading != null ? ` ${compass(pos.heading)}` : ''}`
                      : moving === false ? t('Stopped') : t('Location')}</span>
                    {' '}{marked(t('updated *{ago}*', { ago: agoText(pos.at) }), bold)}{pos.live ? ` · ${t('live')}` : ''}
                    {left && <> · {marked(t('*{mi} mi* to delivery · ETA about *{eta}* (~{hours} driving)', {
                      mi: fmtNum(left.miles), eta: clockAt(Date.now() + left.hours * 3600_000), hours: hoursText(left.hours),
                    }), bold)}</>}
                    {toPickup != null && <> · {marked(t('about *{mi} mi* to pickup', { mi: fmtNum(toPickup) }), bold)}</>}
                  </>
                  : t('The truck’s location is not shared yet — this page updates by itself.')}
            </p>
          </section>
          <TrackMap lane={v.lane} trail={trail}
            truck={at ? { at, color: moving ? '#16a34a' : '#d97706', heading: pos?.heading ?? null, moving: !!moving, label: v.truck ? `#${v.truck}` : t('Truck') } : null} />
          <p className="tk-foot">{t('This page refreshes every minute.')} {marked(t('Powered by *HaulPanel* — the TMS for dispatch companies.'), (s, k) => <a key={k} href="https://haulpanel.com">{s}</a>)}</p>
        </main>
      )}
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { crm, shortDate, type DriverPageView } from '../lib/crm'
import { place } from '../components/crm/LoadsTable'
import { marked } from '../components/ui'
import { t } from '../i18n'

type Stage = 'pickup' | 'delivery'
interface Shot { name: string; stage: Stage; url: string; state: 'up' | 'done' | 'err'; error?: string }

/**
 * The page a driver opens from the link their dispatcher sent (#/upload/<token>) — no app, no login. It shows the
 * load on their truck and lets them send condition photos at pickup and at delivery straight to the load, where they
 * join the invoice / factoring packet.
 */
export function DriverUploadPage({ token }: { token: string }) {
  const [p, setP] = useState<DriverPageView | null>(null)
  const [err, setErr] = useState('')
  const [shots, setShots] = useState<Shot[]>([])
  const pickRef = useRef<HTMLInputElement>(null)
  const dropRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let live = true
    crm.driverPage(token).then((x) => { if (live) { setP(x); setErr('') } }, (e: Error) => { if (live) setErr(e.message) })
    return () => { live = false }
  }, [token])

  const send = async (stage: Stage, files: FileList | null) => {
    if (!files?.length) return
    for (const file of Array.from(files)) {
      const url = URL.createObjectURL(file)
      const shot: Shot = { name: file.name, stage, url, state: 'up' }
      setShots((s) => [shot, ...s])
      try {
        await crm.driverPhoto(token, stage, file)
        setShots((s) => s.map((x) => (x === shot ? { ...x, state: 'done' } : x)))
      } catch (e) {
        setShots((s) => s.map((x) => (x === shot ? { ...x, state: 'err', error: (e as Error).message } : x)))
      }
    }
  }

  const sent = (stage: Stage) => shots.filter((s) => s.stage === stage && s.state === 'done').length

  return (
    <div className="work theme-light du">
      <header className="tk-top">
        <a href="https://haulpanel.com" className="w-brand"><img src="/logo.svg" alt="" width="22" height="22" /><b>HaulPanel</b></a>
        <span>{t('Driver photos')}</span>
      </header>
      {err && !p && <p className="tk-msg">{err}</p>}
      {!p && !err && <p className="tk-msg">{t('Loading…')}</p>}
      {p && (
        <main className="du-main">
          <section className="du-card">
            <small>{p.company || t('Your dispatcher')}{p.unit ? ` · ${t('Truck #{unit}', { unit: p.unit })}` : ''}</small>
            {p.load ? (
              <>
                <h1>{place(p.load.origin) || '—'} <span>→</span> {place(p.load.destination) || '—'}</h1>
                <p className="du-sub">{t('Pickup {date}', { date: shortDate(p.load.date) })}{p.load.pro ? ` · ${t('Load #{pro}', { pro: p.load.pro })}` : ''}</p>
              </>
            ) : (
              <p className="du-none">{t('No load is on your truck yet. Your dispatcher will add it — then come back here to send photos.')}</p>
            )}
          </section>

          {p.load && (
            <section className="du-actions">
              <p className="du-hint">{t('Take clear photos of the vehicles — all sides and any existing damage. They attach to this load and go with the invoice.')}</p>
              <input ref={pickRef} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => { void send('pickup', e.target.files); e.target.value = '' }} />
              <input ref={dropRef} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => { void send('delivery', e.target.files); e.target.value = '' }} />
              <button className="btn primary big" onClick={() => pickRef.current?.click()}>📷 {t('Photos at pickup')}{sent('pickup') ? ` · ${t('sent: {n}', { n: sent('pickup') })}` : ''}</button>
              <button className="btn big" onClick={() => dropRef.current?.click()}>📷 {t('Photos at delivery')}{sent('delivery') ? ` · ${t('sent: {n}', { n: sent('delivery') })}` : ''}</button>
            </section>
          )}

          {shots.length > 0 && (
            <section className="du-shots">
              {shots.map((s, i) => (
                <div key={i} className={`du-shot ${s.state}`}>
                  <img src={s.url} alt="" />
                  <span className="du-tag">{s.stage === 'pickup' ? t('Pickup') : t('Delivery')}</span>
                  <span className="du-state">{s.state === 'up' ? t('Sending…') : s.state === 'done' ? `✓ ${t('Sent')}` : (s.error || t('Failed'))}</span>
                </div>
              ))}
            </section>
          )}
          <p className="tk-foot">{marked(t('Powered by *HaulPanel*.'), (s, k) => <a key={k} href="https://haulpanel.com">{s}</a>)} {t('Only your dispatcher sees these photos.')}</p>
        </main>
      )}
    </div>
  )
}

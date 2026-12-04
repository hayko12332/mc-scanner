import { useState } from 'react'
import { track } from '../../lib/analytics'
import { ImportCard } from './AiHome'
import { t } from '../../i18n'

// Right after sign-up, while the board is empty: move the dispatch office in the simple way. Drop whatever you have
// (spreadsheets, rate cons, carrier lists, screenshots of the old TMS) or a Google Sheet link, and the AI fills the
// board; you check a preview first. Platforms we can't connect yet are shown as coming, never as working buttons.

const PLATFORMS: { name: string; what: string; when: string }[] = [
  { name: 'Gmail / Outlook', what: t('Rate cons from your inbox become loads'), when: t('Soon') },
  { name: 'Truckstop', what: t('Search loads, post trucks, lane rates'), when: t('Soon') },
  { name: 'DAT', what: t('Search loads, post trucks, lane rates'), when: t('Soon') },
  { name: 'Samsara (ELD)', what: t('Live truck location and driver hours'), when: t('Works now · Integrations') },
  { name: 'Motive (ELD)', what: t('Live truck location and driver hours'), when: t('Soon') },
  { name: t('Any factoring company'), what: t('Invoice packet to your factor in one click'), when: t('Works now') },
  { name: 'QuickBooks', what: t('Invoices and payments'), when: t('Export works today') },
]

export function Onboarding({ firstName, done }: { firstName: string; done: (note: string) => void }) {
  const [started, setStarted] = useState<File[] | null>(null)
  return (
    <div className="ob">
      <header className="ob-top">
        <a href="#/" className="ob-brand"><img src="/logo.svg" alt="" width="24" height="24" /><b>HaulPanel</b></a>
        <span className="ob-step">{t('Step {n} of 2', { n: 2 })}</span>
        <button className="ob-skip" onClick={() => { track('onboarding_skip'); done('') }}>{t('Skip for now →')}</button>
      </header>
      <main className="ob-main">
        <div className="ob-head">
          <h1>{t('Bring your dispatch office in, {name}', { name: firstName })}</h1>
          <p>{t('Give the AI whatever you have — it fills your board: loads, carriers, trucks & drivers, dispatchers, broker emails. You check everything before it’s saved.')}</p>
        </div>
        <div className={`ob-grid ${started ? 'wide' : ''}`}>
          <section className="ob-files" aria-label={t('Your files')}>
            <div className="ob-k">{t('Your files — works now')}</div>
            {started ? (
              <ImportCard initial={started} close={() => setStarted(null)} done={(msg) => { track('onboarding_import'); done(msg) }} />
            ) : (
              <button className="ob-drop" onClick={() => setStarted([])} onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); setStarted([...e.dataTransfer.files]) }}>
                <span className="ob-ico" aria-hidden="true">⇪</span>
                <b>{t('Drop files or paste a Google Sheet link')}</b>
                <small>{t('Excel · CSV · Google Sheets · PDF · photos · screenshots')}</small>
                <span className="ob-eg">
                  <i>{t('Load log / settlement sheet')}</i><i>{t('Carrier & driver list')}</i><i>{t('Rate cons')}</i><i>{t('Export or screenshots of your old TMS')}</i>
                </span>
              </button>
            )}
          </section>
          <aside className="ob-plat" aria-label={t('Connect your platforms')}>
            <div className="ob-k">{t('Connect your platforms')}</div>
            {PLATFORMS.map((p) => (
              <div key={p.name} className="ob-p">
                <span><b>{p.name}</b><small>{p.what}</small></span>
                <em className={p.when === t('Soon') ? '' : 'ok'}>{p.when}</em>
              </div>
            ))}
            <p className="ob-muted">{t('We’re setting up these connections with each company. Until then, an export file from any of them works above.')}</p>
          </aside>
        </div>
      </main>
    </div>
  )
}

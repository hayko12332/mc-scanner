import { useState } from 'react'
import { Icon, type IconName } from '../Icon'
import { track } from '../../lib/analytics'
import { ImportCard } from './AiHome'
import { t } from '../../i18n'

// Right after sign-up, while the board is empty: one question — what to start with (like Notion's "How do you want
// to use it?") — so the first screen is the thing the person came for, not a wall of setup. Moving an office in
// (files → AI fills the board) is one of the ways, behind a link, not a required step.

export type StartChoice = 'leads' | 'loads' | 'lookup'

const PLATFORMS: { name: string; what: string; when: string }[] = [
  { name: 'Gmail / Outlook', what: t('Rate cons from your inbox become loads'), when: t('Soon') },
  { name: 'Truckstop', what: t('Search loads, post trucks, lane rates'), when: t('Soon') },
  { name: 'DAT', what: t('Search loads, post trucks, lane rates'), when: t('Soon') },
  { name: 'Samsara (ELD)', what: t('Live truck location and driver hours'), when: t('Works now · Integrations') },
  { name: 'Motive (ELD)', what: t('Live truck location and driver hours'), when: t('Soon') },
  { name: t('Any factoring company'), what: t('Invoice packet to your factor in one click'), when: t('Works now') },
  { name: 'QuickBooks', what: t('Invoices and payments'), when: t('Export works today') },
]

export function Onboarding({ firstName, broker, choose, done }: {
  firstName: string
  broker: boolean
  /** Picked where to start. */
  choose: (c: StartChoice) => void
  /** Skipped, or finished moving data in (with a note for a toast). */
  done: (note: string) => void
}) {
  const [files, setFiles] = useState(false)
  const choices: { id: StartChoice; icon: IconName; title: string; text: string }[] = [
    {
      id: 'leads', icon: 'zap',
      title: broker ? t('Find new carriers') : t('Find carriers to dispatch'),
      text: broker
        ? t('New MC leads: carriers that just got their authority, with phone and email.')
        : t('New MC leads: carriers that just got their authority, with phone and email — most have no dispatcher yet.'),
    },
    {
      id: 'loads', icon: 'file',
      title: t('Run my loads'),
      text: broker
        ? t('Loads, carriers, customer invoices and margin. Upload a rate con — AI makes the load.')
        : t('Loads, trucks, rate per mile, invoices to brokers and carrier statements. Upload a rate con — AI makes the load.'),
    },
    {
      id: 'lookup', icon: 'search',
      title: t('Check a company'),
      text: t('Any carrier or broker by MC or USDOT: authority, insurance, safety and contacts from FMCSA.'),
    },
  ]
  return (
    <div className="ob">
      <header className="ob-top">
        <a href="#/" className="ob-brand"><img src="/logo.svg" alt="" width="24" height="24" /><b>HaulPanel</b></a>
        <span className="ob-step">{t('Step {n} of 2', { n: 2 })}</span>
        <button className="ob-skip" onClick={() => { track('onboarding_skip', { screen: files ? 'files' : 'choose' }); done('') }}>{t('Skip for now →')}</button>
      </header>
      {files ? <MoveIn firstName={firstName} back={() => setFiles(false)} done={done} /> : (
        <main className="ob-main ob-choose">
          <div className="ob-head">
            <h1>{t('What do you want to do first, {name}?', { name: firstName })}</h1>
            <p>{t('Pick one to start — everything else is one click away in the menu.')}</p>
          </div>
          <div className="ob-choices">
            {choices.map((c) => (
              <button key={c.id} className="ob-choice" onClick={() => { track('start_choice', { choice: c.id }); choose(c.id) }}>
                <span className={`ob-choice-ico ${c.id}`}><Icon name={c.icon} size={22} /></span>
                <b>{c.title}</b>
                <small>{c.text}</small>
                <em>{t('Start →')}</em>
              </button>
            ))}
          </div>
          <button className="ob-more" onClick={() => { track('start_choice', { choice: 'files' }); setFiles(true) }}>
            {t('Have spreadsheets or another TMS? Move your data in →')}
          </button>
        </main>
      )}
    </div>
  )
}

/** Moving the office in: drop whatever you have and the AI fills the board (you check a preview first). */
function MoveIn({ firstName, back, done }: { firstName: string; back: () => void; done: (note: string) => void }) {
  const [started, setStarted] = useState<File[] | null>(null)
  return (
    <main className="ob-main">
      <button className="ob-back" onClick={back}>{t('← Back')}</button>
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
  )
}

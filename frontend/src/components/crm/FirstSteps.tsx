import { useEffect, useState } from 'react'
import { Icon } from '../Icon'
import { track } from '../../lib/analytics'
import { isBroker, type CrmState } from '../../lib/crm'
import { doneSteps, PROGRESS_EVENT } from '../../lib/progress'
import { t } from '../../i18n'

// "First steps" on the board's home for a new account: four things that show what HaulPanel gives, each ticked
// once done (like Linear's first issues), instead of an empty screen. Hidden when all are done or the person hides it.

export function FirstSteps({ state, onLeads, onLookup, onRateCon, onImport, onExample, onHide }: {
  state: CrmState
  onLeads: () => void
  onLookup: () => void
  /** Pick a rate con: AI reads it and makes the load. */
  onRateCon: () => void
  onImport: () => void
  onExample: () => void
  onHide: () => void
}) {
  const [done, setDone] = useState(doneSteps)
  useEffect(() => {
    const on = () => setDone(doneSteps())
    addEventListener(PROGRESS_EVENT, on)
    return () => removeEventListener(PROGRESS_EVENT, on)
  }, [])
  const broker = isBroker(state)
  const steps = [
    {
      id: 'leads', done: done.includes('leads'), icon: 'zap' as const,
      title: t('Get today’s new MC leads'),
      text: broker
        ? t('Carriers that just got their authority, with phone and email — new capacity to book.')
        : t('Carriers that just got their authority, with phone and email — most have no dispatcher yet.'),
      cta: t('Get leads'), go: onLeads,
    },
    {
      id: 'load', done: state.loads.length > 0, icon: 'file' as const,
      title: t('Add your first load'),
      text: t('Upload a rate con — AI reads it and makes the load: broker, lane, dates, rate.'),
      cta: t('Upload rate con'), go: onRateCon,
    },
    {
      id: 'lookup', done: done.includes('lookup'), icon: 'search' as const,
      title: broker ? t('Check a carrier by MC') : t('Check a broker or carrier by MC'),
      text: t('Authority, insurance, safety and contacts from FMCSA in seconds.'),
      cta: t('Check MC'), go: onLookup,
    },
    {
      id: 'data', done: state.carriers.length > 0 || state.trucks.length > 0, icon: 'database' as const,
      title: t('Move your data in'),
      text: t('Spreadsheets, carrier lists, your old TMS — AI fills the board, you check it before it’s saved.'),
      cta: t('Import'), go: onImport,
    },
  ]
  const count = steps.filter((s) => s.done).length
  if (count === steps.length) return null
  /** Only the next step to do is highlighted. */
  const next = steps.find((s) => !s.done)?.id
  return (
    <section className="fs" aria-label={t('First steps')}>
      <header className="fs-head">
        <div>
          <b>{t('First steps')}</b>
          <span className="fs-count">{t('{done} of {all} done', { done: count, all: steps.length })}</span>
        </div>
        <button type="button" className="fs-hide" onClick={() => { track('first_steps_hide', { done: count }); onHide() }}>{t('Hide')}</button>
      </header>
      <div className="fs-bar" aria-hidden="true"><i style={{ width: `${(count / steps.length) * 100}%` }} /></div>
      <ol className="fs-list">
        {steps.map((s) => (
          <li key={s.id} className={s.done ? 'done' : ''}>
            <span className="fs-ico">{s.done ? <Icon name="check" size={15} /> : <Icon name={s.icon} size={15} />}</span>
            <span className="fs-txt"><b>{s.title}</b><small>{s.text}</small></span>
            {!s.done && <button type="button" className={s.id === next ? 'primary' : 'ghost'} onClick={() => { track('first_step', { step: s.id }); s.go() }}>{s.cta}</button>}
          </li>
        ))}
      </ol>
      <button type="button" className="fs-example" onClick={onExample}>{t('See an example board with sample loads →')}</button>
    </section>
  )
}

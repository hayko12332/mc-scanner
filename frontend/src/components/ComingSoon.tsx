import { t } from '../i18n'

/** Banner under the tools pointing to the HaulPanel TMS. */
export function ComingSoon() {
  return (
    <aside className="coming-soon">
      <div>
        <span className="badge">{t('HaulPanel TMS · free beta')}</span>
        <h3>{t('Run your dispatch company from one panel')}</h3>
        <p>{t('Loads, trucks, rate per mile, carrier fees and weekly statements, invoices and payments. Bring your Google Sheet in one paste.')}</p>
      </div>
      <a className="btn big" href="#/crm?signup">{t('Start free')} →</a>
    </aside>
  )
}

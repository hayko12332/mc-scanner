import { useEffect } from 'react'
import { Icon } from './Icon'
import { track } from '../lib/analytics'
import { t } from '../i18n'

/** Which tool to open again after signing in from the dialog ('leads' or 'scan'); read by the board once signed in. */
export const AFTER_SIGN_IN_KEY = 'haulpanel.afterSignIn'
/** Set by the board after a sign-up from the New MC leads dialog: the leads tool loads them without another click. */
export const AUTO_LEADS_KEY = 'haulpanel.autoLeads'

const POINTS = {
  leads: [
    t('Carriers and freight brokers that just got their authority, with phone and email'),
    t('Today, yesterday, the last 7, 14 or 30 days — updated daily from FMCSA'),
    t('Export to Excel, Google Sheets, CSV or your phone contacts'),
  ],
  range: [
    t('Any MC range, carriers or freight brokers'),
    t('Only companies with a phone and email, each one re-checked live on SAFER'),
    t('Export to Excel, Google Sheets, CSV or your phone contacts'),
  ],
  lookup: [
    t('Find the company (or companies) behind an email address'),
    t('See its MC, USDOT, authority, insurance and the officers on file'),
    t('Spot other companies that share the same email — a common fraud sign'),
  ],
}

/**
 * Asks a visitor who is not signed in to create a free account when they start New MC leads or the MC scanner
 * (the tools themselves are open to look at). After signing in they come back to the same tool.
 */
export function SignUpDialog({ mode, onClose }: { mode: 'leads' | 'range' | 'lookup'; onClose: () => void }) {
  const leads = mode === 'leads'
  const email = mode === 'lookup'
  useEffect(() => {
    track('tool_gate', { tool: mode })
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [mode, onClose])
  const remember = (how: 'signup' | 'login') => () => {
    track('tool_gate_click', { tool: mode, how })
    try { sessionStorage.setItem(AFTER_SIGN_IN_KEY, email ? 'lookup' : leads ? 'leads' : 'scan') } catch { /* opens the board instead */ }
    // The tools stay mounted while the person signs up: without this the dialog would still be over the leads after.
    onClose()
  }
  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog gate-dialog" role="dialog" aria-modal="true" aria-labelledby="gate-title">
        <button className="dialog-close" aria-label={t('Close')} onClick={onClose}>×</button>
        <div className={`gate-icon ${leads ? 'leads' : ''}`}><Icon name={email ? 'search' : leads ? 'zap' : 'scan'} size={22} /></div>
        <h3 id="gate-title">{email ? t('Create a free account to search by email') : leads ? t('Create a free account to get the leads') : t('Create a free account to start scanning')}</h3>
        <p className="gate-sub">{email
          ? t('Searching a company by its email address is part of HaulPanel. Sign up once — it takes about a minute — and your search runs right where you left off.')
          : leads
            ? t('New MC leads is part of HaulPanel. Sign up once — it takes about a minute — and the list loads right where you left off.')
            : t('The MC scanner is part of HaulPanel. Sign up once — it takes about a minute — and the scan starts right where you left off.')}</p>
        <ul className="gate-points">
          {POINTS[mode].map((p) => <li key={p}><Icon name="check" size={16} />{p}</li>)}
          <li><Icon name="check" size={16} />{t('The same account is your free TMS: loads, carriers, rate cons and invoices')}</li>
        </ul>
        <div className="gate-actions">
          <a className="btn primary big" href="#/crm?signup" onClick={remember('signup')} data-track={`gate_signup_${mode}`}>{t('Create free account')}</a>
          <a className="btn big" href="#/crm?login" onClick={remember('login')} data-track={`gate_login_${mode}`}>{t('I have an account')}</a>
        </div>
        <p className="gate-note"><Icon name="shield" size={14} />{t('Free during beta · No credit card · Official FMCSA data')}</p>
      </div>
    </div>
  )
}

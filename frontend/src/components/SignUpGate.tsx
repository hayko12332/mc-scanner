import { useEffect } from 'react'
import { Icon } from './Icon'
import { track } from '../lib/analytics'

/** Which tool to open again after signing in from the dialog ('leads' or 'scan'); read by the board once signed in. */
export const AFTER_SIGN_IN_KEY = 'haulpanel.afterSignIn'

const POINTS = {
  leads: [
    'Carriers and freight brokers that just got their authority, with phone and email',
    'Today, yesterday, the last 7, 14 or 30 days — updated daily from FMCSA',
    'Export to Excel, Google Sheets, CSV or your phone contacts',
  ],
  range: [
    'Any MC range, carriers or freight brokers',
    'Only companies with a phone and email, each one re-checked live on SAFER',
    'Export to Excel, Google Sheets, CSV or your phone contacts',
  ],
  lookup: [
    'Find the company (or companies) behind an email address',
    'See its MC, USDOT, authority, insurance and the officers on file',
    'Spot other companies that share the same email — a common fraud sign',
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
  }
  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog gate-dialog" role="dialog" aria-modal="true" aria-labelledby="gate-title">
        <button className="dialog-close" aria-label="Close" onClick={onClose}>×</button>
        <div className={`gate-icon ${leads ? 'leads' : ''}`}><Icon name={email ? 'search' : leads ? 'zap' : 'scan'} size={22} /></div>
        <h3 id="gate-title">{email ? 'Create a free account to search by email' : leads ? 'Create a free account to get the leads' : 'Create a free account to start scanning'}</h3>
        <p className="gate-sub">{email ? 'Searching a company by its email address' : leads ? 'New MC leads' : 'The MC scanner'} is part of HaulPanel. Sign up once — it takes about a minute — and {email ? 'your search runs' : leads ? 'the list loads' : 'the scan starts'} right where you left off.</p>
        <ul className="gate-points">
          {POINTS[mode].map((t) => <li key={t}><Icon name="check" size={16} />{t}</li>)}
          <li><Icon name="check" size={16} />The same account is your free TMS: loads, carriers, rate cons and invoices</li>
        </ul>
        <div className="gate-actions">
          <a className="btn primary big" href="#/crm?signup" onClick={remember('signup')} data-track={`gate_signup_${mode}`}>Create free account</a>
          <a className="btn big" href="#/crm?login" onClick={remember('login')} data-track={`gate_login_${mode}`}>I have an account</a>
        </div>
        <p className="gate-note"><Icon name="shield" size={14} />Free during beta · No credit card · Official FMCSA data</p>
      </div>
    </div>
  )
}

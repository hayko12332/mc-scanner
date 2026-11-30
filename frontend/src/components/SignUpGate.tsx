import { Icon } from './Icon'
import { track } from '../lib/analytics'

/** Which tool to open again after signing in from the gate ('leads' or 'scan'); read by the board once signed in. */
export const AFTER_SIGN_IN_KEY = 'haulpanel.afterSignIn'

const POINTS = {
  leads: [
    'Carriers and freight brokers that just got their authority, with phone and email',
    'Granted today, yesterday, in the last 7 or 30 days — updated daily from FMCSA',
    'Export to Excel, Google Sheets, CSV or your phone contacts',
    'The same account is your free TMS: loads, carriers, rate cons and invoices',
  ],
  range: [
    'Walk any MC number range for authorized carriers or freight brokers',
    'Only companies with a phone and email, each one re-checked live on SAFER',
    'Export to Excel, Google Sheets, CSV or your phone contacts',
    'The same account is your free TMS: loads, carriers, rate cons and invoices',
  ],
}

/** Shown instead of New MC leads and the MC scanner to visitors who are not signed in. */
export function SignUpGate({ mode }: { mode: 'leads' | 'range' }) {
  const leads = mode === 'leads'
  const remember = (how: 'signup' | 'login') => () => {
    track('tool_gate_click', { tool: mode, how })
    try { sessionStorage.setItem(AFTER_SIGN_IN_KEY, leads ? 'leads' : 'scan') } catch { /* opens the board instead */ }
  }
  return (
    <div className={`panel scan-panel gate-panel ${leads ? 'leads-panel' : ''}`}>
      <div className="scan-head">
        <div className={`tile-icon ${leads ? 'leads-icon' : ''}`}><Icon name={leads ? 'zap' : 'scan'} /></div>
        <div className="scan-title">
          <h2>{leads ? 'New MC leads' : 'MC range scanner'}</h2>
          <p>Create a free account to {leads ? 'get new MC leads' : 'use the MC scanner'}. It takes about a minute.</p>
        </div>
      </div>
      <ul className="gate-points">
        {POINTS[mode].map((t) => <li key={t}><Icon name="check" size={16} />{t}</li>)}
      </ul>
      <div className="gate-actions">
        <a className="btn primary big" href="#/crm?signup" onClick={remember('signup')} data-track={`gate_signup_${mode}`}>Create free account</a>
        <a className="btn big" href="#/crm?login" onClick={remember('login')} data-track={`gate_login_${mode}`}>Log in</a>
      </div>
      <p className="note">Free during beta · No credit card</p>
    </div>
  )
}

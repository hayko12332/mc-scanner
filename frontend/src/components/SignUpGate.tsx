import { useEffect, useRef, useState } from 'react'
import { Icon, type IconName } from './Icon'
import { track } from '../lib/analytics'
import { crm } from '../lib/crm'
import { inTelegram, loadGsi } from '../lib/gsi'
import { HTML_LANG, LANG, t } from '../i18n'

/** Which tool to open again after signing in from the dialog ('leads', 'lookup' or 'scan'); read by the board. */
export const AFTER_SIGN_IN_KEY = 'haulpanel.afterSignIn'
/** Set by the board after a sign-up from the New MC leads dialog: the leads tool loads them without another click. */
export const AUTO_LEADS_KEY = 'haulpanel.autoLeads'

type Mode = 'leads' | 'range' | 'lookup'

const POINTS: Record<Mode, string[]> = {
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

const ICON: Record<Mode, IconName> = { leads: 'zap', range: 'scan', lookup: 'search' }

/**
 * Asks a visitor who is not signed in to create a free account when they start New MC leads, the MC scanner or a
 * lookup by email (the tools themselves are open to look at). Two halves: what they get, and the sign-up itself —
 * Google right here (one click, no page change), or email on the sign-up page. After signing in they come back to
 * the same tool, and New MC leads start loading by themselves.
 */
export function SignUpDialog({ mode, onClose }: { mode: Mode; onClose: () => void }) {
  const leads = mode === 'leads'
  const email = mode === 'lookup'
  const tool = email ? 'lookup' : leads ? 'leads' : 'scan'
  const google = useRef<HTMLDivElement>(null)
  const [googleOn, setGoogleOn] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    track('tool_gate', { tool: mode })
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [mode, onClose])

  /** Remembers the tool to come back to after signing in. */
  const remember = (how: 'signup' | 'login' | 'google') => {
    track('tool_gate_click', { tool: mode, how })
    try { sessionStorage.setItem(AFTER_SIGN_IN_KEY, tool) } catch { /* opens the board instead */ }
  }
  // The tools stay mounted while the person signs up: without closing, the dialog would still be over the leads after.
  const leave = (how: 'signup' | 'login') => () => { remember(how); onClose() }

  // "Continue with Google" right in the dialog: signed in → the board (company step for a new account) → back here.
  useEffect(() => {
    if (inTelegram()) return
    let live = true
    crm.config().then((c) => {
      if (!live || !c.googleClientId || !google.current) return
      return loadGsi().then((g) => {
        if (!live || !google.current) return
        g.initialize({
          client_id: c.googleClientId,
          callback: ({ credential }) => {
            remember('google')
            crm.google(credential).then((r) => {
              if (r.created) track('crm_google_signup', { email_domain: r.user.email.split('@')[1] ?? '', from: mode })
              track('crm_sign_in', { email_domain: r.user.email.split('@')[1] ?? '' })
              onClose()
              location.hash = '#/crm'
            }, (e: Error) => setError(e.message))
          },
        })
        g.renderButton(google.current, { theme: 'filled_blue', size: 'large', shape: 'pill', text: 'continue_with', width: 300, locale: HTML_LANG[LANG] })
        setGoogleOn(true)
      })
    }).catch(() => { /* no Google: the email buttons are there */ })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="dialog-backdrop gate-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`gate gate-${mode}`} role="dialog" aria-modal="true" aria-labelledby="gate-title">
        <button className="gate-x" aria-label={t('Close')} onClick={onClose}>×</button>

        <section className="gate-why">
          <span className="gate-badge"><Icon name={ICON[mode]} size={18} /></span>
          <h3 id="gate-title">{email ? t('Create a free account to search by email') : leads ? t('Create a free account to get the leads') : t('Create a free account to start scanning')}</h3>
          <ul className="gate-points">
            {POINTS[mode].map((p) => <li key={p}><Icon name="check" size={15} />{p}</li>)}
            <li><Icon name="check" size={15} />{t('The same account is your free TMS: loads, carriers, rate cons and invoices')}</li>
          </ul>
          <p className="gate-trust"><Icon name="shield" size={14} />{t('Free during beta · No credit card · Official FMCSA data')}</p>
        </section>

        <section className="gate-act">
          <b className="gate-act-h">{t('Takes about a minute')}</b>
          <p className="gate-act-sub">{email
            ? t('Your search runs right where you left off.')
            : leads ? t('The list loads right where you left off.') : t('The scan starts right where you left off.')}</p>
          <div ref={google} className={`gate-google ${googleOn ? 'on' : ''}`} />
          {googleOn && <div className="gate-or"><span>{t('or')}</span></div>}
          <a className={`gate-btn ${googleOn ? 'alt' : 'primary'}`} href="#/crm?signup" onClick={leave('signup')} data-track={`gate_signup_${mode}`}>
            <Icon name="mail" size={16} />{t('Sign up with email')}
          </a>
          {error && <p className="gate-err" role="alert">{error}</p>}
          <p className="gate-login">{t('Already have an account?')} <a href="#/crm?login" onClick={leave('login')} data-track={`gate_login_${mode}`}>{t('Log in')}</a></p>
        </section>
      </div>
    </div>
  )
}

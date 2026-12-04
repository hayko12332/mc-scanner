import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { api } from '../../api'
import {
  crm, type AuthResult, type Company, type CrmConfig, type CrmUser, type SignUpInput,
} from '../../lib/crm'
import { track } from '../../lib/analytics'
import { formatPhone } from '../../lib/format'
import { Icon, type IconName } from '../Icon'
import { HTML_LANG, LANG, t } from '../../i18n'
import { LangSwitch } from '../../i18n/LangSwitch'

interface GoogleId {
  initialize(o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string }): void
  renderButton(el: HTMLElement, o: Record<string, unknown>): void
}
declare global {
  interface Window { google?: { accounts: { id: GoogleId } } }
}

const GSI = `https://accounts.google.com/gsi/client?hl=${HTML_LANG[LANG]}`

function loadGsi(): Promise<GoogleId> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id)
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = GSI
    s.async = true
    s.onload = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error(t('Google sign-in did not load'))))
    s.onerror = () => reject(new Error(t('Google sign-in did not load')))
    document.head.appendChild(s)
  })
}

/** A translated sentence with parts (links, bold text) put in its {placeholders}. */
function rich(text: string, parts: Record<string, ReactNode>): ReactNode[] {
  return text.split(/\{(\w+)\}/).map((x, i) => (i % 2 ? <span key={i}>{parts[x] ?? `{${x}}`}</span> : x))
}

type Screen = 'signup' | 'login' | 'verify' | 'forgot' | 'reset'

/** A labelled input with the error-friendly defaults every auth form needs. */
function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="au-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}

function PasswordInput({ value, onChange, autoComplete }: { value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="au-pass">
      <input type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} required minLength={8} />
      <button type="button" onClick={() => setShow(!show)} aria-label={show ? t('Hide password') : t('Show password')}>{show ? t('Hide') : t('Show')}</button>
    </div>
  )
}

/** MC/USDOT lookup that fills the company name and phone from FMCSA. */
function useFmcsaFill(set: (patch: { company: string; dot: string; mc: string; phone: string }) => void) {
  const [note, setNote] = useState('')
  const fill = async (number: string) => {
    const n = number.replace(/\D/g, '')
    if (!n) return setNote(t('Enter your MC or USDOT number'))
    setNote(t('Looking it up on FMCSA…'))
    try {
      let r = await api.lookup(n, 'mc')
      if (!r.profiles[0]) r = await api.lookup(n, 'dot')
      const c = r.profiles[0]
      if (!c) return setNote(t('Not found on FMCSA — type your company name'))
      set({ company: c.legalName, dot: c.dot, mc: c.mc ? String(c.mc) : '', phone: formatPhone(c.phone || c.cellPhone) })
      setNote(t('Found on FMCSA: {name}', { name: c.legalName }))
    } catch (e) {
      setNote((e as Error).message)
    }
  }
  return { note, fill }
}

/** "Is this your company?" on a public company page links to #/crm?signup&mine=<MC>[&as=broker]; kept until the company is set up. */
const OWN_KEY = 'haulpanel.ownCompany'
type OwnCompany = { mc: string; broker: boolean }
function ownCompany(): OwnCompany | null {
  try {
    const p = new URLSearchParams(location.hash.split('?')[1] ?? '')
    const mc = (p.get('mine') ?? '').replace(/\D/g, '').slice(0, 10)
    if (mc) sessionStorage.setItem(OWN_KEY, JSON.stringify({ mc, broker: p.get('as') === 'broker' }))
    const v = JSON.parse(sessionStorage.getItem(OWN_KEY) ?? 'null') as OwnCompany | null
    return v && /^\d+$/.test(v.mc) ? v : null
  } catch { return null }
}
const forgetOwnCompany = () => { try { sessionStorage.removeItem(OWN_KEY) } catch { /* gone with the tab */ } }

const SIDE_POINTS: [IconName, string, string][] = [
  ['spark', t('An AI assistant that does the work'), t('Rate cons become loads, BOLs and PODs find their loads, invoices are ready to send.')],
  ['users', t('For dispatchers and freight brokers'), t('Dispatch fees and statements, or customers, carrier pay and margin.')],
  ['search', t('Check any MC before you book'), t('FMCSA authority, insurance and fraud signals, plus new MC leads every day.')],
]

/**
 * Account pages, laid out like the sign-up pages of professional SaaS products: the form on a clean white side,
 * the product itself on a light side — a real screenshot of the board, the AI at work, and what you get.
 */
function AuthLayout({ top, children, foot }: { top?: ReactNode; children: ReactNode; foot?: ReactNode }) {
  return (
    <div className="au3">
      <section className="au3-main">
        <header className="au3-top">
          <a href="#/" className="au3-logo"><img src="/logo.svg" alt="" width="28" height="28" /><b>HaulPanel</b></a>
          <span className="au3-top-r" style={{ display: 'inline-flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>{top}<LangSwitch /></span>
        </header>
        <div className="au3-form">{children}</div>
        <footer className="au3-foot">
          {foot}
          <span>© {new Date().getFullYear()} HaulPanel · <a href="/terms.html" target="_blank" rel="noopener">{t('Terms')}</a> · <a href="/privacy.html" target="_blank" rel="noopener">{t('Privacy')}</a> · <a href="mailto:support@haulpanel.com">support@haulpanel.com</a></span>
        </footer>
      </section>
      <aside className="au3-side" aria-hidden="true">
        <div className="au3-side-in">
          <span className="au3-kicker"><Icon name="spark" size={13} />{t('AI TMS for dispatchers & freight brokers')}</span>
          <h2>{t('The TMS that does the paperwork for you')}</h2>
          <div className="au3-stage">
            <div className="au3-frame">
              <div className="au3-bar"><i /><i /><i /><span>haulpanel.com</span></div>
              <img src="/auth-board.jpg" alt="" width="1600" height="941" />
            </div>
            <div className="au3-ai">
              <div className="au3-ai-h"><em>✦</em>HaulPanel AI</div>
              <div className="au3-ai-q">{t('Invoice everything delivered this week')}</div>
              <p><b>{t('3 invoices ready — $6,450.')}</b> {t('Rate cons and PODs attached.')}</p>
              <div className="au3-ai-row"><span><b>Coyote Logistics · $2,450</b><small>Dallas, TX → Atlanta, GA</small></span><i>{t('Send')}</i></div>
            </div>
          </div>
          <ul className="au3-points">
            {SIDE_POINTS.map(([icon, title, text]) => (
              <li key={title}><span><Icon name={icon} size={16} /></span><div><b>{title}</b><small>{text}</small></div></li>
            ))}
          </ul>
          <p className="au3-trust"><Icon name="shield" size={14} />{t('Free during beta · No credit card · Your data stays private to your company')}</p>
        </div>
      </aside>
    </div>
  )
}

/**
 * Sign-up and log-in, the way TMSs do it: create an account for your dispatch company (name, company, MC filled
 * from FMCSA, password), confirm the email with a 6-digit code; log in with email and password or Google;
 * "Forgot password?" emails a reset code. HaulPanel serves dispatch companies for now.
 */
/** Sign-up asks what the business is: a dispatch service (loads from brokers for its carriers) or a freight broker. */
function BusinessType({ value, onChange }: { value: string; onChange: (t: 'dispatch' | 'broker') => void }) {
  const opts = [
    ['dispatch', t('Dispatch service'), t('I dispatch trucks for carriers — loads from brokers, a fee from carriers')],
    ['broker', t('Freight broker'), t('I broker loads — customers pay me, I pay carriers')],
  ] as const
  return (
    <div className="au-types two" role="radiogroup" aria-label={t('Your business')}>
      {opts.map(([id, title, sub]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} className={value === id ? 'on' : ''} onClick={() => onChange(id)}>
          <b>{title}</b><small>{sub}</small>
        </button>
      ))}
    </div>
  )
}

export interface InviteInfo { token: string; email: string; company: string; dispatcher: string }

export function SignIn({ config, onSignedIn, onDemo, initial = 'signup', invite }: {
  config: CrmConfig; onSignedIn: (u: CrmUser) => void; onDemo: () => void; initial?: 'signup' | 'login'
  /** Opened from an invite link: one step (no company of their own), email fixed to the invited one. */
  invite?: InviteInfo
}) {
  const [screen, setScreen] = useState<Screen>(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [email, setEmail] = useState(invite?.email ?? '')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [own] = useState(() => (invite ? null : ownCompany()))
  const [v, setV] = useState<SignUpInput>({ name: '', email: invite?.email ?? '', password: '', company: '', companyType: own?.broker ? 'broker' : 'dispatch', mc: '', dot: '', phone: '', fleetSize: '' })
  const [mcDot, setMcDot] = useState(own?.mc ?? '')
  /** Sign-up in two short steps: you, then your company. */
  const [step, setStep] = useState<1 | 2>(1)
  const { note, fill } = useFmcsaFill((p) => setV((x) => ({ ...x, ...p, phone: x.phone || p.phone })))
  const google = useRef<HTMLDivElement>(null)
  const inTelegram = document.documentElement.classList.contains('in-telegram')
  const emailAuth = config.emailAuth !== false

  // Their own company from its public page: fill it in from FMCSA when the company step opens.
  useEffect(() => { if (step === 2 && own && !v.company) void fill(own.mc) }, [step]) // eslint-disable-line react-hooks/exhaustive-deps
  const go = (s: Screen) => { setScreen(s); setError(''); setInfo(''); setCode(''); setStep(1) }
  // Funnel: which account screen people reach (sign-up, log-in, code, reset).
  /** Came from "Watch this carrier" on a public company page (#/crm?signup&watch=<MC>). */
  const watchMc = (new URLSearchParams(location.hash.split('?')[1] ?? '').get('watch') ?? '').replace(/\D/g, '').slice(0, 10)
  useEffect(() => { track('auth_view', { screen: screen === 'signup' && step === 2 ? 'signup_company' : screen }) }, [screen, step])

  useEffect(() => {
    if (!config.googleClientId || inTelegram || !google.current || (screen !== 'signup' && screen !== 'login') || step !== 1) return
    let live = true
    loadGsi().then((g) => {
      if (!live || !google.current) return
      g.initialize({
        client_id: config.googleClientId,
        callback: ({ credential }) => crm.google(credential).then((r) => { if (r.created) track('crm_google_signup', { email_domain: r.user.email.split('@')[1] ?? '' }); onSignedIn(r.user) }, (e: Error) => setError(e.message)),
      })
      g.renderButton(google.current, {
        theme: 'outline', size: 'large', shape: 'rectangular', text: screen === 'signup' ? 'signup_with' : 'continue_with', width: 400, locale: HTML_LANG[LANG],
      })
    }, (e: Error) => setError(e.message))
    return () => { live = false }
  }, [config.googleClientId, inTelegram, onSignedIn, screen, step])

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError((e as Error).message)
      track('auth_error', { screen, error: (e as Error).message.slice(0, 90) })
    } finally {
      setBusy(false)
    }
  }
  const after = (r: AuthResult) => {
    if (r.user) return onSignedIn(r.user)
    if (screen === 'signup') { track('crm_signup', { company: v.company.slice(0, 60), mc: (v.mc || mcDot).replace(/\D/g, '').slice(0, 10), ...(own ? { own: true } : {}) }); forgetOwnCompany() }
    setEmail(r.email)
    go('verify')
    setInfo(t('We sent a 6-digit code to {email}', { email: r.email }))
  }

  const signUp = (e: FormEvent) => {
    e.preventDefault()
    if (invite) return void run(async () => after(await crm.signUp({ ...v, email: invite.email, invite: invite.token })))
    if (step === 1) { setStep(2); setError(''); return }
    const typed = mcDot.replace(/\D/g, '')
    void run(async () => after(await crm.signUp({ ...v, companyType: v.companyType || 'dispatch', mc: v.mc || (v.dot === typed ? '' : typed) })))
  }
  const logIn = (e: FormEvent) => { e.preventDefault(); void run(async () => after(await crm.login(email, password))) }
  const verify = (e: FormEvent) => { e.preventDefault(); void run(async () => { const r = await crm.verify(email, code); track('crm_verified'); onSignedIn(r.user) }) }
  const forgot = (e: FormEvent) => {
    e.preventDefault()
    void run(async () => { await crm.forgot(email); track('password_forgot'); go('reset'); setInfo(t('If {email} has an account, a reset code is on its way.', { email })) })
  }
  const reset = (e: FormEvent) => { e.preventDefault(); void run(async () => { const r = await crm.reset(email, code, password); track('password_reset'); onSignedIn(r.user) }) }
  const resend = (purpose: 'verify' | 'reset') => void run(async () => { await crm.resend(email, purpose); setInfo(t('A new code is on its way to {email}', { email })) })

  const googleBlock = config.googleClientId && !inTelegram ? (
    <>
      <div ref={google} className="au-google" />
      {emailAuth && <div className="au-or"><span>{t('or')}</span></div>}
    </>
  ) : null
  const codeInput = (
    <Field label={t('6-digit code')}>
      <input className="au-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••" required pattern="\d{6}"
        value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} autoFocus />
    </Field>
  )

  let body: ReactNode
  if (screen === 'signup') {
    body = (
      <>
        {!invite && <div className="au3-steps" aria-label={t('Step {n} of 2', { n: step })}>
          <span className={step === 1 ? 'on' : 'done'}><i>{step === 1 ? 1 : <Icon name="check" size={12} />}</i>{t('Your account')}</span>
          <em />
          <span className={step === 2 ? 'on' : ''}><i>2</i>{t('Your company')}</span>
        </div>}
        <h2>{invite ? (invite.company ? t('Join {company}', { company: invite.company }) : t('Join your team')) : step === 1 ? t('Create your free account') : t('Tell us about your company')}</h2>
        <p className="au-sub">{invite ? `${invite.company
            ? (invite.dispatcher ? t('You were invited to {company}’s dispatch board as {dispatcher}.', { ...invite }) : t('You were invited to {company}’s dispatch board.', { ...invite }))
            : (invite.dispatcher ? t('You were invited to a dispatch board as {dispatcher}.', { ...invite }) : t('You were invited to a dispatch board.'))} ${t('Create your account with {email} to start — you’ll see your own loads, documents and pay.', { ...invite })}` : step === 1
          ? (own ? (own.broker ? t('Set up HaulPanel for MC {mc}: your customers, carriers, rate cons and margin in one place. Free, no credit card.', { mc: own.mc }) : t('Set up HaulPanel for MC {mc}: your loads, rate cons and invoices to brokers in one place, and we watch your authority and insurance. Free, no credit card.', { mc: own.mc }))
            : watchMc ? t('Sign up and MC {mc} goes on your board: HaulPanel re-checks its authority and insurance every day and emails you if anything changes. Free, no credit card.', { mc: watchMc }) : t('Set up your board in a few minutes. Free during beta, no credit card.'))
          : t('What your business does, then your MC number — we fill in the rest from FMCSA.')}</p>
        {step === 1 && googleBlock}
        {emailAuth ? (
          <form onSubmit={signUp} className="au-form">
            {step === 1 ? (
              <>
                <Field label={t('Full name')}><input required autoComplete="name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} autoFocus placeholder={t('John Smith')} /></Field>
                <Field label={t('Work email')}><input type="email" required autoComplete="email" value={v.email} readOnly={!!invite} onChange={(e) => setV({ ...v, email: e.target.value })} placeholder="you@company.com" /></Field>
                <Field label={t('Password')} hint={t('At least 8 characters')}><PasswordInput value={v.password} onChange={(x) => setV({ ...v, password: x })} autoComplete="new-password" /></Field>
                <button className="primary au-submit">{invite ? t('Create account & join') : t('Continue')}<Icon name="arrow" size={15} /></button>
              </>
            ) : (
              <>
                <BusinessType value={v.companyType} onChange={(t) => setV({ ...v, companyType: t })} />
                <Field label={t('MC number')} hint={note || t('Optional — company name and phone fill in from FMCSA')}>
                  <div className="au-inline">
                    <input inputMode="numeric" value={mcDot} onChange={(e) => setMcDot(e.target.value)} placeholder={t('e.g. 1234567')} autoFocus
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void fill(mcDot) } }} />
                    <button type="button" className="ghost" onClick={() => { track('mc_fill'); void fill(mcDot) }}>{t('Find')}</button>
                  </div>
                </Field>
                <Field label={t('Company name')}><input required autoComplete="organization" value={v.company} onChange={(e) => setV({ ...v, company: e.target.value })} placeholder={v.companyType === 'broker' ? 'Acme Logistics LLC' : 'Acme Dispatch LLC'} /></Field>
                <Field label={t('Phone')}><input type="tel" autoComplete="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} placeholder={t('Optional')} /></Field>
                <div className="au3-actions">
                  <button type="button" className="ghost" onClick={() => setStep(1)}>{t('Back')}</button>
                  <button className="primary au-submit" disabled={busy}>{busy ? t('Creating your account…') : t('Create account')}</button>
                </div>
                <p className="au3-legal">{t('We’ll email you a 6-digit code to confirm your address.')} {rich(t('By creating an account you agree to the {terms} and {privacy}.'), {
                  terms: <a href="/terms.html" target="_blank" rel="noopener">{t('Terms')}</a>,
                  privacy: <a href="/privacy.html" target="_blank" rel="noopener">{t('Privacy Policy')}</a>,
                })}</p>
              </>
            )}
          </form>
        ) : !googleBlock && <p className="crm-note">{t('Sign-up opens very soon — meanwhile try the demo.')}</p>}
      </>
    )
  } else if (screen === 'login') {
    body = (
      <>
        <h2>{t('Log in to HaulPanel')}</h2>
        <p className="au-sub">{t('Welcome back.')}</p>
        {googleBlock}
        {emailAuth && (
          <form onSubmit={logIn} className="au-form">
            <Field label={t('Email')}><input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus /></Field>
            <div className="au-field">
              <span className="au-label-row">{t('Password')}<button type="button" className="au-link" onClick={() => go('forgot')}>{t('Forgot password?')}</button></span>
              <PasswordInput value={password} onChange={setPassword} autoComplete="current-password" />
            </div>
            <button className="primary au-submit" disabled={busy}>{busy ? t('Logging in…') : t('Log in')}</button>
          </form>
        )}
      </>
    )
  } else if (screen === 'verify') {
    body = (
      <>
        <h2>{t('Check your email')}</h2>
        <p className="au-sub">{rich(t('Enter the code we sent to {email}. It can take a minute — check spam too.'), { email: <b>{email}</b> })}</p>
        <form onSubmit={verify} className="au-form">
          {codeInput}
          <button className="primary au-submit" disabled={busy || code.length !== 6}>{busy ? t('Checking…') : t('Confirm email')}</button>
        </form>
        <p className="au-switch">
          <button type="button" onClick={() => resend('verify')} disabled={busy}>{t('Send a new code')}</button>
          {' · '}
          <button type="button" onClick={() => go('signup')}>{t('Use another email')}</button>
        </p>
      </>
    )
  } else if (screen === 'forgot') {
    body = (
      <>
        <h2>{t('Reset your password')}</h2>
        <p className="au-sub">{t('We’ll email you a code to set a new password.')}</p>
        <form onSubmit={forgot} className="au-form">
          <Field label={t('Email')}><input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus /></Field>
          <button className="primary au-submit" disabled={busy}>{busy ? t('Sending…') : t('Send reset code')}</button>
        </form>
        <p className="au-switch"><button type="button" onClick={() => go('login')}>{t('Back to log in')}</button></p>
      </>
    )
  } else {
    body = (
      <>
        <h2>{t('Set a new password')}</h2>
        <p className="au-sub">{t('Enter the code from the email and your new password.')}</p>
        <form onSubmit={reset} className="au-form">
          {codeInput}
          <Field label={t('New password')} hint={t('At least 8 characters')}><PasswordInput value={password} onChange={setPassword} autoComplete="new-password" /></Field>
          <button className="primary au-submit" disabled={busy || code.length !== 6}>{busy ? t('Saving…') : t('Save and log in')}</button>
        </form>
        <p className="au-switch">
          <button type="button" onClick={() => resend('reset')} disabled={busy}>{t('Send a new code')}</button>
          {' · '}
          <button type="button" onClick={() => go('login')}>{t('Back to log in')}</button>
        </p>
      </>
    )
  }

  const top = screen === 'signup'
    ? <span className="au3-switch">{t('Already have an account?')} <button type="button" onClick={() => go('login')}>{t('Log in')}</button></span>
    : screen === 'login'
      ? <span className="au3-switch">{t('New to HaulPanel?')} <button type="button" onClick={() => go('signup')}>{t('Create an account')}</button></span>
      : undefined

  return (
    <AuthLayout top={top} foot={<button type="button" className="au3-demo" onClick={onDemo}><Icon name="play" size={12} />{t('Just looking? Open the demo board')}</button>}>
      {inTelegram && <p className="crm-note">{rich(t('Google sign-in doesn’t work inside Telegram — use your email, or open {site} in a browser.'), { site: <b>{location.host}</b> })}</p>}
      {info && !error && <p className="au-info">{info}</p>}
      {error && <p className="au-error" role="alert">{error}</p>}
      {body}
      {config.devLogin && (
        <button className="crm-dev" onClick={() => crm.devLogin('Test dispatcher').then((r) => onSignedIn(r.user), (e: Error) => setError(e.message))}>
          {t('Test login (local only)')}
        </button>
      )}
    </AuthLayout>
  )
}

/** After a Google sign-up, the company step other TMSs ask for: the dispatch company's name, MC and phone. */
export function CompanySetup({ user, onDone }: { user: CrmUser; onDone: (c: Company) => void }) {
  const [own] = useState(ownCompany)
  const [c, setC] = useState<Company>({ name: '', type: own?.broker ? 'broker' : 'dispatch', mc: '', dot: '', phone: '', fleetSize: '' })
  const [mcDot, setMcDot] = useState(own?.mc ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { note, fill } = useFmcsaFill((p) => setC((x) => ({ ...x, name: p.company, dot: p.dot, mc: p.mc, phone: x.phone || p.phone })))
  useEffect(() => { if (own) void fill(own.mc) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const save = (e: FormEvent) => {
    e.preventDefault()
    const typed = mcDot.replace(/\D/g, '')
    setBusy(true)
    crm.setCompany({ ...c, type: c.type || 'dispatch', mc: c.mc || (c.dot === typed ? '' : typed) }).then((x) => { forgetOwnCompany(); onDone(x) }, (er: Error) => { setError(er.message); setBusy(false) })
  }
  return (
    <AuthLayout>
          <h2>{t('Welcome, {name}!', { name: user.name.split(' ')[0] || t('there') })}</h2>
          <p className="au-sub">{t('One last step: tell us about your company.')}</p>
          {error && <p className="au-error" role="alert">{error}</p>}
          <form onSubmit={save} className="au-form">
            <BusinessType value={c.type} onChange={(t) => setC({ ...c, type: t })} />
            <Field label={t('MC number')} hint={note || t('Optional — we fill in your company from FMCSA')}>
              <div className="au-inline">
                <input inputMode="numeric" value={mcDot} onChange={(e) => setMcDot(e.target.value)} placeholder={t('e.g. 1234567')} />
                <button type="button" className="ghost" onClick={() => { track('mc_fill'); void fill(mcDot) }}>{t('Find')}</button>
              </div>
            </Field>
            <Field label={t('Company name')}><input required value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} /></Field>
            <Field label={t('Phone')}><input type="tel" value={c.phone} onChange={(e) => setC({ ...c, phone: e.target.value })} placeholder={t('Optional')} /></Field>
            <button className="primary au-submit" disabled={busy}>{busy ? t('Saving…') : t('Open my board')}</button>
          </form>
          <p className="au-switch">{t('Signed in as {email}.', { email: user.email })} <button type="button" onClick={() => void crm.logout().then(() => location.reload())}>{t('Not you? Sign out')}</button></p>
    </AuthLayout>
  )
}

/** The company's details later on (the sidebar's company card): business type, name, MC and phone. */
export function CompanyEdit({ company, close, saved }: { company: Company; close: () => void; saved: (c: Company) => void }) {
  const [c, setC] = useState<Company>({ ...company, type: company.type || 'dispatch' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const save = (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    crm.setCompany(c).then((r) => { track('company_edit', { type: r.type }); saved(r) }, (er: Error) => { setError(er.message); setBusy(false) })
  }
  return (
    <div className="ld-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) close() }}>
      <aside className="ld ce" role="dialog" aria-label={t('Company')}>
        <header className="ld-head">
          <div><small>{t('Settings')}</small><h2>{t('Your company')}</h2><p>{t('A freight broker’s board counts customers, carrier pay and margin.')}</p></div>
          <button className="ld-x" aria-label={t('Close')} onClick={close}>×</button>
        </header>
        <form className="ld-body au-form" onSubmit={save}>
          {error && <p className="au-error" role="alert">{error}</p>}
          <BusinessType value={c.type} onChange={(t) => setC({ ...c, type: t })} />
          <Field label={t('Company name')}><input required value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} /></Field>
          <Field label={t('MC number')}><input inputMode="numeric" value={c.mc} onChange={(e) => setC({ ...c, mc: e.target.value.replace(/\D/g, '') })} /></Field>
          <Field label={t('Phone')}><input type="tel" value={c.phone} onChange={(e) => setC({ ...c, phone: e.target.value })} /></Field>
          <div className="au3-actions">
            <button type="button" className="ghost" onClick={close}>{t('Cancel')}</button>
            <button className="primary au-submit" disabled={busy}>{busy ? t('Saving…') : t('Save')}</button>
          </div>
        </form>
      </aside>
    </div>
  )
}

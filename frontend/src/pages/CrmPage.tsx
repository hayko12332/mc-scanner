import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { CarriersView, DispatchersView, TrucksView } from '../components/crm/PeopleViews'
import { StatementsView } from '../components/crm/StatementsView'
import { AFTER_SIGN_IN_KEY, AUTO_LEADS_KEY } from '../components/SignUpGate'
import { ReviewAsk } from '../components/crm/ReviewAsk'
import { LoadDrawer, NewLoadDrawer } from '../components/crm/LoadDrawer'
import { LoadsTable } from '../components/crm/LoadsTable'
import { FleetView } from '../components/crm/FleetView'
import { ReportsView } from '../components/crm/ReportsView'
import { AiHome } from '../components/crm/AiHome'
import { Onboarding, type StartChoice } from '../components/crm/Onboarding'
import { FirstSteps } from '../components/crm/FirstSteps'
import { PipelineView } from '../components/crm/PipelineView'
import { AUTO_LEADS_EVENT, firstStepsHidden, hideFirstSteps, localDay, OPEN_PIPELINE_EVENT, PIPELINE_SAVED_EVENT } from '../lib/progress'
import { IntegrationsView } from '../components/crm/IntegrationsView'
import { LoadAlertsView } from '../components/crm/LoadAlertsView'
import { DocsDialog } from '../components/crm/DocsDialog'
import { CustomersView } from '../components/crm/CustomersView'
import { BrokersView } from '../components/crm/BrokersView'
import { CompanyEdit, CompanySetup, SignIn, type InviteInfo } from '../components/crm/SignIn'
import { Icon, type IconName } from '../components/Icon'
import { BoardSkeleton } from '../components/Skeleton'
import { setAnalyticsUser, track } from '../lib/analytics'
import { crm, CrmError, isBroker, looksLikePlace, withStatusDates, type Company, type CrmConfig, type CrmState, type CrmUser, type Load, type LoadInput } from '../lib/crm'
import { crmDemo } from '../lib/crmDemo'
import { api as siteApi } from '../api'
import { formatPhone } from '../lib/format'
import type { BoardTool } from '../App'
import { lp, t, tn } from '../i18n'
import { LangSwitch } from '../i18n/LangSwitch'

type Tab = 'ai' | 'loads' | 'map' | 'statements' | 'reports' | 'customers' | 'carriers' | 'trucks' | 'dispatchers' | 'integrations' | 'alerts' | 'pipeline'
type Theme = 'light' | 'dark'

const THEME_KEY = 'leadhaul.work.theme'
const DEMO_KEY = 'leadhaul.dispatchDemo.on'
/** #/crm?demo=1 opens the demo; #/crm?signup and #/crm?login open the account forms (and leave the demo). */
const hashParams = () => new URLSearchParams(location.hash.split('?')[1] ?? '')
/** MC to add to the board once signed in: "Watch this carrier" on a public company page links to #/crm?signup&watch=<MC>. */
const WATCH_KEY = 'haulpanel.watchMc'
// The demo is only on while the address says so (#/crm?demo=1): "Dispatch TMS" always opens your own account.
// Older versions remembered the demo in the browser; that flag is cleared.
try { localStorage.removeItem(DEMO_KEY) } catch { /* nothing stored */ }
const readTheme = (): Theme => {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

/** Before sign-in (and while loading): a slim bar with the logo over the page. */
function Shell({ theme, children, banner, bare }: { theme: Theme; children: ReactNode; banner?: ReactNode; bare?: boolean }) {
  // Account pages have their own full-screen layout.
  if (bare) return <div className={`work theme-${theme}`}>{children}</div>
  return (
    <div className={`work theme-${theme}`}>
      <header className="w-top">
        <a href="#/" className="w-brand" title={t('HaulPanel home')}>
          <img src="/logo.svg" alt="" width="22" height="22" />
          <b>HaulPanel</b>
        </a>
      </header>
      {banner}
      <div className="w-body">{children}</div>
    </div>
  )
}

type NavItem = [Tab, string, IconName, number]

/**
 * Signed in: the TMS layout — a dark sidebar that stays put (your company on top, the sections, tools, and you
 * at the bottom) and one work area that scrolls with the page, so there is a single scroll, never a box inside a box.
 */
function AppShell({ theme, setTheme, items, tab, setTab, tool, setTool, user, company, demo, onLeave, banner, children, role, onAskBar, onCompany, pipelineDue, pipelinePulse }: {
  theme: Theme; setTheme: (t: Theme) => void; items: NavItem[]; tab: Tab; setTab: (t: Tab) => void
  tool: BoardTool | null; setTool: (t: BoardTool | null) => void
  user: CrmUser; company?: Company; demo: boolean; onLeave: () => void; banner?: ReactNode; children: ReactNode; role?: 'owner' | 'dispatcher'
  /** The "Ask AI" bar on top of every section (only when AI is on): sends the question to the AI Assistant. */
  onAskBar?: (text: string) => void
  /** Opens the company's settings (owner only). */
  onCompany?: () => void
  /** The sales pipeline (signed-in boards): how many call-backs are due today; undefined hides it. */
  pipelineDue?: number
  /** Changes when a lead is saved: the pipeline item lights up for a moment, so people see where it went. */
  pipelinePulse?: number
}) {
  const bar = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!onAskBar) return
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); bar.current?.focus() } }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onAskBar])
  const org = company?.name || (demo ? 'Demo Dispatch LLC' : user.name)
  const initials = org.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')
  return (
    <div className={`work app theme-${theme}`}>
      <aside className="w-side">
        <a href="#/" className="w-side-logo" title={t('HaulPanel home')}><img src="/logo.svg" alt="" width="24" height="24" /><b>HaulPanel</b></a>
        <div className={`w-org ${onCompany ? 'click' : ''}`} title={onCompany ? t('Company settings') : org} role={onCompany ? 'button' : undefined} tabIndex={onCompany ? 0 : undefined}
          onClick={onCompany} onKeyDown={(e) => { if (onCompany && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onCompany() } }}>
          <span className="w-org-mark">{initials || 'H'}</span>
          <span className="w-org-text"><b>{org}</b><small>{role === 'dispatcher' ? t('You’re a dispatcher here') : [company?.type === 'broker' ? t('Freight broker') : demo ? t('Demo account') : t('Dispatch company'), company?.mc && `MC ${company.mc}`].filter(Boolean).join(' · ')}</small></span>
        </div>
        <nav className="w-nav" aria-label={t('Sections')}>
          {items.map(([id, label, icon, n]) => (
            <button key={id} title={label} className={`${!tool && tab === id ? 'on' : ''} ${id === 'ai' ? 'w-nav-ai' : ''}`} aria-current={!tool && tab === id ? 'page' : undefined}
              onClick={() => { setTool(null); setTab(id); scrollTo(0, 0) }}>
              <Icon name={icon} size={16} /><span>{label}</span>{n > 0 && <em>{n}</em>}
            </button>
          ))}
          <div className="w-nav-label">{t('Tools')}</div>
          <button title={t('Company lookup')} className={tool === 'lookup' ? 'on' : ''} onClick={() => { setTool('lookup'); scrollTo(0, 0) }}>
            <Icon name="search" size={16} /><span>{t('Company lookup')}</span>
          </button>
          <button title={t('New MC leads')} className={tool === 'leads' ? 'on' : ''} onClick={() => { setTool('leads'); scrollTo(0, 0) }}>
            <Icon name="zap" size={16} /><span>{t('New MC leads')}</span>
          </button>
          {pipelineDue !== undefined && (
            <button key={`pipe-${pipelinePulse ?? 0}`} title={t('Sales pipeline')} className={`${!tool && tab === 'pipeline' ? 'on' : ''} ${pipelinePulse ? 'pulse' : ''}`} aria-current={!tool && tab === 'pipeline' ? 'page' : undefined}
              onClick={() => { setTool(null); setTab('pipeline'); scrollTo(0, 0) }}>
              <Icon name="funnel" size={16} /><span>{t('Sales pipeline')}</span>{pipelineDue > 0 && <em className="due" title={t('Call-backs due today')}>{pipelineDue}</em>}
            </button>
          )}

        </nav>
        <div className="w-side-foot">
          <LangSwitch className="w-lang" />
          <a className="w-nav-btn" href={lp('/help')} target="_blank" rel="noopener"><Icon name="help" size={16} /><span>{t('Help & guides')}</span></a>
          <button className="w-nav-btn" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
            <Icon name={theme === 'light' ? 'moon' : 'sun'} size={16} /><span>{theme === 'light' ? t('Dark theme') : t('Light theme')}</span>
          </button>
          <div className="w-me" title={user.email}>
            {user.picture ? <img src={user.picture} alt="" referrerPolicy="no-referrer" /> : <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>}
            <span className="w-me-text"><b>{user.name}</b><small>{demo ? t('Trying the demo') : user.email}</small></span>
            <button className="w-me-out" title={demo ? t('Exit demo') : t('Sign out')} aria-label={demo ? t('Exit demo') : t('Sign out')} onClick={onLeave}>
              <Icon name="logout" size={16} />
            </button>
          </div>
        </div>
      </aside>
      <main className="w-main">
        {banner}
        {onAskBar && (tool || tab !== 'ai') && (
          <form className="w-askbar" onSubmit={(e) => { e.preventDefault(); const v = bar.current?.value.trim(); if (v) { onAskBar(v); bar.current!.value = '' } }}>
            <span className="w-askbar-ico" aria-hidden="true">✦</span>
            <input ref={bar} placeholder={t('Ask AI or tell it what to do — “mark the TQL load paid”, “send invoices for delivered loads”…')} aria-label={t('Ask AI')} />
            <kbd>⌘K</kbd>
          </form>
        )}
        <div className={`w-body ${!tool && tab === 'ai' ? 'w-body-ai' : ''}`}>{children}</div>
      </main>
    </div>
  )
}

/** Dispatch board (TMS): sign in with Google, then the load journal, carriers and dispatchers. */
export function CrmPage({ toast, tool, setTool, toolSlot, onMe }: {
  toast: (m: string) => void
  /** Tells the rest of the site who just signed in (the site header and the lead tools). */
  onMe?: (u: CrmUser | null) => void
  /** Lookup or New MC leads opened from the sidebar; they are placed into `toolSlot`. */
  tool: BoardTool | null
  setTool: (t: BoardTool | null) => void
  toolSlot: (el: HTMLElement | null) => void
}) {
  const [config, setConfig] = useState<CrmConfig | null>(null)
  const [state, setState] = useState<CrmState | null>(null)
  const [signedOut, setSignedOut] = useState(false)
  const [tab, setTab] = useState<Tab>('loads')
  /** Load open in the side panel. */
  const [openId, setOpenId] = useState<number | null>(null)
  /** New-load form open, with the carrier/dispatcher it starts from. */
  const [creating, setCreating] = useState<{ carrierId: string; dispatcherId: string } | null>(null)
  /** "BOL / POD" open (AI reads documents and finds their loads). */
  const [docsOpen, setDocsOpen] = useState(false)
  const [companyOpen, setCompanyOpen] = useState(false)
  const [error, setError] = useState('')
  const [theme, setThemeState] = useState<Theme>(readTheme)
  const [demo, setDemoState] = useState(() => hashParams().has('demo'))
  /** The demo was opened from a signed-in account ("See an example board"): its banner leads back to the account. */
  const [example, setExample] = useState(false)
  const api = demo ? crmDemo : crm
  const setDemo = (on: boolean) => {
    history.replaceState(null, '', on ? '#/crm?demo=1' : '#/crm')
    setDemoState(on)
    setState(null)
  }
  const setTheme = (t: Theme) => {
    setThemeState(t)
    try { localStorage.setItem(THEME_KEY, t) } catch { /* the choice just isn't remembered */ }
  }

  // Opened from an invite link (#/crm?invite=…): join that board as soon as the person is signed in.
  const invite = useRef<string | null>(hashParams().get('invite'))
  const [inviteInfo, setInviteInfo] = useState<InviteInfo | undefined>()
  useEffect(() => {
    const token = invite.current
    if (!token) return
    crm.inviteInfo(token).then((i) => setInviteInfo({ token, ...i }), (e: Error) => { invite.current = null; toast(e.message) })
  }, [toast])
  const joinIfInvited = useCallback(async () => {
    const token = invite.current
    if (!token) return
    try {
      const r = await crm.acceptInvite(token)
      track('crm_join')
      toast(r.company ? t('You joined {company}’s board', { company: r.company }) : t('You joined the team’s board'))
    } catch (e) {
      if ((e as CrmError).status === 401) return // not signed in yet: the sign-in form shows the invite
      toast((e as Error).message)
    }
    invite.current = null
    setInviteInfo(undefined)
    history.replaceState(null, '', '#/crm')
  }, [toast])

  const reload = useCallback(async () => {
    if (!demo) await joinIfInvited()
    return (demo ? crmDemo : crm).state().then((s) => { setState(s); setSignedOut(false) }, (e: CrmError) => {
      if (e.status === 401) setSignedOut(true)
      else setError(e.message)
    })
  }, [demo, joinIfInvited])

  useEffect(() => {
    crm.config().then(setConfig, (e: Error) => setError(e.message))
    void reload()
  }, [reload])
  // With AI on, the AI is the main screen: the board opens on it (once; the person can switch sections after).
  const openedOnAi = useRef(false)
  /** The integration to open when a service sends the owner back after connecting. */
  const [igApp, setIgApp] = useState<string | null>(null)
  useEffect(() => {
    if (config?.ai && !demo && !openedOnAi.current) { openedOnAi.current = true; setTab('ai') }
  }, [config?.ai, demo])
  // The demo board has no Integrations page: a link that opens it lands on Loads instead of an empty screen.
  useEffect(() => { if (demo && (tab === 'integrations' || tab === 'pipeline')) setTab('loads') }, [demo, tab])
  // Back from connecting a partner (QuickBooks sends the owner back to #/crm?integrations=<message>).
  useEffect(() => {
    const msg = hashParams().get('integrations')
    if (msg == null) return
    openedOnAi.current = true
    setTab('integrations')
    setIgApp(hashParams().get('app'))
    if (msg) toast(msg)
    history.replaceState(null, '', '#/crm')
  }, [toast])

  // #/crm?pipeline (the morning email's call-back list) opens the sales pipeline.
  useEffect(() => {
    if (!hashParams().has('pipeline')) return
    openedOnAi.current = true
    setTool(null)
    setTab('pipeline')
    history.replaceState(null, '', '#/crm')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // From a public company page: remember the MC (it survives the sign-up and email code), add it once signed in.
  useEffect(() => {
    // A carrier that signed up from its own page ("Is this your company?") goes on its board too: its own loads, its own checks.
    const p = hashParams()
    const mc = (p.get('watch') ?? (p.get('as') === 'broker' ? '' : p.get('mine')) ?? '').replace(/\D/g, '').slice(0, 10)
    if (mc) try { sessionStorage.setItem(WATCH_KEY, mc) } catch { /* the carrier is just not added */ }
  }, [])
  const watched = useRef(false)
  useEffect(() => {
    // Wait until a Google sign-up has named its company (the company step comes first).
    if (!state || demo || watched.current || (state.company && !state.company.name)) return
    let mc = ''
    try { mc = sessionStorage.getItem(WATCH_KEY) ?? ''; sessionStorage.removeItem(WATCH_KEY) } catch { /* nothing to add */ }
    if (!mc) return
    watched.current = true
    openedOnAi.current = true
    void (async () => {
      if (!state.carriers.some((c) => c.mc.replace(/\D/g, '') === mc)) {
        const co = await siteApi.lookup(mc, 'mc').then((r) => r.profiles[0], () => undefined)
        const name = co?.legalName || `MC ${mc}`
        try {
          await crm.addCarrier({ name, mc, dot: co?.dot ?? '', phone: formatPhone(co?.phone || co?.cellPhone || ''), email: co?.email ?? '', notes: '', feeType: 'percent', fee: 0, factoring: '' })
          track('watch_add', { mc: Number(mc), found: !!co })
          toast(t('{name} is on your board. HaulPanel re-checks it every day and emails you if its authority or insurance changes.', { name }))
        } catch (e) {
          toast((e as Error).message)
        }
        await reload()
      }
      setTool(null)
      setTab('carriers')
      history.replaceState(null, '', '#/crm')
    })()
  }, [state, demo, reload, toast, setTool])

  /** Signed in from a tool's sign-up dialog (New MC leads, company lookup, scanner): back to that tool. */
  const resumeAfterSignIn = useCallback(() => {
    let after = ''
    try { after = sessionStorage.getItem(AFTER_SIGN_IN_KEY) ?? ''; sessionStorage.removeItem(AFTER_SIGN_IN_KEY) } catch { /* stays on the board */ }
    if (after === 'leads') {
      // They signed up to get leads: show them at once, loading (not the onboarding, not another "Get leads" click).
      try { sessionStorage.setItem(AUTO_LEADS_KEY, '1') } catch { /* they press the button themselves */ }
      setTool('leads')
    } else if (after === 'lookup') setTool('lookup')
    else if (after === 'scan') location.hash = '#/scan'
  }, [setTool])

  const onSignedIn = useCallback((u: CrmUser) => {
    track('crm_sign_in', { email_domain: u.email.split('@')[1] ?? '' })
    toast(t('Welcome, {name} — you’re signed in', { name: u.name.split(' ')[0] || u.email }))
    void reload()
    onMe?.(u)
    resumeAfterSignIn()
  }, [reload, toast, onMe, resumeAfterSignIn])

  // Signed in from the dialog itself (Google, right on the leads or lookup page): the board opens already signed in.
  // Tell the site who it is and go back to the tool, as after a sign-in here.
  const signedInId = !demo && state ? state.user.id : null
  useEffect(() => {
    if (signedInId == null || !state) return
    onMe?.(state.user)
    resumeAfterSignIn()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedInId])

  /** Runs a change, shows errors as a toast, then refreshes from the server so totals always match it. */
  const act = useCallback(async (fn: () => Promise<unknown>, done?: string) => {
    try {
      await fn()
      if (done) toast(done)
    } catch (e) {
      toast((e as Error).message)
      throw e
    } finally {
      await reload()
    }
  }, [reload, toast])

  /**
   * Instant edits: the table and totals change right away, the server is told in the background.
   * If the server refuses, the error shows and the board reloads the real data.
   */
  const optimistic = useCallback(async (local: (s: CrmState) => CrmState, remote: () => Promise<unknown>, done?: string) => {
    setState((s) => (s ? local(s) : s))
    if (done) toast(done)
    try {
      return await remote()
    } catch (e) {
      toast((e as Error).message)
      await reload()
      throw e
    }
  }, [reload, toast])

  const patchLoads = (ids: Set<number>, patch: (l: Load) => Load) => (s: CrmState) => ({ ...s, loads: s.loads.map((l) => (ids.has(l.id) ? patch(l) : l)) })
  const updateLoad = (id: number, l: LoadInput) => optimistic(patchLoads(new Set([id]), () => ({ ...l, id })), () => api.updateLoad(id, l))
  const addLoad = async (l: LoadInput) => {
    const tempId = -Date.now()
    const saved = await optimistic((s) => ({ ...s, loads: [{ ...l, id: tempId }, ...s.loads] }), () => api.addLoad(l)) as Load
    setState((s) => (s ? { ...s, loads: s.loads.map((x) => (x.id === tempId ? saved : x)) } : s))
    return saved
  }
  /** The "bring your data in" step after sign-up was shown (or skipped) in this session. */
  const [onboarded, setOnboarded] = useState(false)
  const [aiPrompt, setAiPrompt] = useState<{ text: string; send: boolean } | null>(null)
  const [aiLoad, setAiLoad] = useState<number | null>(null)
  const askAi = (text: string, send = true, loadId: number | null = null) => { setAiLoad(loadId); setAiPrompt({ text, send }); setTool(null); setOpenId(null); setTab('ai'); scrollTo(0, 0) }

  const closeLoad = useCallback(() => setOpenId(null), [])
  const closeNew = useCallback(() => setCreating(null), [])
  // Analytics after sign-up: events carry the account, and each section or tool the person opens is recorded.
  const uid = demo ? null : state?.user?.id ?? null
  const role = state?.me?.role ?? ''
  useEffect(() => { setAnalyticsUser(uid, role) }, [uid, role])
  useEffect(() => { if (uid) track('crm_view', { view: tool ?? tab }) }, [uid, tab, tool])
  // Call-backs due today, for the sidebar badge; refreshed whenever the person moves around the board.
  const [pipelineDue, setPipelineDue] = useState(0)
  const [pipelinePulse, setPipelinePulse] = useState(0)
  useEffect(() => {
    if (!uid) return
    let live = true
    const today = localDay()
    crm.prospects().then((list) => {
      if (live) setPipelineDue(list.filter((p) => !['signed', 'lost'].includes(p.status) && p.nextOn && p.nextOn <= today).length)
    }, () => undefined)
    return () => { live = false }
  }, [uid, tab, tool, pipelinePulse])
  // New MC leads (inside the board) saved a lead, or asked to open the pipeline.
  useEffect(() => {
    const saved = () => setPipelinePulse((n) => n + 1)
    const open = () => { setTool(null); setTab('pipeline'); scrollTo(0, 0) }
    addEventListener(PIPELINE_SAVED_EVENT, saved)
    addEventListener(OPEN_PIPELINE_EVENT, open)
    return () => { removeEventListener(PIPELINE_SAVED_EVENT, saved); removeEventListener(OPEN_PIPELINE_EVENT, open) }
  }, [setTool])
  useEffect(() => { if (uid && creating) track('crm_new_load_open') }, [uid, creating])
  const newLoad = useCallback((d: { carrierId: string; dispatcherId: string }) => setCreating(d), [])

  // Loaded miles fill themselves in: every load with a lane and no miles is looked up on the map in the background,
  // one at a time (each lane once; the server remembers lanes, so repeats are instant).
  const latest = useRef(state)
  latest.current = state
  const triedMiles = useRef(new Set<string>())
  useEffect(() => {
    const todo = (state?.loads ?? []).filter((l) => l.id > 0 && looksLikePlace(l.origin) && looksLikePlace(l.destination) && !l.loadedMiles
      && !triedMiles.current.has(`${l.id}|${l.origin}|${l.destination}`))
    if (!todo.length) return
    let cancelled = false
    void (async () => {
      for (const l of todo.slice(0, 30)) {
        if (cancelled) return
        const key = `${l.id}|${l.origin}|${l.destination}`
        if (triedMiles.current.has(key)) continue
        triedMiles.current.add(key)
        try {
          const r = await api.miles(l.origin, l.destination)
          const cur = latest.current?.loads.find((x) => x.id === l.id)
          if (!r.miles || !cur || cur.loadedMiles || cur.origin !== l.origin || cur.destination !== l.destination) continue
          const { id, ...rest } = cur
          await updateLoad(id, { ...rest, loadedMiles: r.miles }).catch(() => undefined)
        } catch {
          // Place not on the map or maps busy: the load panel's Calculate button is still there.
        }
      }
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.loads, demo])

  /** New MC leads, loading right away (the person asked for leads: no second click). */
  const openLeads = () => {
    try { sessionStorage.setItem(AUTO_LEADS_KEY, '1') } catch { /* they press the button themselves */ }
    setTool('leads')
    dispatchEvent(new Event(AUTO_LEADS_EVENT))
    scrollTo(0, 0)
  }
  const openExample = () => { track('example_board'); setTool(null); setTab('loads'); setExample(true); setDemo(true) }
  const [stepsHidden, setStepsHidden] = useState(false)

  const banner = demo && state && example ? (
    <div className="w-demo">
      <b>{t('Example board')}</b> {t('Sample loads to look around — nothing here is saved to your account.')}
      <button className="primary" onClick={() => { setExample(false); setDemo(false) }}>{t('Back to my board')}</button>
    </div>
  ) : demo && state ? (
    <div className="w-demo">
      <b>{t('Demo')}</b> {t('Sample data, saved only in this browser. Try anything — add loads, change statuses, import your sheet.')}
      <button className="w-link" onClick={() => { crmDemo.reset(); void reload() }}>{t('Reset demo')}</button>
      <button className="primary" onClick={() => setDemo(false)}>{t('Sign in to use it for real')}</button>
    </div>
  ) : state ? <ReviewAsk loads={state.loads.length} /> : null
  const shell = (children: ReactNode, bare = false) => <Shell theme={theme} banner={banner} bare={bare}>{children}</Shell>

  if (error && !state) return shell(<p className="w-msg error">{error}</p>)
  if (!demo && (!config || (!state && !signedOut))) return <BoardSkeleton theme={theme} />
  if (!demo && config && !config.enabled) return shell(<p className="w-msg">{t('The dispatch board is not available right now.')}</p>)
  if (!demo && config && (signedOut || !state)) return shell(<SignIn config={config} initial={hashParams().has('login') ? 'login' : 'signup'} onSignedIn={onSignedIn} onDemo={() => { track('crm_demo'); setDemo(true) }} invite={inviteInfo} key={inviteInfo?.token ?? 'plain'} />, true)
  if (!state) return <BoardSkeleton theme={theme} />

  // A Google sign-up hasn't told us about the company yet: ask first, like other TMSs do.
  if (!demo && state.company && !state.company.name && !invite.current) {
    return shell(<CompanySetup user={state.user} onDone={() => { track('crm_company'); void reload() }} />, true)
  }

  const openLoad = openId == null ? null : state.loads.find((l) => l.id === openId) ?? null

  // Right after sign-up, on an empty board: move the office in (files → AI fills the board). Shown once per person —
  // but not to someone who came for a tool (New MC leads, company lookup): they get the tool, the board can wait.
  const obKey = `haulpanel.onboarded.${state.user.id}`
  let obSeen = onboarded
  try { obSeen ||= !!localStorage.getItem(obKey) } catch { /* no storage: show it until dismissed in this session */ }
  const emptyBoard = !state.loads.length && !state.carriers.length && !state.trucks.length
  if (config?.ai && !demo && state.me?.role !== 'dispatcher' && emptyBoard && !obSeen && !tool) {
    const seen = () => { try { localStorage.setItem(obKey, '1') } catch { /* fine */ } setOnboarded(true) }
    return shell(<Onboarding firstName={state.user.name.split(' ')[0] || t('there')} broker={isBroker(state)}
      choose={(c: StartChoice) => {
        seen()
        if (c === 'leads') openLeads()
        else if (c === 'lookup') { setTool('lookup'); scrollTo(0, 0) }
        else { setTool(null); setTab('loads') }
      }}
      done={(note) => {
        seen()
        setTab('ai')
        if (note) toast(note)
        void reload()
      }} />, true)
  }

  const aiOn = !!config?.ai && !demo
  // A brokerage board: customers instead of dispatch-fee statements, agents instead of dispatchers.
  const broker = isBroker(state)
  const customerCount = new Set(state.loads.map((l) => l.broker.trim().toLowerCase()).filter(Boolean)).size
  const items: NavItem[] = [
    ...(aiOn ? [['ai', t('Home'), 'spark', 0] as NavItem] : []),
    ['loads', t('Loads'), 'file', state.loads.length],
    // Load alerts by email shows only once the server receives mail (INBOUND_DOMAIN).
    ...(demo || !config?.loadAlerts ? [] : [['alerts', t('Load alerts'), 'mail', 0] as NavItem]),
    ['map', t('Map'), 'map', state.loads.filter((l) => l.status === 'in_transit').length],
    broker ? ['customers', t('Customers'), 'users', customerCount] as NavItem : ['statements', t('Carrier invoices'), 'dollar', state.carriers.filter((c) => c.fee > 0).length] as NavItem,
    ...(broker ? [] : [['customers', t('Brokers'), 'users', customerCount] as NavItem]),
    ['reports', t('Reports'), 'chart', 0],
    ['carriers', t('Carriers'), 'building', state.carriers.length],
    ['trucks', t('Trucks'), 'truck', state.trucks.length],
    ...(state.me?.role === 'dispatcher' ? [] : [['dispatchers', broker ? t('Agents') : t('Dispatchers'), 'users', state.dispatchers.length] as NavItem]),
    ...(demo ? [] : [['integrations', t('Integrations'), 'plug', 0] as NavItem]),
  ]
  const leave = () => (demo ? setDemo(false) : void crm.logout().then(() => { setState(null); setSignedOut(true); onMe?.(null) }))

  return (
    <AppShell theme={theme} setTheme={setTheme} items={items} tab={tab} setTab={setTab} tool={tool} setTool={setTool} user={state.user} company={state.company}
      demo={demo} onLeave={leave} banner={banner} role={state.me?.role} onAskBar={aiOn ? (t) => askAi(t) : undefined}
      onCompany={!demo && state.me?.role !== 'dispatcher' && state.company ? () => setCompanyOpen(true) : undefined}
      pipelineDue={demo ? undefined : pipelineDue} pipelinePulse={pipelinePulse}>
      {companyOpen && state.company && (
        <CompanyEdit company={state.company} close={() => setCompanyOpen(false)}
          saved={(c) => { setCompanyOpen(false); if (c.type !== state.company?.type && tab === 'statements' && c.type === 'broker') setTab('loads'); toast(t('Company saved')); void reload() }} />
      )}
      {tool && <div className={`w-tool w-tool-${tool}`} ref={toolSlot} />}
      {!tool && tab === 'loads' && (
        <LoadsTable
          state={state}
          updateLoad={updateLoad}
          openLoad={setOpenId}
          newLoad={newLoad}
          goTab={setTab}
          addDocs={aiOn ? () => { track('docs_open'); setDocsOpen(true) } : undefined}
          example={demo ? undefined : openExample}
          updateMany={(loads, patch) => optimistic(
            patchLoads(new Set(loads.map((l) => l.id)), (l) => ({ ...l, ...patch(l) })),
            () => Promise.all(loads.map((l) => api.updateLoad(l.id, { ...l, ...patch(l) }))),
            tn(loads.length, 'Updated {n} load', 'Updated {n} loads'),
          )}
          removeMany={(ids) => optimistic(
            (s) => ({ ...s, loads: s.loads.filter((l) => !ids.includes(l.id)) }),
            () => Promise.all(ids.map((id) => api.removeLoad(id))),
            tn(ids.length, 'Deleted {n} load', 'Deleted {n} loads'),
          )}
          importLoads={(rows) => act(async () => {
            const r = await api.importLoads(rows)
            track('crm_import', { rows: r.imported })
            toast(tn(r.imported, 'Imported {n} load', 'Imported {n} loads'))
          })}
        />
      )}
      {openLoad && (
        <LoadDrawer
          key={openLoad.id}
          load={openLoad}
          state={state}
          save={(l) => { updateLoad(openLoad.id, l).catch(() => undefined) }}
          remove={() => { setOpenId(null); optimistic((s) => ({ ...s, loads: s.loads.filter((x) => x.id !== openLoad.id) }), () => api.removeLoad(openLoad.id), t('Load deleted')).catch(() => undefined) }}
          close={closeLoad}
          miles={api.miles}
          lane={api.lane}
          check={api.check}
          theme={theme}
          docs={demo ? api : {
            ...api, sendFactoring: crm.sendFactoring,
            setFactoringAuto: (c, on) => crm.updateCarrier(c.id, { ...c, factoringAuto: on }).then(() => toast(on ? t('{name}: packets go to {factor} by themselves after the POD', { name: c.name, factor: c.factoring }) : t('{name}: send to factoring with the button', { name: c.name }))),
          }}
          toast={toast}
          changed={() => void reload()}
          demo={demo}
          tracking={demo ? undefined : crm.trackingLink}
          onAskAi={aiOn ? () => askAi('', false, openLoad.id) : undefined}
          flags={demo ? undefined : { add: crm.addFlag, remove: crm.removeFlag, creditCheck: crm.creditCheck }}
          saveCarrier={(c) => { optimistic((s) => ({ ...s, carriers: s.carriers.map((x) => (x.id === c.id ? c : x)) }), () => api.updateCarrier(c.id, c), t('{name}’s fee saved', { name: c.name })).catch(() => undefined) }}
        />
      )}
      {creating && (
        <NewLoadDrawer state={state} defaults={creating} close={closeNew} miles={api.miles} check={api.check}
          add={(l) => addLoad(l).then((saved) => { track('crm_add_load'); return saved })}
          ai={config?.ai && !demo ? {
            read: (f) => { track('ai_ratecon'); return crm.aiRateCon(f) },
            attach: (id, f, name) => crm.uploadFile(id, f, name, 'ratecon').then(() => reload()),
          } : undefined} />
      )}
      {docsOpen && (
        <DocsDialog state={state} close={() => setDocsOpen(false)} read={crm.aiDoc}
          upload={(id, f, name, kind) => crm.uploadFile(id, f, name, kind)}
          apply={(cs) => Promise.all(cs.map(({ load: l, delivered, note }) => api.updateLoad(l.id, {
            ...l, ...(delivered ? withStatusDates(l, 'delivered') : {}), notes: note ? [l.notes, note].filter(Boolean).join(' · ').slice(0, 1000) : l.notes,
          })))}
          done={(note) => { setDocsOpen(false); toast(note); void reload() }} />
      )}
      {!tool && tab === 'customers' && broker && <CustomersView state={state} openLoad={setOpenId} />}
      {!tool && tab === 'customers' && !broker && <BrokersView state={state} openLoad={setOpenId} api={demo ? undefined : { add: crm.addFlag, remove: crm.removeFlag }} toast={toast} changed={() => void reload()} />}
      {!tool && tab === 'carriers' && (
        <CarriersView
          state={state}
          check={api.check}
          add={(c) => act(() => api.addCarrier(c), t('Carrier added'))}
          update={(c) => optimistic((s) => ({ ...s, carriers: s.carriers.map((x) => (x.id === c.id ? c : x)) }), () => api.updateCarrier(c.id, c))}
          remove={(id) => act(() => api.removeCarrier(id))}
          toast={toast}
          changed={() => void reload()}
          docs={demo ? undefined : {
            upload: crm.uploadCarrierFile, remove: crm.removeFile, fileUrl: crm.fileUrl, packetUrl: crm.carrierPacketUrl,
            sendPacket: (id, to, note) => crm.sendCarrierPacket(id, to, note),
            setCreditLink: crm.setCreditLink, removeCreditLink: crm.removeCreditLink,
          }}
        />
      )}
      {!tool && tab === 'map' && <FleetView state={state} theme={theme} openLoad={setOpenId} lane={api.lane} trail={api.trail} refresh={() => void reload()} tracking={demo ? undefined : crm.trackingLink} toast={toast} />}
      {!tool && tab === 'reports' && <ReportsView state={state} />}
      {!tool && tab === 'ai' && aiOn && (
        <AiHome state={state} theme={theme} openLoad={setOpenId} changed={() => void reload()} prompt={aiPrompt} onPromptUsed={() => setAiPrompt(null)}
          contextLoadId={aiLoad} firstName={state.user.name.split(' ')[0] || t('there')} owner={state.me?.role !== 'dispatcher'}
          firstSteps={state.me?.role !== 'dispatcher' && !stepsHidden && !firstStepsHidden(state.user.id)
            ? ({ pickFile, importData }) => (
              <FirstSteps state={state} onLeads={openLeads} onLookup={() => { setTool('lookup'); scrollTo(0, 0) }} onRateCon={pickFile} onImport={importData}
                onExample={openExample}
                onHide={() => { hideFirstSteps(state.user.id); setStepsHidden(true) }} />
            )
            : undefined} />
      )}
      {!tool && tab === 'statements' && <StatementsView state={state} toast={toast} reload={reload} />}
      {!tool && tab === 'pipeline' && !demo && (
        <PipelineView toast={toast} openLeads={openLeads} openCarriers={() => { setTab('carriers'); scrollTo(0, 0) }} changed={() => void reload()} />
      )}
      {!tool && tab === 'alerts' && !demo && config?.loadAlerts && <LoadAlertsView owner={state.me?.role !== 'dispatcher'} toast={toast} changed={() => void reload()} />}
      {!tool && tab === 'integrations' && !demo && <IntegrationsView state={state} owner={state.me?.role !== 'dispatcher'} changed={() => void reload()} toast={toast} openTab={(t) => { setTab(t); scrollTo(0, 0) }} initialApp={igApp} />}
      {!tool && tab === 'trucks' && (
        <TrucksView
          state={state}
          add={(tk) => act(() => api.addTruck(tk), t('Truck added'))}
          update={(t) => optimistic((s) => ({ ...s, trucks: s.trucks.map((x) => (x.id === t.id ? t : x)) }), () => api.updateTruck(t.id, t))}
          remove={(id) => act(() => api.removeTruck(id))}
          drivers={demo ? undefined : { link: (id) => crm.driverLink(id), disconnect: (id) => act(() => crm.disconnectDriver(id), t('Driver disconnected')) }}
        />
      )}
      {!tool && tab === 'dispatchers' && (
        <DispatchersView
          state={state}
          add={(d) => act(() => api.addDispatcher(d), broker ? t('Agent added') : t('Dispatcher added'))}
          save={(d) => optimistic((s) => ({ ...s, dispatchers: s.dispatchers.map((x) => (x.id === d.id ? d : x)) }), () => api.updateDispatcher(d))}
          remove={(id) => act(() => api.removeDispatcher(id))}
          team={demo ? undefined : {
            invite: (dispatcherId, email) => act(() => crm.invite(dispatcherId, email), t('Invite sent to {email}', { email })),
            cancel: (id) => act(() => crm.removeInvite(id), t('Invite cancelled')),
            removeMember: (userId) => act(() => crm.removeMember(userId), t('Access removed')),
          }}
        />
      )}
    </AppShell>
  )
}

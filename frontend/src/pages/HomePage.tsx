import { useEffect, useState, type ReactNode } from 'react'
import { track } from '../lib/analytics'
import { useMe } from '../lib/me'
import { Icon, type IconName } from '../components/Icon'
import { ProductShot } from '../components/ProductShot'
import { marked } from '../components/ui'
import { fmtDay, t } from '../i18n'

/** A sample date (2026) in the page's language: "Nov 13". */
const day = (d: string, o?: Intl.DateTimeFormatOptions) => fmtDay(`2026-${d}`, o)

/** Visual for the load row: one load opened, the way the load panel shows it. */
function LoadVisual() {
  return (
    <div className="hv-card">
      <div className="hv-card-head"><div><small>{day('11-13')} · # LS-77001</small><b>Landstar</b><span>Aurora, CO → Dallas, TX</span></div><i className="hp-pill booked">{t('Booked')}</i></div>
      <div className="hv-kpis"><div><span>{t('Gross')}</span><b>$2,550</b></div><div><span>RPM</span><b>$3.29</b></div><div><span>{t('All-in RPM')}</span><b>$3.26</b></div></div>
      <div className="hv-lines">
        <div><span>{t('Truck')}</span><b>#101 · Arman K.</b></div>
        <div><span>{t('Loaded miles')}</span><b>775 mi <em>{t('from the map')}</em></b></div>
        <div><span>{t('Empty miles')}</span><b>6 mi <em>{t('from last drop in {city}', { city: 'Denver' })}</em></b></div>
        <div><span>{t('Linehaul + detention')}</span><b>$2,400 + $150</b></div>
      </div>
    </div>
  )
}

/** Visual for statements: the weekly statement a carrier receives. */
function StatementVisual() {
  return (
    <div className="hv-card hv-doc">
      <div className="hv-doc-head"><div><b>{t('Dispatch statement')}</b><small>{day('11-02')} – {day('11-08', { month: 'short', day: 'numeric', year: 'numeric' })}</small></div><div className="r"><small>{t('To')}</small><b>BEKU Trucking</b><small>MC-1188808</small></div></div>
      <table>
        <thead><tr><th>{t('Date')}</th><th>{t('Broker')}</th><th>{t('Lane')}</th><th className="r">{t('Gross')}</th></tr></thead>
        <tbody>
          <tr><td>{day('11-03')}</td><td>DG Global</td><td>Red Lion, PA → Altoona, IA</td><td className="r">$2,500</td></tr>
          <tr><td>{day('11-05')}</td><td>Buchanan</td><td>Timewell, IL → Salem, WV</td><td className="r">$1,700</td></tr>
          <tr><td>{day('11-06')}</td><td>Coyote</td><td>Dallas, TX → Atlanta, GA</td><td className="r">$2,450</td></tr>
        </tbody>
      </table>
      <div className="hv-doc-sum"><div><span>{t('Gross · 3 loads')}</span><b>$6,650</b></div><div><span>{t('Dispatch fee · {pct}', { pct: '8%' })}</span><b>$532.00</b></div><div className="due"><span>{t('Amount due')}</span><b>$532.00</b></div></div>
      <span className="hv-chip"><Icon name="download" size={13} />{t('Statement PDF')}</span>
    </div>
  )
}

/** Visual for payments: unpaid money by age, the overdue load on top. */
function PaymentsVisual() {
  return (
    <div className="hv-card">
      <div className="hv-aging">
        <div><span>{t('Not invoiced')}</span><b>$19,050</b></div>
        <div className="ok"><span>{t('On time')}</span><b>$10,450</b></div>
        <div className="warn"><span>{t('1–30 days late')}</span><b>$1,350</b></div>
        <div><span>{t('30+ days late')}</span><b>$0</b></div>
      </div>
      <div className="hv-rows">
        <div><span><b>Swift Logistics</b><small>{t('Invoiced {date}', { date: day('10-03') })}</small></span><em className="late">{t('{n} days late', { n: 12 })}</em><b>$1,350</b><i className="hv-btn">{t('Mark paid')}</i></div>
        <div><span><b>US Logistics</b><small>{t('Invoiced {date}', { date: day('11-01') })}</small></span><em>{t('due in {n} days', { n: 17 })}</em><b>$4,900</b><i className="hv-btn">{t('Mark paid')}</i></div>
        <div><span><b>Echo Global</b><small>{t('Invoiced {date}', { date: day('11-02') })}</small></span><em>{t('due in {n} days', { n: 18 })}</em><b>$2,350</b><i className="hv-btn">{t('Mark paid')}</i></div>
      </div>
    </div>
  )
}

/** Visual for lookup: the company card a search returns. */
function LookupVisual() {
  return (
    <div className="hv-card">
      <div className="hv-search"><Icon name="search" size={15} /><span>MC 1188808</span><i>{t('MC · USDOT · email · phone')}</i></div>
      <div className="hv-company">
        <div className="hv-company-head"><div><b>UZLAND LLC</b><small>USDOT 3550347 · MC-1188808 · Cincinnati, OH</small></div><i className="hp-pill paid">{t('Authorized')}</i></div>
        <div className="hv-badges">
          <span><Icon name="shield" size={13} />{t('SAFER: active')}</span><span><Icon name="file" size={13} />{t('BIPD {amount} on file', { amount: '$750,000' })}</span><span><Icon name="truck" size={13} />{t('2 power units')}</span>
        </div>
        <div className="hv-lines">
          <div><span>{t('Phone')}</span><b>(513) 913-2999</b></div>
          <div><span>{t('Authority granted')}</span><b>{fmtDay('2024-03-15', { month: 'short', year: 'numeric' })}</b></div>
          <div><span>{t('Same phone used by')}</span><b>{t('1 other company')}</b></div>
        </div>
      </div>
    </div>
  )
}

const ROWS: { eyebrow: string; title: string; text: string; points: string[]; visual: ReactNode }[] = [
  {
    eyebrow: t('Load management'), title: t('Every load, from booking to payment'),
    text: t('One board for the whole office, grouped by week. Miles fill in from the map, deadhead is counted from the truck’s last drop, and RPM is on every load.'),
    points: [t('Broker, load #, lane, truck and driver'), t('Detention, layover, TONU and lumper'), t('Import your history from Excel or CSV')], visual: <LoadVisual />,
  },
  {
    eyebrow: t('Carrier statements'), title: t('Bill every carrier in one click'),
    text: t('Set each carrier’s fee once — a percent of gross or a flat weekly amount. Every Monday the statement is ready to send as a PDF, and each dispatcher’s pay is counted.'),
    points: [t('Percent or flat weekly fee per carrier'), t('Accessorials and lumper handled correctly'), t('Factoring company printed on the statement')], visual: <StatementVisual />,
  },
  {
    eyebrow: t('Invoices & payments'), title: t('Know who owes you, and how late'),
    text: t('Net-30 terms are tracked from the invoice date. Unpaid money is grouped by age, overdue loads are flagged on the board, and marking a load paid takes one click.'),
    points: [t('Booked → In transit → Delivered → Invoiced → Paid'), t('Aging: on time, 1–30 and 30+ days late'), t('Export to Excel for your accountant')], visual: <PaymentsVisual />,
  },
  {
    eyebrow: t('Carrier & broker lookup'), title: t('Check any company before you work with it'),
    text: t('Search by MC, USDOT, email or phone. See operating authority, insurance on file, live SAFER status and fleet — and other companies using the same contact.'),
    points: [t('Authority and insurance history'), t('State registration, liens and courts'), t('Shared phones and emails exposed')], visual: <LookupVisual />,
  },
]

const STEPS: [string, string][] = [
  [t('Create your account'), t('Sign up with your work email. Free during beta, no credit card.')],
  [t('Add carriers and trucks'), t('Type an MC number — name, USDOT and phone fill in from FMCSA.')],
  [t('Run your week'), t('Log loads in seconds, send statements on Monday, track payments.')],
]

const PLAN = [
  t('Unlimited loads, carriers, trucks and dispatchers'), t('Weekly carrier statements (PDF) and dispatcher pay'), t('Invoices, payments and overdue tracking'),
  t('Company lookup by MC, USDOT, email or phone'), t('New MC leads every day with phone and email'), t('Import from Excel, CSV or Google Sheets'),
]

/** The pains a dispatch office lives with, and what HaulPanel does about each. */
const PAINS: [IconName, string, string, string][] = [
  ['dollar', t('Monday statements take half a day'), t('Copying loads into a template for every carrier, working out 8% of the gross, double-checking the math.'),
    t('Statements are ready every Monday: each carrier’s fee — percent or flat — and a PDF to send.')],
  ['clock', t('Unpaid loads slip through the cracks'), t('Invoices sit in email, nobody remembers which broker is 40 days late, and cash flow suffers.'),
    t('Every invoice is tracked against net-30. Overdue loads turn red on the board and in the totals.')],
  ['file', t('The spreadsheet only one person understands'), t('Rate per mile on a calculator, deadhead guessed, numbers that never match between dispatchers.'),
    t('Miles come from the map, deadhead from the truck’s last drop. RPM, gross and dispatcher pay add up on their own.')],
]

/** Questions: [English question (for analytics), question, answer]. */
const FAQ: [string, string, string][] = [
  ['Is HaulPanel really free?', t('Is HaulPanel really free?'),
    t('Yes. Everything is free for dispatch companies during the beta — no credit card and no limits on loads, carriers or trucks. We will tell you well in advance before any paid plan starts, and you can export all your data at any time.')],
  ['Can I bring my loads from Excel or Google Sheets?', t('Can I bring my loads from Excel or Google Sheets?'),
    t('Yes. Upload an .xlsx or .csv file, or paste straight from Google Sheets. HaulPanel recognizes the usual columns (date, broker, load #, origin, destination, rate, miles) and shows a preview before importing.')],
  ['Who can see my data?', t('Who can see my data?'),
    t('Only your company. Every account’s loads, carriers and statements are private to that account and are never shared or sold.')],
  ['Do I need to install anything?', t('Do I need to install anything?'),
    t('No. HaulPanel runs in the browser on a computer, tablet or phone. Sign up and your board is ready.')],
  ['What is a dispatch fee, and how is it counted?', t('What is a dispatch fee, and how is it counted?'),
    t('For each carrier you set either a percent of gross (for example 8%) or a flat weekly amount. HaulPanel applies it per week to that carrier’s loads, and puts it on the weekly statement.')],
  ['What data do Lookup and MC leads use?', t('What data do Lookup and MC leads use?'),
    t('Official FMCSA open data (carrier census, licensing and insurance) with live SAFER checks. HaulPanel is not affiliated with FMCSA or USDOT.')],
]

function Check({ children }: { children: ReactNode }) {
  return <li><Icon name="check" size={15} />{children}</li>
}

/** Primary call to action: solid button with an arrow that moves on hover. */
export function StartButton({ children = t('Start free'), big = true }: { children?: ReactNode; big?: boolean }) {
  // Signed in already: the same button opens your board instead of the sign-up.
  if (useMe()) return <a className={`hp-btn primary ${big ? '' : 'sm'}`} href="#/crm" data-track="open_board">{t('Open my board')}<Icon name="arrow" size={16} /></a>
  return <a className={`hp-btn primary ${big ? '' : 'sm'}`} href="#/crm?signup" data-track="start_free">{children}<Icon name="arrow" size={16} /></a>
}
/** The live demo board with sample data: try the product without signing up. */
function LiveDemoButton({ dark = false }: { dark?: boolean }) {
  return <a className={`hp-btn ${dark ? 'dark' : ''}`} href="#/crm?demo=1" data-track="live_demo"><span className="hp-play"><Icon name="play" size={11} /></span>{t('Open the live demo')}</a>
}

/** The 90-second product tour, in a window over the page; from there, the live demo or sign-up. */
function DemoVideo({ close }: { close: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [close])
  return (
    <div className="hp-video" role="dialog" aria-modal="true" aria-label={t('HaulPanel demo video')} onMouseDown={(e) => { if (e.target === e.currentTarget) close() }}>
      <div className="hp-video-box">
        <button className="hp-video-x" aria-label={t('Close')} onClick={close}>×</button>
        <video src="/haulpanel-demo.mp4" poster="/haulpanel-demo.jpg" controls autoPlay playsInline preload="auto"
          onEnded={() => track('demo_video_end')}
          onPause={(e) => { const v = e.currentTarget; if (!v.ended) track('demo_video_pause', { at: Math.round(v.currentTime) }) }} />
        <div className="hp-video-foot">
          <div><b>{t('HaulPanel in 90 seconds')}</b><span>{t('Loads, statements, payments, company lookup and new MC leads.')}</span></div>
          <div className="hp-video-cta">
            <a className="hp-btn sm" href="#/crm?demo=1" data-track="live_demo_from_video">{t('Try the live demo')}</a>
            <StartButton big={false} />
          </div>
        </div>
      </div>
    </div>
  )
}

/** Landing page: HaulPanel as a TMS for dispatch companies — the pain, the product, the proof, then the answers. */
export function HomePage({ backendOk }: { backendOk: boolean | null }) {
  void backendOk
  const [video, setVideo] = useState(false)
  const [open, setOpen] = useState<number | null>(0)
  const play = () => { track('demo_video'); setVideo(true) }
  // How far people read the page (once per milestone per visit), to see where they stop.
  useEffect(() => {
    const seen = new Set<number>()
    const onScroll = () => {
      const max = document.scrollingElement!.scrollHeight - innerHeight
      const pct = max > 0 ? (scrollY / max) * 100 : 100
      for (const m of [25, 50, 75, 100]) if (pct >= m - 2 && !seen.has(m)) { seen.add(m); track('home_scroll', { pct: m }) }
    }
    addEventListener('scroll', onScroll, { passive: true })
    return () => removeEventListener('scroll', onScroll)
  }, [])
  return (
    <div className="hp hp3">
      {video && <DemoVideo close={() => setVideo(false)} />}
      <section className="hp3-hero">
        <div className="hp3-hero-text">
          <span className="hp3-chip"><i />{t('Free TMS for truck dispatch companies')}</span>
          <h1>{marked(t('Your whole dispatch office *on one board*'), (s, k) => <span key={k}>{s}</span>)}</h1>
          <p className="hp-lead">
            {t('Loads, rate per mile, carrier fees, weekly statements and unpaid invoices — counted for you. Stop rebuilding the spreadsheet every Monday.')}
          </p>
          <div className="hp-cta">
            <StartButton>{t('Start your free TMS')}</StartButton>
            <a className="hp-btn" href="#/leads?go=1" data-track="get_leads"><span className="hp-play hp-zap"><Icon name="zap" size={12} /></span>{t('Get today’s MC leads')}</a>
          </div>
          <p className="hp-fine"><Icon name="check" size={14} />{t('Free during beta')}<Icon name="check" size={14} />{t('No credit card')}<Icon name="check" size={14} />{t('New MC leads included')}</p>
        </div>
        {/* The whole picture opens the tour; the play button sits where the eye lands first. */}
        <button type="button" className="hp3-shot" onClick={play} data-track="hero_tour" aria-label={t('Watch the 90-second tour of HaulPanel')}>
          <span className="hp3-frame" aria-hidden="true">
            <span className="hp3-bar"><i /><i /><i /><em>haulpanel.com · {t('Dispatch board')}</em></span>
            <ProductShot />
          </span>
          <span className="hp3-play" aria-hidden="true">
            <span className="hp3-play-btn"><Icon name="play" size={22} /></span>
            <span className="hp3-play-text"><b>{t('Watch the tour')}</b><small>{t('1:35 · with sound')}</small></span>
          </span>
        </button>
      </section>

      <section className="hp-section">
        <div className="hp-head">
          <p className="hp-kicker">{t('Sound familiar?')}</p>
          <h2>{t('Dispatching is hard enough without the paperwork')}</h2>
          <p>{t('HaulPanel takes the busywork off your dispatchers so they can spend the day booking loads.')}</p>
        </div>
        <div className="hp3-pains">
          {PAINS.map(([icon, pain, text, fix]) => (
            <div key={pain} className="hp3-pain">
              <span className="hp3-pain-icon"><Icon name={icon} size={18} /></span>
              <h3>{pain}</h3>
              <p>{text}</p>
              <div className="hp3-fix"><Icon name="check" size={15} /><span><b>{t('With HaulPanel:')}</b> {fix}</span></div>
            </div>
          ))}
        </div>
      </section>

      <section className="hp-section">
        <div className="hp-head">
          <p className="hp-kicker">{t('Platform')}</p>
          <h2>{t('Everything your dispatch office runs on')}</h2>
          <p>{t('Replace the load spreadsheet, the statement templates and the dozen browser tabs.')}</p>
        </div>
        <div className="hp-rows">
          {ROWS.map((r, i) => (
            <div key={r.title} className={`hp-row ${i % 2 ? 'flip' : ''}`}>
              <div className="hp-row-text">
                <p className="hp-kicker">{r.eyebrow}</p>
                <h3>{r.title}</h3>
                <p>{r.text}</p>
                <ul className="hp-list">{r.points.map((p) => <Check key={p}>{p}</Check>)}</ul>
              </div>
              <div className="hp-row-visual">{r.visual}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="hp-section">
        <div className="hp3-included">
          <div>
            <p className="hp-kicker">{t('Included')}</p>
            <h2>{t('Free tools that come with your board')}</h2>
            <p>{t('Open them from the board’s sidebar — no extra accounts, no extra tabs.')}</p>
          </div>
          <div className="hp3-tools">
            <div><span className="hp3-pain-icon"><Icon name="search" size={18} /></span><b>{t('Company lookup')}</b><small>{t('Check any carrier or broker by MC, USDOT, email or phone: authority, insurance, live SAFER status, related companies.')}</small></div>
            <div><span className="hp3-pain-icon"><Icon name="zap" size={18} /></span><b>{t('New MC leads')}</b><small>{t('Carriers and brokers that just got their FMCSA authority — 150+ a day — with phone and email, ready to export.')}</small></div>
            <div><span className="hp3-pain-icon"><Icon name="database" size={18} /></span><b>{t('Excel & Sheets import')}</b><small>{t('Bring your load history in a minute: upload a file or paste from Google Sheets, check the preview, import.')}</small></div>
          </div>
        </div>
      </section>

      <section className="hp-section">
        <div className="hp-head">
          <p className="hp-kicker">{t('Getting started')}</p>
          <h2>{t('Up and running before your next load')}</h2>
        </div>
        <ol className="hp-timeline">
          {STEPS.map(([title, text], i) => <li key={title}><span>{i + 1}</span><h3>{title}</h3><p>{text}</p></li>)}
        </ol>
      </section>

      <section className="hp-section">
        <div className="hp-plan">
          <div className="hp-plan-text">
            <p className="hp-kicker">{t('Pricing')}</p>
            <h2>{t('Free while we’re in beta')}</h2>
            <p>{t('Everything in HaulPanel is free for dispatch companies during the beta. No credit card, no limits on loads or carriers. Accounts for carriers and freight brokers are coming next.')}</p>
          </div>
          <div className="hp-plan-card">
            <div className="hp-plan-top"><span>{t('Dispatch company')}</span><b>$0</b><small>{t('per month during beta')}</small></div>
            <ul className="hp-list">{PLAN.map((p) => <Check key={p}>{p}</Check>)}</ul>
            <StartButton>{t('Create your free account')}</StartButton>
          </div>
        </div>
      </section>

      <section className="hp-section">
        <div className="hp-head">
          <p className="hp-kicker">{t('Questions')}</p>
          <h2>{t('Before you sign up')}</h2>
        </div>
        <div className="hp3-faq">
          {FAQ.map(([id, q, a], i) => (
            <div key={id} className={`hp3-q ${open === i ? 'open' : ''}`}>
              <button type="button" aria-expanded={open === i} onClick={() => { setOpen(open === i ? null : i); if (open !== i) track('faq_open', { q: id.slice(0, 40) }) }}>
                {q}<Icon name="chevron" size={18} />
              </button>
              {open === i && <p>{a}</p>}
            </div>
          ))}
        </div>
      </section>

      <section className="hp-final">
        <h2>{t('Run next week on HaulPanel')}</h2>
        <p>{t('Free during beta. Bring your loads from Excel, CSV or Google Sheets.')}</p>
        <div className="hp-cta center">
          <StartButton>{t('Create a free account')}</StartButton>
          <LiveDemoButton dark />
        </div>
        <button type="button" className="hp3-final-tour" onClick={play}><Icon name="play" size={12} />{t('Or watch the 90-second tour')}</button>
      </section>
    </div>
  )
}

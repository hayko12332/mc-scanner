import { Icon, type IconName } from './Icon'
import { useMe } from '../lib/me'
import { lp, t } from '../i18n'
import { LangSwitch } from '../i18n/LangSwitch'

interface Links { bot: string; group: string; support: string }
interface Item { label: string; href: string; icon?: IconName; tag?: string; external?: boolean }

const CHANNEL = 'https://t.me/MCScannerFMCSA'
/** Our listing on G2 (software reviews). */
const G2 = 'https://www.g2.com/products/haulpanel/reviews'

/** Dark site footer: brand and status, link columns, legal line. */
export function Footer({ telegram, backendOk }: { telegram: Links; lastLookup?: string; backendOk: boolean | null }) {
  const columns: { title: string; items: Item[] }[] = [
    {
      title: t('Product'),
      items: [
        { label: t('Dispatch TMS'), href: '#/crm', tag: 'Beta' },
        { label: t('MC number lookup'), href: lp('/mc-number-lookup') },
        { label: t('New MC leads'), href: lp('/new-mc-leads') },
        { label: t('MC scanner'), href: lp('/mc-scanner') },
        { label: t('Carrier directory'), href: lp('/carriers') },
        { label: t('Free trucking tools'), href: lp('/free-trucking-tools') },
        { label: t('Trucking services'), href: lp('/trucking-services') },
      ],
    },
    {
      title: t('Trucking companies'),
      items: [
        ['TX', t('In Texas')], ['CA', t('In California')], ['FL', t('In Florida')],
        ['IL', t('In Illinois')], ['GA', t('In Georgia')], ['NJ', t('In New Jersey')],
      ].map(([st, label]) => ({ label, href: lp(`/carriers/${st.toLowerCase()}`) })),
    },
    {
      title: t('Community'),
      items: [
        ...(telegram.bot ? [{ label: t('Telegram bot'), href: telegram.bot, external: true }] : []),
        ...(telegram.group ? [{ label: t('Dispatchers group'), href: telegram.group, external: true }] : []),
        { label: t('Updates channel'), href: CHANNEL, external: true },
        { label: t('HaulPanel on G2'), href: G2, external: true },
        { label: t('Suggest a feature'), href: '#/feedback' },
      ],
    },
    {
      title: t('Help'),
      items: [
        { label: 'support@haulpanel.com', href: 'mailto:support@haulpanel.com' },
        ...(telegram.support ? [{ label: t('Support in Telegram'), href: telegram.support, external: true }] : []),
        { label: 'FMCSA SAFER', href: 'https://safer.fmcsa.dot.gov/CompanySnapshot.aspx', external: true },
        { label: t('FMCSA open data'), href: 'https://data.transportation.gov/browse?q=fmcsa', external: true },
        { label: t('Privacy Policy'), href: '/privacy.html' },
        { label: t('Terms of Service'), href: '/terms.html' },
      ],
    },
  ]
  const me = useMe()
  const status = backendOk === false
    ? { cls: 'down', text: t('Data service is restarting') }
    : { cls: 'up', text: t('FMCSA data · updated daily') }

  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-top">
          <div className="footer-brand">
            <a href="#/" className="brand">
              <img src="/logo.svg" alt="" width="32" height="32" />
              <span className="brand-word">Haul<em>Panel</em></span>
            </a>
            <p>{t('The TMS for dispatch companies: loads, trucks, carrier statements and payments — plus company checks by MC or USDOT and new MC leads every day.')}</p>
            <span className={`footer-status ${status.cls}`}><i />{status.text}</span>
            <div className="footer-actions">
              {me ? <a className="btn primary" href="#/crm">{t('Open my board')}</a> : <a className="btn primary" href="#/crm?signup">{t('Free TMS')}</a>}
              {telegram.bot && (
                <a className="btn footer-tg" href={telegram.bot} target="_blank" rel="noopener"><Icon name="send" size={15} />{t('Open in Telegram')}</a>
              )}
            </div>
            <LangSwitch full />
          </div>
          {columns.map((c) => (
            <nav key={c.title} className="footer-col" aria-label={c.title}>
              <h2>{c.title}</h2>
              {c.items.map((i) => (
                <a key={i.label} href={i.href} {...(i.external ? { target: '_blank', rel: 'noopener' } : {})}>
                  {i.label}
                  {i.tag && <span className={`footer-tag ${i.tag === 'New' ? '' : 'soon'}`}>{i.tag === 'Beta' ? t('Beta') : i.tag}</span>}
                  {i.external && <Icon name="arrow" size={12} className="ext" />}
                </a>
              ))}
            </nav>
          ))}
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} HaulPanel</span>
          <span>{t('Data from FMCSA open data and SAFER. Not affiliated with FMCSA or USDOT.')} {t('Places:')} <a href="https://www.geonames.org" target="_blank" rel="noreferrer">GeoNames</a> (CC BY 4.0), {t('maps © OpenStreetMap.')}</span>
          <span>{t('We record anonymous usage (pages opened, searches) to improve the service.')}</span>
        </div>
      </div>
      <div className="footer-mark" aria-hidden="true">HAULPANEL</div>
    </footer>
  )
}

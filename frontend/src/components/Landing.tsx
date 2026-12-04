import type { CSSProperties } from 'react'
import { Icon } from './Icon'
import { marked } from './ui'
import { t } from '../i18n'

const delay = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties

/** Three steps joined by a line, each with a small piece of the real interface. */
export function HowItWorks() {
  return (
    <section className="section">
      <div className="section-head reveal">
        <span className="eyebrow">{t('How it works')}</span>
        <h2>{t('From an MC number to a call list in under a minute')}</h2>
        <p>{t('No spreadsheets to merge — the scanner does the checking for you.')}</p>
      </div>
      <div className="steps">
        <div className="step reveal">
          <div className="step-visual">
            <div className="mock-label">{t('Start from MC')}</div>
            <div className="mock-field">1000000<span className="caret" /></div>
          </div>
          <div className="step-num">01</div>
          <h3>{t('Pick a starting MC')}</h3>
          <p>{t('Enter any MC number or keep the default. The scanner walks MC, MC+1, MC+2 and so on.')}</p>
        </div>
        <div className="step reveal" style={delay(120)}>
          <div className="step-visual">
            <div className="mock-live"><span className="pulse" /> {t('Checking MC {range}', { range: '1000100 – 1000199' })}</div>
            <div className="progress"><i /></div>
            <div className="mock-count">{marked(t('*16* carriers found · *6* rejected by SAFER'), (s, k) => <b key={k}>{s}</b>)}</div>
          </div>
          <div className="step-num">02</div>
          <h3>{t('Press Start')}</h3>
          <p>{t('Only authorized carriers with a phone and email are kept — each one re-checked on SAFER live.')}</p>
        </div>
        <div className="step reveal" style={delay(240)}>
          <div className="step-visual">
            <div className="mock-actions">
              <span className="mock-btn primary"><Icon name="download" size={14} />CSV</span>
              <span className="mock-btn"><Icon name="phone" size={14} />{t('Copy phones')}</span>
            </div>
            <div className="mock-toast"><Icon name="check" size={14} />{t('Copied: 31 phones')}</div>
          </div>
          <div className="step-num">03</div>
          <h3>{t('Call or export')}</h3>
          <p>{t('Click any phone or email to copy it, copy them all at once, or export to Excel or your dialer.')}</p>
        </div>
      </div>
      <SectionCta note={t('Free account · takes about a minute')} />
    </section>
  )
}

/** Centered call to action under a landing section. */
export function SectionCta({ note, label = t('Get new MC leads') }: { note?: string; label?: string }) {
  return (
    <div className="section-cta reveal">
      <a className="btn primary big glow" href="#/leads?go=1"><Icon name="zap" size={16} />{label}</a>
      {note && <span>{note}</span>}
    </div>
  )
}

/** Closing band before the footer. */
export function FinalCta() {
  return (
    <section className="final-cta reveal">
      <div className="final-glow" aria-hidden="true" />
      <span className="eyebrow dark">{t('Free account')}</span>
      <h2>{marked(t('Start calling new carriers *today*'), (s, k) => <span key={k} className="hl">{s}</span>)}</h2>
      <p>{t('150+ carriers get their operating authority every day. Most of them don’t have a dispatcher yet.')}</p>
      <div className="final-actions">
        <a className="btn primary big glow" href="#/leads?go=1"><Icon name="zap" size={16} />{t('Get new MC leads')}</a>
        <a className="btn big ghost" href="#/lookup"><Icon name="search" size={16} />{t('Check a company')}</a>
      </div>
      <ul className="trust">
        <li><Icon name="database" size={15} />{t('Official FMCSA data')}</li>
        <li><Icon name="refresh" size={15} />{t('Updated daily')}</li>
        <li><Icon name="download" size={15} />{t('Excel, CSV & contacts export')}</li>
      </ul>
    </section>
  )
}

const ROWS: [string, string, string][] = [
  ['B•••• Express LLC', 'MC-1000012', 'TX'],
  ['S•••• Trucking Inc', 'MC-1000047', 'IL'],
  ['M•••• Logistics LLC', 'MC-1000083', 'GA'],
]

/** Bento grid of features; the big cards carry a small preview of what you get. */
export function FeatureBento() {
  return (
    <section className="section">
      <div className="section-head reveal">
        <span className="eyebrow">{t('Features')}</span>
        <h2>{t('Everything you need to vet a carrier')}</h2>
        <p>{t('One free tool instead of a dozen tabs with SAFER, L&I and state registries.')}</p>
      </div>
      <div className="bento">
        <article className="tile wide reveal">
          <div className="tile-icon"><Icon name="scan" /></div>
          <h3>{t('MC scanner')}</h3>
          <p>{t('Walks MC numbers one by one and keeps only authorized carriers — no brokers — with a phone and email.')}</p>
          <div className="mini-table">
            {ROWS.map(([name, mc, st]) => (
              <div key={mc} className="mini-row">
                <b>{name}</b>
                <span>{mc}</span>
                <span>{st}</span>
                <span className="pill pill-ok">{t('AUTHORIZED')} ✓</span>
              </div>
            ))}
          </div>
        </article>

        <article className="tile accent reveal" style={delay(100)}>
          <div className="tile-icon"><Icon name="shield" /></div>
          <h3>{t('Live SAFER check')}</h3>
          <p>{t('Every carrier is re-checked on SAFER in real time, so you never call a company whose authority is gone.')}</p>
          <div className="shield-badge"><Icon name="check" size={28} /></div>
        </article>

        <article className="tile reveal">
          <div className="tile-icon"><Icon name="search" /></div>
          <h3>{t('Company lookup')}</h3>
          <p>{t('Check any company by MC, USDOT, email or phone — and see other companies sharing the same contact.')}</p>
          <div className="mini-search"><Icon name="search" size={14} />MC-1000012<span className="mini-chip">{t('1 company')}</span></div>
        </article>

        <article className="tile wide reveal" style={delay(100)}>
          <div className="tile-icon"><Icon name="file" /></div>
          <h3>{t('Insurance & public records')}</h3>
          <p>{t('Active insurance and policy history, state business registration, UCC liens and court links in one card.')}</p>
          <div className="mini-kv">
            <div><span>{t('BIPD on file')}</span><b>$750,000</b></div>
            <div><span>{t('Cargo')}</span><b>{t('Not required')}</b></div>
            <div><span>{t('State registration')}</span><b className="ok">{t('Active')}</b></div>
            <div><span>{t('UCC liens')}</span><b>{t('Search')} →</b></div>
          </div>
        </article>

        <article className="tile reveal">
          <div className="tile-icon"><Icon name="download" /></div>
          <h3>{t('Copy & export')}</h3>
          <p>{t('Copy all phones or emails in one click, or export to Excel, Google Sheets, CSV or phone contacts.')}</p>
        </article>

        <article className="tile wide telegram reveal" style={delay(100)}>
          <div className="tile-icon"><Icon name="send" /></div>
          <h3>{t('Also in Telegram')}</h3>
          <p>{t('The same scanner and lookup inside Telegram, plus support and updates — right where dispatchers already work.')}</p>
          <a className="btn tg-cta" href="https://t.me/MCUSDOTScannerbot" target="_blank" rel="noopener">
            <Icon name="send" size={16} />{t('Open {bot}', { bot: '@MCUSDOTScannerbot' })}
          </a>
        </article>
      </div>
      <SectionCta note={t('See who got authority this week')} />
    </section>
  )
}

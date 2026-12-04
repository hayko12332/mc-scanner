import { useEffect, useState } from 'react'
import { Loading, SkLines } from './Skeleton'
import { api } from '../api'
import { track } from '../lib/analytics'
import { formatDate } from '../lib/format'
import { t } from '../i18n'
import { fillIn } from './LeadsPanel'
import { STATES } from '../lib/states'
import type { RegistryResult, StateEntity } from '../types'
import { DetailBox, KeyValues, Pill } from './ui'

const courtListener = (name: string) =>
  `https://www.courtlistener.com/?${new URLSearchParams({ q: `"${name}"`, type: 'r' })}`
const openCorporates = (state: string, name: string) =>
  `https://opencorporates.com/companies/us_${state.toLowerCase()}?${new URLSearchParams({ q: name })}`

function Ext({ href, children }: { href: string; children: string }) {
  return <a href={href} target="_blank" rel="noopener noreferrer">{children} ↗</a>
}

function EntityCard({ e }: { e: StateEntity }) {
  return (
    <div className="entity">
      <div className="entity-head">
        <b>{e.name}</b>{' '}
        <Pill tone={e.active ? 'ok' : e.active === false ? 'bad' : 'warn'}>{e.status || t('Unknown status')}</Pill>{' '}
        {!e.exact && <span className="muted small-text">{t('similar name')}</span>}
      </div>
      <KeyValues items={[
        [t('Type'), e.type],
        [t('Formed'), formatDate(e.formed)],
        ['ID', e.id],
        [t('Address'), e.address],
        [t('People'), e.people.join('; ')],
        [t('Email'), e.email],
        [t('Details'), e.detailsUrl && <Ext href={e.detailsUrl}>{t('State record')}</Ext>],
      ]} />
    </div>
  )
}

function StateRegistry({ state, name }: { state: string; name: string }) {
  const [result, setResult] = useState<RegistryResult | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const ctrl = new AbortController()
    setResult(null)
    setError('')
    api.registry(state, name, ctrl.signal).then(setResult, (e: Error) => !ctrl.signal.aborted && setError(e.message))
    return () => ctrl.abort()
  }, [state, name])

  const searching = t('Searching the {state} registry…', { state: STATES[state].name })
  if (error) return <p className="error">{t('Could not load: {error}', { error })}</p>
  if (!result) return <Loading label={searching}><p className="muted sk-caption">{searching}</p><SkLines lines={2} /></Loading>
  if (!result.supported) {
    return <p className="muted">{t('{state} publishes no free registry data feed — use the links below.', { state: STATES[state].name })}</p>
  }
  return (
    <>
      {result.entities.length
        ? result.entities.map((e) => <EntityCard key={e.id + e.name} e={e} />)
        : <p className="muted">{t('No company starting with this name in the {state} registry.', { state: STATES[state].name })}</p>}
      <p className="note">
        {t('Source: {source}.', { source: result.source })}{result.truncated && ` ${t('Only the first matches are shown.')}`}
      </p>
    </>
  )
}

interface Props {
  name: string
  state: string
  officers: string[]
}

/** State registration, UCC liens and court records for a company. */
export function PublicRecords({ name, state, officers }: Props) {
  const [st, setSt] = useState(STATES[state] ? state : 'DE')
  const links = STATES[st]

  return (
    <div className="detail-grid public-records">
      <DetailBox title={t('State business registration')}>
        <label className="field inline-field">
          {t('State')}
          <select value={st} onChange={(e) => {
            setSt(e.target.value)
            track('registry_state', { state: e.target.value })
          }}>
            {Object.entries(STATES).map(([code, s]) => <option key={code} value={code}>{s.name}</option>)}
          </select>
        </label>
        <StateRegistry state={st} name={name} />
        <p className="links">
          <Ext href={links.business}>{t('{state} Secretary of State', { state: links.name })}</Ext>
          <Ext href={openCorporates(st, name)}>OpenCorporates</Ext>
        </p>
        <p className="note">{t('Many trucking companies are formed in another state (often Wyoming or Delaware) — switch the state above.')}</p>
      </DetailBox>

      <DetailBox title={t('Liens (UCC filings)')}>
        <p>
          {fillIn(t('Search the debtor name {name} in the {state} UCC index. Factoring companies, truck lenders and leasing companies file UCC-1 liens against a carrier’s receivables and equipment.', { state: links.name }), { name: <b>{name}</b> })}
        </p>
        <p className="links"><Ext href={links.ucc}>{t('{state} UCC search', { state: links.name })}</Ext></p>
        <p className="note">{t('There is no free nationwide UCC search; some states charge a small fee or require an account.')}</p>
      </DetailBox>

      <DetailBox title={t('Courts & bankruptcy')}>
        <p className="links">
          <Ext href={courtListener(name)}>{`CourtListener: ${name}`}</Ext>
          {officers.map((o) => <Ext key={o} href={courtListener(o)}>{`CourtListener: ${o}`}</Ext>)}
          <Ext href="https://pcl.uscourts.gov/pcl/index.jsf">PACER Case Locator</Ext>
        </p>
        <p className="note">
          {t('CourtListener is free and covers federal and bankruptcy dockets that someone has already pulled from PACER, so it is not complete. PACER is complete but needs an account ($0.10 per page, waived under $30 a quarter). State court cases are only on each state’s own court site.')}
        </p>
      </DetailBox>
    </div>
  )
}

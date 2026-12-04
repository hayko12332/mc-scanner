import { useEffect, useState } from 'react'
import { Loading, SkLines } from './Skeleton'
import { api } from '../api'
import { formatDate, formatMoney } from '../lib/format'
import { t } from '../i18n'
import type { Insurance, Policy } from '../types'

// Insurance rarely changes within a session; load each MC once.
const cache = new Map<number, Promise<Insurance>>()
const loadInsurance = (mc: number) => {
  if (!cache.has(mc)) cache.set(mc, api.insurance(mc).catch((e) => { cache.delete(mc); throw e }))
  return cache.get(mc)!
}

/** Policies as compact cards (no horizontal scrolling, works in narrow columns and on phones). */
function PolicyTable({ policies, lastColumn }: { policies: Policy[]; lastColumn: 'Posted' | 'Reason' }) {
  return (
    <div className="policy-list">
      {policies.map((p, i) => (
        <div key={`${p.policyNumber}-${i}`} className="policy">
          <div className="policy-top">
            <b>{p.type || '—'}</b>
            <span className="policy-amt">
              {formatMoney(p.amount)}{p.underlying ? ` ${t('(underlying {amount})', { amount: formatMoney(p.underlying) })}` : ''}
            </span>
          </div>
          <div className="policy-co">{p.company || '—'}</div>
          <div className="policy-meta">
            <span>{t('Policy')} <b>{p.policyNumber || '—'}</b></span>
            <span>{t('Effective')} <b>{formatDate(p.effectiveDate)}</b></span>
            {p.cancelledDate && <span>{t('Cancelled')} <b>{formatDate(p.cancelledDate)}</b></span>}
            {lastColumn === 'Posted'
              ? <span>{t('Posted')} <b>{formatDate(p.postedDate)}</b></span>
              : p.reason && <span>{t('Reason')} <b>{p.reason}</b></span>}
          </div>
        </div>
      ))}
    </div>
  )
}

export function InsurancePanel({ mc }: { mc: number }) {
  const [insurance, setInsurance] = useState<Insurance | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    loadInsurance(mc).then(
      (data) => live && setInsurance(data),
      (e: Error) => live && setError(e.message),
    )
    return () => { live = false }
  }, [mc])

  if (error) return <div className="muted">{t('Could not load: {error}', { error })}</div>
  if (!insurance) return <Loading label={t('Loading insurance…')}><SkLines lines={3} /></Loading>
  return (
    <div>
      {insurance.current.length
        ? <PolicyTable policies={insurance.current} lastColumn="Posted" />
        : <div className="muted">{t('No active policies.')}</div>}
      <p className="note">
        {insurance.source === 'Motus'
          ? t('Source: Motus (current FMCSA system).')
          : t('Source: legacy L&I file — it has received no new filings since May 2026, so this may be out of date.')}
      </p>
      {insurance.past.length > 0 && (
        <details className="past-policies">
          <summary>{t('Past policies ({n})', { n: insurance.past.length })}</summary>
          <PolicyTable policies={insurance.past} lastColumn="Reason" />
        </details>
      )}
    </div>
  )
}

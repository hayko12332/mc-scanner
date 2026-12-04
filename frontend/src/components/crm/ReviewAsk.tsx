import { useEffect, useState } from 'react'
import { Icon } from '../Icon'
import { track } from '../../lib/analytics'
import { t } from '../../i18n'

/** G2's "write a review" page for HaulPanel. */
export const G2_REVIEW_URL = 'https://www.g2.com/products/haulpanel/take_survey'
const KEY = 'haulpanel.g2Review'
/** A board with this many loads is in real use: its people can tell others what it is like. */
export const REVIEW_AFTER_LOADS = 10
const LATER_MS = 14 * 24 * 3600_000

/** Shown unless this browser said "done" or "later" (for two weeks). */
function wanted(): boolean {
  try {
    const v = localStorage.getItem(KEY) ?? ''
    if (v === 'done') return false
    if (v.startsWith('later:')) return Date.now() - Number(v.slice(6)) > LATER_MS
    return true
  } catch { return false }
}
function remember(v: string) { try { localStorage.setItem(KEY, v) } catch { /* asks again next time */ } }

/** A quiet line above the board asking people who really use HaulPanel for a review on G2 (no reward offered). */
export function ReviewAsk({ loads }: { loads: number }) {
  const [show, setShow] = useState(() => loads >= REVIEW_AFTER_LOADS && wanted())
  useEffect(() => { if (loads >= REVIEW_AFTER_LOADS && wanted()) setShow(true) }, [loads])
  useEffect(() => { if (show) track('g2_ask_view', { loads }) }, [show]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!show) return null
  const close = (how: 'done' | 'later' | 'no') => {
    track('g2_ask_click', { how })
    remember(how === 'later' ? `later:${Date.now()}` : 'done')
    setShow(false)
  }
  return (
    <div className="w-review" role="note">
      <span className="w-review-stars" aria-hidden="true">★★★★★</span>
      <span><b>{t('How is HaulPanel working for you?')}</b> {t('A short review on G2 helps other dispatchers find us — and tells us what to fix.')}</span>
      <a className="btn primary" href={G2_REVIEW_URL} target="_blank" rel="noopener" onClick={() => close('done')}>
        {t('Write a review')}<Icon name="arrow" size={14} />
      </a>
      <button className="w-link" onClick={() => close('later')}>{t('Later')}</button>
      <button className="w-review-x" aria-label={t('Don’t ask again')} title={t('Don’t ask again')} onClick={() => close('no')}>×</button>
    </div>
  )
}

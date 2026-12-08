// Usage analytics: events are queued and sent in small batches to /api/analytics/events.
// Failures are ignored — analytics must never get in the way of using the site.
import { telegramInitData } from './telegram'

type Props = Record<string, string | number | boolean | null>
interface QueuedEvent { event: string; props: Props; path: string; at: string }

const FLUSH_MS = 4000
const ENDPOINT = '/api/analytics/events'

const randomId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36)

function storedId(storage: () => Storage, key: string): string {
  try {
    let id = storage().getItem(key)
    if (!id) {
      id = randomId()
      storage().setItem(key, id)
    }
    return id
  } catch {
    return randomId()
  }
}

const visitorId = storedId(() => localStorage, 'mcScanner.visitor')
const sessionId = storedId(() => sessionStorage, 'mcScanner.session')
/** Anonymous id of this browser, also attached to suggestions. */
export const currentVisitorId = () => visitorId
let queue: QueuedEvent[] = []
let timer: ReturnType<typeof setTimeout> | undefined

function payload(events: QueuedEvent[]) {
  return JSON.stringify({
    visitorId,
    sessionId,
    referrer: document.referrer,
    tgInitData: telegramInitData(),
    events,
  })
}

function flush(useBeacon = false) {
  clearTimeout(timer)
  timer = undefined
  if (!queue.length) return
  const body = payload(queue.splice(0, 50))
  if (useBeacon && navigator.sendBeacon?.(ENDPOINT, new Blob([body], { type: 'application/json' }))) return
  void fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true })
    .catch(() => {})
  if (queue.length) flush(useBeacon)
}

let account: Props = {}
/** After sign-in to the TMS: every event carries the account's user id, so what each sign-up does can be followed. */
export function setAnalyticsUser(uid: number | null, role = ''): void {
  account = uid ? { crm_uid: uid, crm_role: role } : {}
}

/**
 * Key actions also go to Google Tag Manager (GA4 is configured there), under GA's own names where one exists.
 * Only these, and only the listed props: never emails, phones, MC numbers or search text.
 */
const TO_GOOGLE: Record<string, { name: string; keep: string[] }> = {
  crm_signup: { name: 'sign_up', keep: [] },
  crm_google_signup: { name: 'sign_up', keep: ['from'] },
  crm_sign_in: { name: 'login', keep: [] },
  page_view: { name: 'virtual_page_view', keep: ['page'] },
  leads_start: { name: 'leads_start', keep: ['days', 'kind'] },
  leads_after_signup: { name: 'leads_after_signup', keep: ['days'] },
  scan_start: { name: 'scan_start', keep: ['kind'] },
  lookup: { name: 'lookup', keep: ['type', 'results'] },
  tool_gate: { name: 'signup_prompt', keep: ['tool'] },
  tool_gate_click: { name: 'signup_prompt_click', keep: ['tool', 'how'] },
  start_choice: { name: 'start_choice', keep: ['choice'] },
  first_step: { name: 'first_step', keep: ['step'] },
  example_board: { name: 'example_board', keep: [] },
  crm_demo: { name: 'demo_open', keep: [] },
  copy_all: { name: 'copy_all', keep: ['what', 'count'] },
}
declare global { interface Window { dataLayer?: unknown[] } }

function toGoogle(event: string, props: Props) {
  const m = TO_GOOGLE[event]
  if (!m || !window.dataLayer) return // no Tag Manager on this page (development, blocked)
  const out: Record<string, unknown> = { event: m.name }
  if (event === 'crm_signup') out.method = 'email'
  if (event === 'crm_google_signup' || event === 'crm_sign_in') out.method = event === 'crm_google_signup' ? 'google' : 'any'
  for (const k of m.keep) if (props[k] !== undefined) out[k] = props[k]
  if (event === 'page_view') out.page_location = location.href
  window.dataLayer.push(out)
}

/** Record something the user did. Keep props small: they are stored as-is. */
export function track(event: string, props: Props = {}): void {
  try { toGoogle(event, props) } catch { /* never let Google break our own analytics */ }
  queue.push({ event, props: { ...account, ...props }, path: location.hash || '#/', at: new Date().toISOString() })
  if (queue.length >= 20) flush()
  else timer ??= setTimeout(flush, FLUSH_MS)
}

/** Send what is queued when the tab is hidden or closed, and record clicks on external links. */
export function initAnalytics(): void {
  addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush(true))
  addEventListener('pagehide', () => flush(true))
  document.addEventListener('click', (e) => {
    const marked = (e.target as Element | null)?.closest?.('[data-track]') as HTMLElement | null
    if (marked) track('click', { what: marked.dataset.track ?? '', page: location.hash.split('?')[0] || '#/' })
    const a = (e.target as Element | null)?.closest?.('a[href^="http"]') as HTMLAnchorElement | null
    if (a) track('outbound', { host: new URL(a.href).host, label: (a.textContent ?? '').trim().slice(0, 60) })
  }, { capture: true })
}

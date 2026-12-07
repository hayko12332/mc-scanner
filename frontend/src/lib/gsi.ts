// Google Identity Services ("Sign in with Google"): the script is loaded on first use, in the page's language.
import { HTML_LANG, LANG, t } from '../i18n'

export interface GoogleId {
  initialize(o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string }): void
  renderButton(el: HTMLElement, o: Record<string, unknown>): void
}
declare global {
  interface Window { google?: { accounts: { id: GoogleId } } }
}

const GSI = `https://accounts.google.com/gsi/client?hl=${HTML_LANG[LANG]}`

export function loadGsi(): Promise<GoogleId> {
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

/** Google sign-in doesn't work inside Telegram's in-app browser. */
export const inTelegram = () => document.documentElement.classList.contains('in-telegram')

// The app's language: English, Spanish (Latin America) or Russian.
//
// The language is part of the address — /es/…, /ru/… — and fixed for the life of the page: switching language
// reloads the page under the other prefix. So `t()` is a plain function (no React context): call it anywhere —
// components, hooks, lib code. The English text itself is the key; dictionaries live in ./dict/<group>.ts.
//
// Someone who once chose Spanish or Russian and opens an English address is moved to their language (see
// `followSavedLanguage`, run before the app starts). Search engines never have a saved choice, so they always see
// the language the address says.
//
// The dictionaries are loaded only on Spanish and Russian pages (`loadLanguage`, awaited before the app's modules
// run), so English visitors never download them.

export type Lang = 'en' | 'es' | 'ru'
export const LANGS: readonly Lang[] = ['en', 'es', 'ru']
export const LANG_NAMES: Record<Lang, string> = { en: 'English', es: 'Español', ru: 'Русский' }
export const LANG_SHORT: Record<Lang, string> = { en: 'EN', es: 'ES', ru: 'RU' }
export const HTML_LANG: Record<Lang, string> = { en: 'en', es: 'es-419', ru: 'ru' }
/** Locale for numbers and dates. */
export const LOCALE: Record<Lang, string> = { en: 'en-US', es: 'es-419', ru: 'ru-RU' }

const SAVED = 'hp.lang'

/** "/es/mc-number-lookup" → { lang: 'es', path: '/mc-number-lookup' }. */
export function splitLang(pathname: string): { lang: Lang; path: string } {
  const m = /^\/(es|ru)(?=\/|$)/.exec(pathname)
  if (!m) return { lang: 'en', path: pathname }
  return { lang: m[1] as Lang, path: pathname.slice(m[0].length) || '/' }
}

/** This page's language, from its address. */
export const LANG: Lang = typeof location === 'undefined' ? 'en' : splitLang(location.pathname).lang
/** This page's path without the language prefix ("/ru/mc-scanner" → "/mc-scanner"). */
export const BASE_PATH: string = typeof location === 'undefined' ? '/' : splitLang(location.pathname).path

/**
 * The address of an internal link in a language, keeping its ?query and #hash:
 * ("es", "/#/crm?signup") → "/es#/crm?signup"; ("ru", "/help/x") → "/ru/help/x". Files, /api/ and external links stay.
 */
export function localPath(lang: Lang, href: string): string {
  if (lang === 'en' || !href.startsWith('/') || href.startsWith('//')) return href
  const i = href.search(/[?#]/)
  const p = i < 0 ? href : href.slice(0, i)
  const tail = i < 0 ? '' : href.slice(i)
  if (p.startsWith('/api/') || /\.[a-z0-9]{2,5}$/i.test(p) || /^\/(es|ru)(\/|$)/.test(p)) return href
  return `/${lang}${p === '/' ? '' : p}${tail}`
}

/** An internal link in the page's language. Use for every <a href="/…"> to a site page. */
export const lp = (href: string) => localPath(LANG, href)

/** Keys asked for that have no translation (shown in the console in development). */
const missing = new Set<string>()

/**
 * This page's dictionary (empty in English). A top-level await: in Spanish and Russian every module that imports
 * this one waits until the dictionary has loaded, so t() calls made while modules load already translate. In
 * English nothing is awaited and nothing extra is downloaded.
 */
const DICT: Record<string, string> = LANG === 'en' ? {} : (await import('./dict/index.ts')).DICT[LANG]

/**
 * Translate: t('Save') → 'Guardar'. `{name}` placeholders are filled from `vars` after translation, so the word
 * order can differ per language: t('{n} loads this week', { n: 5 }).
 */
export function t(s: string, vars?: Record<string, string | number>): string {
  let out = s
  if (LANG !== 'en') {
    const hit = DICT[s]
    if (hit === undefined) {
      if (import.meta.env.DEV && !missing.has(s)) { missing.add(s); console.warn(`[i18n ${LANG}] missing: ${JSON.stringify(s)}`) }
    } else out = hit
  }
  // {name}, and {/b}-style closing markers.
  return vars ? out.replace(/\{(\/?\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : out
}

const rules = new Intl.PluralRules(LOCALE[LANG])
/**
 * The right form for a count, in this page's language. Give the English forms; they are translated as keys:
 * tn(3, '{n} load', '{n} loads') → "3 cargas" / "3 груза". In the dictionary, the plural key ("{n} loads") may hold
 * Russian forms separated by "|" — one|few|many: "{n} груз|{n} груза|{n} грузов".
 */
export function tn(n: number, one: string, other: string, vars?: Record<string, string | number>): string {
  const v = { n: n.toLocaleString(LOCALE[LANG]), ...vars }
  if (LANG === 'en') return t(n === 1 ? one : other, v)
  const k = rules.select(n)
  if (LANG === 'ru') {
    const forms = t(other).split('|')
    if (forms.length === 3) {
      const f = k === 'one' ? forms[0] : k === 'few' ? forms[1] : forms[2]
      return f.replace(/\{(\w+)\}/g, (m, key: string) => (key in v ? String(v[key as keyof typeof v]) : m))
    }
  }
  return t(k === 'one' ? one : other, v)
}

/** Numbers and dates in this page's language. */
export const fmtNum = (n: number, o?: Intl.NumberFormatOptions) => n.toLocaleString(LOCALE[LANG], o)
export const fmtDay = (d: Date | string, o: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  (typeof d === 'string' ? new Date(d.length === 10 ? `${d}T12:00:00` : d) : d).toLocaleDateString(LOCALE[LANG], o)

/** Remember a language and open the same page in it. */
export function switchLang(l: Lang) {
  try { localStorage.setItem(SAVED, l) } catch { /* private mode: still switch */ }
  location.href = localPath(l, BASE_PATH) + location.search + location.hash
}

/**
 * Before the app starts: someone who chose Spanish or Russian before and opens an English address goes to the
 * same page in their language. Returns true when it is moving to another address (do not render).
 */
export function followSavedLanguage(): boolean {
  if (LANG !== 'en') {
    try { localStorage.setItem(SAVED, LANG) } catch { /* ignore */ }
    return false
  }
  let saved: string | null = null
  try { saved = localStorage.getItem(SAVED) } catch { /* ignore */ }
  if (saved !== 'es' && saved !== 'ru') return false
  // Pages that are not the app (driver photo links, tracking links) keep their address.
  if (/^#\/(track|upload)\//.test(location.hash)) return false
  location.replace(localPath(saved, BASE_PATH) + location.search + location.hash)
  return true
}

if (typeof document !== 'undefined') document.documentElement.lang = HTML_LANG[LANG]

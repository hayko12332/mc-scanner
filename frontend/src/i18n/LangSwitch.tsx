import { LANG, LANG_NAMES, LANG_SHORT, LANGS, switchLang, t, type Lang } from '.'

/**
 * Language switcher: EN · ES · RU. `full` shows the names (English · Español · Русский), e.g. in a footer or settings.
 * Choosing a language remembers it and reloads the same page in that language.
 */
export function LangSwitch({ full = false, className = '' }: { full?: boolean; className?: string }) {
  return (
    <span className={`lang-switch ${full ? 'full' : ''} ${className}`} role="group" aria-label={t('Language')}>
      {LANGS.map((l: Lang) => (
        <button
          key={l}
          type="button"
          lang={l}
          className={l === LANG ? 'on' : ''}
          aria-pressed={l === LANG}
          title={LANG_NAMES[l]}
          onClick={() => l !== LANG && switchLang(l)}
        >
          {full ? LANG_NAMES[l] : LANG_SHORT[l]}
        </button>
      ))}
    </span>
  )
}

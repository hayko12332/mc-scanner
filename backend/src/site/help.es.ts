import type { Dict } from './i18n.js';
import type { Article } from './help.js';

// Help articles in Latin-American Spanish: the same keys and shape as HELP in help.ts.
// null = not translated yet (the English article is shown).

export const HELP_ES: Record<string, Article> | null = null;

/** The help pages' own words (English → translation). */
export const UI_ES: Dict['es'] = {};

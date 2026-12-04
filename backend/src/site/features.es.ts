import type { Dict } from './i18n.js';
import type { Feature } from './features.js';

// Feature pages in Latin-American Spanish: the same keys and shape as FEATURES in features.ts.
// null = not translated yet (the English page is shown).

export const FEATURES_ES: Record<string, Feature> | null = null;

/** The page frame's own words (English → translation). */
export const UI_ES: Dict['es'] = {};

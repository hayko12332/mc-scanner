import type { Dict } from './i18n.js';
import type { Feature } from './features.js';

// Feature pages in Russian: the same keys and shape as FEATURES in features.ts.
// null = not translated yet (the English page is shown).

export const FEATURES_RU: Record<string, Feature> | null = null;

/** The page frame's own words (English → translation). */
export const UI_RU: Dict['ru'] = {};

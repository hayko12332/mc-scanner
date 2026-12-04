import type { Dict } from './i18n.js';
import type { FreePage } from './free.kit.js';

// The free tools and guides (FREE in free.ts) in Latin-American Spanish: the same paths as keys, the same shape, the same form
// field keys (data-k) and script logic — only the words change. null = not translated yet (English is shown).

export const FREE_ES: Record<string, FreePage> | null = null;

/** The free pages' own words (free.ts render: hub, services, "Services that help"…): English → translation. */
export const UI_ES: Dict['es'] = {};

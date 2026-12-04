import type { Dict } from './i18n.js';
import type { PricingCopy } from './pricing.kit.js';

// The pricing page in Russian: plans, feature table and FAQ, the same shape and order as
// PLANS / TABLE / FAQ in pricing.ts (prices and plan ids unchanged). null = not translated yet (English is shown).

export const PRICING_RU: PricingCopy | null = null;

/** The pricing page's own words (English → translation). */
export const UI_RU: Dict['ru'] = {};

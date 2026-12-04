import { BUSINESS_PROFILES, START_GUIDE } from './partner-content-business.js';
import { FACTORING_COMPARISON, FACTORING_PROFILES } from './partner-content-factoring.js';
import { FLEET_PROFILES, FUEL_COMPARISON } from './partner-content-fleet.js';
import { LOADBOARD_COMPARISON, LOADBOARD_PROFILES } from './partner-content-loadboards.js';
import type { PartnerCategory } from './partners.js';
import type { Lang } from './i18n.js';
import { BUSINESS_ES } from './partner-content-business.es.js';
import { BUSINESS_RU } from './partner-content-business.ru.js';
import { FACTORING_ES } from './partner-content-factoring.es.js';
import { FACTORING_RU } from './partner-content-factoring.ru.js';
import { FLEET_ES } from './partner-content-fleet.es.js';
import { FLEET_RU } from './partner-content-fleet.ru.js';
import { LOADBOARDS_ES } from './partner-content-loadboards.es.js';
import { LOADBOARDS_RU } from './partner-content-loadboards.ru.js';

// What the company and comparison pages say. Facts come from the companies' own sites (sources listed on each page)
// and were checked on `updated`. Prices change: anything not published by the company says so instead of guessing.

export interface Profile {
  id: string;
  slug: string;
  title: string;
  description: string;
  h1: string;
  lead: string;
  glance: [string, string][];
  features: { h: string; p: string }[];
  pricingTitle?: string;
  pricing: string;
  plans?: { name: string; price: string; what: string }[];
  signup: string[];
  withHaulPanel: string;
  goodToKnow: string[];
  faq: [string, string][];
  sources: string[];
  updated: string;
}

export interface Comparison {
  slug: string;
  category: PartnerCategory | 'start';
  crumb: string;
  title: string;
  description: string;
  h1: string;
  lead: string;
  columns: string[];
  rows: { id?: string; name: string; url?: string; cells: string[] }[];
  sections: { h: string; p: string[] }[];
  withHaulPanel: string;
  faq: [string, string][];
  sources: string[];
  updated: string;
}

export const PROFILES: Record<string, Profile> = Object.fromEntries([...FACTORING_PROFILES, ...LOADBOARD_PROFILES, ...FLEET_PROFILES, ...BUSINESS_PROFILES].map((x) => [x.id, x]));
export const COMPARISONS: Record<string, Comparison> = Object.fromEntries([FACTORING_COMPARISON, LOADBOARD_COMPARISON, FUEL_COMPARISON, START_GUIDE].map((x) => [x.slug, x]));

/** One content file's pages: its company profiles and its comparison (or start guide). */
export interface ContentPack { profiles: Profile[]; comparison: Comparison }

const EN_PACKS: ContentPack[] = [
  { profiles: FACTORING_PROFILES, comparison: FACTORING_COMPARISON }, { profiles: LOADBOARD_PROFILES, comparison: LOADBOARD_COMPARISON },
  { profiles: FLEET_PROFILES, comparison: FUEL_COMPARISON }, { profiles: BUSINESS_PROFILES, comparison: START_GUIDE },
];
const PACKS: Record<Exclude<Lang, 'en'>, (ContentPack | null)[]> = {
  es: [FACTORING_ES, LOADBOARDS_ES, FLEET_ES, BUSINESS_ES],
  ru: [FACTORING_RU, LOADBOARDS_RU, FLEET_RU, BUSINESS_RU],
};
const built = new Map<Lang, { profiles: Record<string, Profile>; comparisons: Record<string, Comparison> }>();

/** Profiles and comparisons in a language; a content file not translated yet falls back to English. */
function inLang(lang: Lang) {
  let b = built.get(lang);
  if (!b) {
    const packs = lang === 'en' ? EN_PACKS : EN_PACKS.map((en, i) => PACKS[lang][i] ?? en);
    b = {
      profiles: Object.fromEntries(packs.flatMap((p) => p.profiles).map((x) => [x.id, x])),
      comparisons: Object.fromEntries(packs.map((p) => [p.comparison.slug, p.comparison])),
    };
    built.set(lang, b);
  }
  return b;
}
export const profilesIn = (lang: Lang) => inLang(lang).profiles;
export const comparisonsIn = (lang: Lang) => inLang(lang).comparisons;

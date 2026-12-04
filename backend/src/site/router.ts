import { cityPage, companyPage, directoryPage, statePage } from './companies.pages.js';
import { companiesStore } from './companies.store.js';
import { FEATURES, featurePage } from './features.js';
import { FREE, freePage } from './free.js';
import { PARTNER_PAGE_PATHS, partnerSubPage } from './partner-pages.js';
import { COVER, pricingLive, SITE } from './layout.js';
import { pricingPage } from './pricing.js';
import { HELP_PATHS, helpPage } from './help.js';
import { isSuppressed } from '../fmcsa/suppression.js';
import { localPath, splitLang, type Lang } from './i18n.js';

// Which server-rendered public page answers a path: feature pages, the company directory and company pages,
// and the sitemaps. Anything else falls through to the app. Every page also exists under /es and /ru.

export interface SiteResponse { status: number; type: 'html' | 'xml'; body: string; redirect?: string; maxAge?: number }

const SITEMAP_SIZE = 40_000;
/** Pages that are not part of the company directory (the app's search pages and the feature pages). */
const STATIC_PAGES: [string, string, number][] = [
  ['/', 'weekly', 1.0], ['/new-mc-leads', 'daily', 0.9], ['/mc-number-lookup', 'weekly', 0.9], ['/mc-scanner', 'weekly', 0.7],
  ...Object.keys(FEATURES).map((p): [string, string, number] => [p, 'monthly', 0.8]),
  ['/free-trucking-tools', 'monthly', 0.8], ['/trucking-services', 'monthly', 0.6], ...PARTNER_PAGE_PATHS.map((p): [string, string, number] => [p, 'monthly', 0.6]), ...Object.keys(FREE).map((p): [string, string, number] => [p, 'monthly', 0.8]),
  ...(pricingLive() ? [['/pricing', 'monthly', 0.8] as [string, string, number]] : []),
  ...HELP_PATHS.map((p): [string, string, number] => [p, 'monthly', 0.5]),
  ['/carriers', 'weekly', 0.7], ['/privacy.html', 'yearly', 0.2], ['/terms.html', 'yearly', 0.2],
];
/** Single pages the server renders itself (feature pages, free tools and guides). */
export const SITE_PATHS = new Set([...PARTNER_PAGE_PATHS, '/free-trucking-tools', '/trucking-services', '/pricing', ...Object.keys(FEATURES), ...Object.keys(FREE), ...HELP_PATHS]);
/** True when the server renders this path itself (in any language): the directory, company pages, sitemaps, site pages. */
export function isSitePath(fullPath: string): boolean {
  if (/^\/sitemap[\w-]*\.xml$/.test(fullPath)) return true;
  const { path } = splitLang(fullPath);
  return /^\/(mc|usdot|dot|carriers)(\/|$)/i.test(path) || SITE_PATHS.has(path);
}
const xml = (body: string, maxAge = 3600): SiteResponse => ({ status: 200, type: 'xml', body: `<?xml version="1.0" encoding="UTF-8"?>\n${body}`, maxAge });
const today = () => new Date().toISOString().slice(0, 10);
const cache = new Map<string, { at: number; value: SiteResponse }>();
async function cached(key: string, ms: number, make: () => Promise<SiteResponse>): Promise<SiteResponse> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ms) return hit.value;
  const value = await make();
  // An empty answer (the company copy is still loading) is not kept.
  if (value.status === 200 && value.body.length > 400) cache.set(key, { at: Date.now(), value });
  return value;
}
const pageNo = (q: Record<string, unknown>) => { const n = parseInt(String(q.page ?? '1'), 10); return Number.isFinite(n) && n >= 1 && n <= 10_000 ? n : 1; };
/** Sitemap file-name suffix for a language: '' for English, '-es', '-ru'. */
const sfx = (lang: Lang) => (lang === 'en' ? '' : `-${lang}`);
const html = (status: number, body: string, maxAge: number): SiteResponse => ({ status, type: 'html', body, maxAge });

/** A site page. `fullPath` may start with /es or /ru; `lang` is taken from it. */
export async function sitePage(fullPath: string, query: Record<string, unknown>): Promise<SiteResponse | null> {
  if (/^\/sitemap[\w-]*\.xml$/.test(fullPath)) return sitemap(fullPath);
  const { lang, path } = splitLang(fullPath);
  const f = featurePage(path, lang) ?? freePage(path, lang) ?? partnerSubPage(path, lang) ?? helpPage(path, lang);
  if (f) return html(200, f, 3600);
  if (path === '/pricing') { const p = pricingPage(query, lang); return p === null ? null : html(200, p, pricingLive() ? 3600 : 0); }

  let m = /^\/mc\/(?:mc-?)?(\d{1,8})$/i.exec(path);
  if (m) {
    const mc = parseInt(m[1], 10);
    if (`/mc/${mc}` !== path) return { status: 301, type: 'html', body: '', redirect: localPath(lang, `/mc/${mc}`) };
    const r = await companyPage(mc, lang);
    return html(r.status, r.html, r.status === 200 ? 86_400 : 600);
  }
  m = /^\/(?:usdot|dot)\/(\d{1,9})$/i.exec(path);
  if (m) {
    const mc = await companiesStore.mcOfDot(parseInt(m[1], 10));
    return mc ? { status: 301, type: 'html', body: '', redirect: localPath(lang, `/mc/${mc}`) } : null;
  }
  if (path === '/carriers') { const r = await directoryPage(lang); return html(r.status, r.html, 86_400); }
  m = /^\/carriers\/([a-z]{2})$/.exec(path);
  if (m) { const r = await statePage(m[1], pageNo(query), lang); return r && html(r.status, r.html, 86_400); }
  m = /^\/carriers\/([a-z]{2})\/([a-z0-9-]{1,80})$/.exec(path);
  if (m) { const r = await cityPage(m[1], m[2], pageNo(query), lang); return r && html(r.status, r.html, 86_400); }
  return null;
}

/**
 * The sitemaps: an index, and per language (English, -es, -ru) the pages, the state and city lists, and the
 * company pages in files of 40,000.
 */
async function sitemap(path: string): Promise<SiteResponse | null> {
  if (path === '/sitemap.xml') {
    return cached('index', 3600_000, async () => {
      const files = Math.ceil((await companiesStore.count()) / SITEMAP_SIZE);
      const all = (['en', 'es', 'ru'] as Lang[]).flatMap((l) => [
        `/sitemap-pages${sfx(l)}.xml`, ...(files ? [`/sitemap-cities${sfx(l)}.xml`] : []),
        ...Array.from({ length: files }, (_, i) => `/sitemap-companies${sfx(l)}-${i + 1}.xml`),
      ]);
      return xml(`<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${all.map((p) => `  <sitemap><loc>${SITE}${p}</loc><lastmod>${today()}</lastmod></sitemap>`).join('\n')}\n</sitemapindex>`);
    });
  }
  let m = /^\/sitemap-pages(?:-(es|ru))?\.xml$/.exec(path);
  if (m) {
    const lang = (m[1] ?? 'en') as Lang;
    // Each page's main picture too (Google's image sitemap extension), so search can show it as the thumbnail.
    const pic = (p: string) => (p.endsWith('.html') ? '' : `<image:image><image:loc>${FEATURES[p] ? SITE + FEATURES[p].image : COVER.url}</image:loc></image:image>`);
    // The privacy policy and terms are English only.
    const pages = STATIC_PAGES.filter(([p]) => lang === 'en' || !p.endsWith('.html'));
    return xml(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${pages.map(([p, freq, pr]) => `  <url><loc>${SITE}${localPath(lang, p)}</loc><lastmod>${today()}</lastmod><changefreq>${freq}</changefreq><priority>${pr.toFixed(1)}</priority>${pic(p)}</url>`).join('\n')}\n</urlset>`);
  }
  m = /^\/sitemap-cities(?:-(es|ru))?\.xml$/.exec(path);
  if (m) {
    const lang = (m[1] ?? 'en') as Lang;
    return cached(`cities${sfx(lang)}`, 24 * 3600_000, async () => {
      const [states, cities] = await Promise.all([companiesStore.states(), companiesStore.allCities()]);
      const urls = [...states.map((s) => `/carriers/${s.state.toLowerCase()}`), ...cities.map((c) => `/carriers/${c.state.toLowerCase()}/${c.slug}`)].slice(0, 50_000);
      return xml(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((p) => `  <url><loc>${SITE}${localPath(lang, p)}</loc></url>`).join('\n')}\n</urlset>`, 86_400);
    });
  }
  m = /^\/sitemap-companies(?:-(es|ru))?-(\d{1,3})\.xml$/.exec(path);
  if (m) {
    const lang = (m[1] ?? 'en') as Lang;
    const i = parseInt(m[2], 10) - 1;
    // Not kept in memory (40k addresses each): the database answers these in well under a second.
    const mcs = (await companiesStore.sitemapChunk(i, SITEMAP_SIZE)).filter((mc) => !isSuppressed(mc));
    if (!mcs.length) return { status: 404, type: 'xml', body: '' };
    const pre = lang === 'en' ? '' : `/${lang}`;
    return xml(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${mcs.map((mc) => `  <url><loc>${SITE}${pre}/mc/${mc}</loc></url>`).join('\n')}\n</urlset>`, 86_400);
  }
  return null;
}

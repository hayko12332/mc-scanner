import { describe, expect, it } from 'vitest';
import { localizeLinks, localPath, MISSING, plural, splitLang, type Lang } from './i18n.js';
import { page } from './layout.js';
import { COMPANY_COPY, type Co } from './companies.copy.js';

describe('site languages', () => {
  it('reads and writes language prefixes', () => {
    expect(splitLang('/es/mc/12')).toEqual({ lang: 'es', path: '/mc/12' });
    expect(splitLang('/ru')).toEqual({ lang: 'ru', path: '/' });
    expect(splitLang('/estimate')).toEqual({ lang: 'en', path: '/estimate' });
    expect(localPath('es', '/#/crm?signup')).toBe('/es#/crm?signup');
    expect(localPath('ru', '/mc-number-lookup#/lookup?q=1&amp;type=mc')).toBe('/ru/mc-number-lookup#/lookup?q=1&amp;type=mc');
    expect(localPath('ru', '/carriers/tx?page=2')).toBe('/ru/carriers/tx?page=2');
    for (const keep of ['/logo.svg', '/privacy.html', '/api/go/otr?from=x', '/es/mc/1', 'https://x.com/a', 'mailto:a@b.c']) expect(localPath('es', keep)).toBe(keep);
    expect(localizeLinks('ru', '<a href="/carriers">x</a><img src="/a.png"><a href="/logos/a.png">')).toBe('<a href="/ru/carriers">x</a><img src="/a.png"><a href="/logos/a.png">');
  });

  it('frames a page in its language: lang, canonical, hreflang for all three, localized links and structured data', () => {
    const html = page({ lang: 'es', path: '/carriers/tx', title: 'T', description: 'D', body: '<a href="/mc/5">x</a>',
      jsonLd: [{ '@type': 'Thing', url: 'https://haulpanel.com/carriers/tx', image: 'https://haulpanel.com/a.jpg' }] });
    expect(html).toContain('<html lang="es-419">');
    expect(html).toContain('<link rel="canonical" href="https://haulpanel.com/es/carriers/tx">');
    for (const [l, u] of [['en', '/carriers/tx'], ['es', '/es/carriers/tx'], ['ru', '/ru/carriers/tx'], ['x-default', '/carriers/tx']]) {
      expect(html).toContain(`<link rel="alternate" hreflang="${l}" href="https://haulpanel.com${u}">`);
    }
    expect(html).toContain('<a href="/es/mc/5">x</a>');
    expect(html).toContain('"url":"https://haulpanel.com/es/carriers/tx"');
    expect(html).toContain('"image":"https://haulpanel.com/a.jpg"');
    expect(html).toContain('Empieza gratis');
    // English stays exactly as it was: no prefix anywhere.
    const en = page({ path: '/carriers', title: 'T', description: 'D', body: '<a href="/mc/5">x</a>' });
    expect(en).toContain('<html lang="en">');
    expect(en).toContain('<link rel="canonical" href="https://haulpanel.com/carriers">');
    expect(en).toContain('<a href="/mc/5">x</a>');
  });

  it('fills every placeholder, closing markers like {/b} too', async () => {
    const { pricingPage } = await import('./pricing.js');
    for (const lang of ['en', 'es', 'ru'] as Lang[]) {
      const html = pricingPage({ preview: '1' }, lang)!;
      expect(html).not.toMatch(/\{\/?\w+\}/);
      expect(html).toMatch(/<b>[^<]+<\/b>/);
    }
  });

  it('runs every free tool script in every language and it writes a result', async () => {
    const { FREE, freePage } = await import('./free.js');
    const { runInNewContext } = await import('node:vm');
    for (const lang of ['en', 'es', 'ru'] as Lang[]) {
      for (const p of Object.keys(FREE).filter((x) => FREE[x].kind === 'tool')) {
        const html = freePage(p, lang)!;
        const main = html.slice(html.indexOf('<main>'));
        const js = /<script>([\s\S]*?)<\/script>/.exec(main)![1];
        // A tiny page: the form's default values, and elements that remember what the script writes.
        const values: Record<string, string> = {};
        for (const m of main.matchAll(/data-k="([^"]+)"[^>]*?value="([^"]*)"/g)) values[m[1]] = m[2].replace(/&amp;/g, '&').replace(/&quot;/g, '"');
        for (const m of main.matchAll(/<textarea data-k="([^"]+)"[^>]*>([^<]*)<\/textarea>/g)) values[m[1]] = m[2];
        const written: string[] = [];
        const el = (k?: string) => ({
          get value() { return k ? values[k] ?? '' : ''; }, addEventListener() { /* static page */ }, setAttribute() { /* */ }, style: {}, dataset: {},
          set innerHTML(v: string) { written.push(v); }, get innerHTML() { return ''; }, set textContent(v: string) { written.push(v); }, get textContent() { return ''; },
          classList: { add() { /* */ }, remove() { /* */ }, toggle() { /* */ } },
        });
        const document = {
          querySelector: (s: string) => el(/data-k="([^"]+)"/.exec(s)?.[1]),
          querySelectorAll: (s: string) => (s === '[data-k]' ? Object.keys(values).map(el) : []),
          getElementById: () => el(),
        };
        expect(() => runInNewContext(js, { document, window: { print() { /* */ } }, Date, Math, Number, String, isFinite, parseFloat, parseInt }), `${lang} ${p}`).not.toThrow();
        expect(written.join('').length, `${lang} ${p} wrote nothing`).toBeGreaterThan(20);
      }
    }
  });

  it('counts in Russian with three forms', () => {
    const w = (n: number) => plural('ru', n, { one: 'трак', few: 'трака', many: 'траков', other: 'трака' });
    expect([1, 2, 5, 11, 21, 22, 25].map(w)).toEqual(['трак', 'трака', 'траков', 'траков', 'трак', 'трака', 'траков']);
  });

  it('writes company pages in Spanish and Russian from the same facts', () => {
    const c = { mc: 1234567, dot: 7654321, name: 'ACME TRUCKING LLC', dba: '', city: 'DALLAS', state: 'TX', kinds: 'C', operation: 'A', powerUnits: 5, drivers: 6,
      cargo: ['General Freight', 'Fresh Produce'], addedOn: '2023-12-01', mcs150On: '2026-03-01' };
    const x: Co = { c, nm: 'Acme Trucking LLC', where: 'Dallas, TX', city: 'Dallas', broker: false, both: false, age: 3 };
    const es = COMPANY_COPY.es;
    expect(es.summary(x)).toBe('Acme Trucking LLC (MC 1234567, USDOT 7654321) es un transportista (motor carrier) en Dallas, TX con 5 unidades motrices y 6 conductores.');
    expect(es.about(x)).toContain('carga general, productos frescos');
    const ru = COMPANY_COPY.ru;
    expect(ru.summary(x)).toBe('Acme Trucking LLC (MC 1234567, USDOT 7654321) — автоперевозчик (motor carrier) в городе Dallas, TX, 5 тягачей и 6 водителей.');
    expect(ru.about(x)).toContain('в реестре FMCSA с декабря 2023');
    expect(ru.about(x)).toContain('(около 3 лет)');
    expect(ru.listSmall(1, 21, true)).toBe('Брокер · MC 1 · 21 трак');
    expect(ru.placeH1({ where: 'Техас', city: false })).toBe('Траковые компании в штате Техас');
    // English unchanged.
    expect(COMPANY_COPY.en.summary(x) + COMPANY_COPY.en.checkTail).toBe('Acme Trucking LLC (MC 1234567, USDOT 7654321) is a motor carrier in Dallas, TX with 5 power units and 6 drivers. Check its authority, insurance and safety before you book.');
  });
});

/**
 * Completeness: every page of a module rendered in Spanish and Russian with no English left — the translated data
 * exists and every word of the page frame has a translation. Run one module: npx vitest run i18n -t "features"
 */
describe.each(['es', 'ru'] as Lang[])('translation completeness (%s)', (lang) => {
  const check = async (render: () => Promise<string[]> | string[]) => {
    MISSING.clear();
    const pages = await render();
    expect(pages.every(Boolean)).toBe(true);
    expect([...MISSING].filter((m) => m.startsWith(`${lang}:`))).toEqual([]);
  };

  it('features', async () => {
    const { FEATURES, featurePage } = await import('./features.js');
    const { FEATURES_ES } = await import('./features.es.js');
    const { FEATURES_RU } = await import('./features.ru.js');
    const tr = lang === 'es' ? FEATURES_ES : FEATURES_RU;
    expect(tr && Object.keys(tr).sort()).toEqual(Object.keys(FEATURES).sort());
    await check(() => Object.keys(FEATURES).map((p) => featurePage(p, lang)!));
  });

  it('help', async () => {
    const { HELP, HELP_PATHS, helpPage } = await import('./help.js');
    const { HELP_ES } = await import('./help.es.js');
    const { HELP_RU } = await import('./help.ru.js');
    const tr = lang === 'es' ? HELP_ES : HELP_RU;
    expect(tr && Object.keys(tr).sort()).toEqual(Object.keys(HELP).sort());
    await check(() => HELP_PATHS.map((p) => helpPage(p, lang)!));
  });

  it('pricing', async () => {
    const { pricingPage, PLANS } = await import('./pricing.js');
    const { PRICING_ES } = await import('./pricing.es.js');
    const { PRICING_RU } = await import('./pricing.ru.js');
    const tr = lang === 'es' ? PRICING_ES : PRICING_RU;
    expect(tr?.plans.map((p) => [p.id, p.monthly, p.yearly])).toEqual(PLANS.map((p) => [p.id, p.monthly, p.yearly]));
    await check(() => [pricingPage({ preview: '1' }, lang)!]);
  });

  it('free tools', async () => {
    const { FREE, freePage } = await import('./free.js');
    const { FREE_ES } = await import('./free.es.js');
    const { FREE_RU } = await import('./free.ru.js');
    const tr = lang === 'es' ? FREE_ES : FREE_RU;
    expect(tr && Object.keys(tr).sort()).toEqual(Object.keys(FREE).sort());
    for (const p of Object.keys(FREE)) {
      // Same form fields and partners as the English page.
      const keys = (s: string) => [...s.matchAll(/data-k="([^"]+)"/g)].map((m) => m[1]).sort();
      expect(keys(tr![p].body)).toEqual(keys(FREE[p].body));
      expect(tr![p].partners).toEqual(FREE[p].partners);
      expect(tr![p].kind).toBe(FREE[p].kind);
    }
    await check(() => ['/free-trucking-tools', '/trucking-services', ...Object.keys(FREE)].map((p) => freePage(p, lang)!));
  });

  // One test per partner content file, so each can be checked on its own.
  it.each([
    ['factoring', 'FACTORING_PROFILES', 'FACTORING_COMPARISON'], ['loadboards', 'LOADBOARD_PROFILES', 'LOADBOARD_COMPARISON'],
    ['fleet', 'FLEET_PROFILES', 'FUEL_COMPARISON'], ['business', 'BUSINESS_PROFILES', 'START_GUIDE'],
  ])('partner content: %s', async (file, profilesName, comparisonName) => {
    // Static imports: Vite cannot resolve a template-string import() to the .ts files.
    const mods: Record<string, () => Promise<Record<string, unknown>>> = {
      factoring: () => import('./partner-content-factoring.js'), 'factoring.es': () => import('./partner-content-factoring.es.js'), 'factoring.ru': () => import('./partner-content-factoring.ru.js'),
      loadboards: () => import('./partner-content-loadboards.js'), 'loadboards.es': () => import('./partner-content-loadboards.es.js'), 'loadboards.ru': () => import('./partner-content-loadboards.ru.js'),
      fleet: () => import('./partner-content-fleet.js'), 'fleet.es': () => import('./partner-content-fleet.es.js'), 'fleet.ru': () => import('./partner-content-fleet.ru.js'),
      business: () => import('./partner-content-business.js'), 'business.es': () => import('./partner-content-business.es.js'), 'business.ru': () => import('./partner-content-business.ru.js'),
    };
    const en = await mods[file]();
    const tr = (await mods[`${file}.${lang}`]() as Record<string, { profiles: import('./partner-profiles.js').Profile[]; comparison: import('./partner-profiles.js').Comparison } | null>)[`${file.toUpperCase()}_${lang.toUpperCase()}`];
    const enProfiles = en[profilesName] as import('./partner-profiles.js').Profile[];
    const enCmp = en[comparisonName] as import('./partner-profiles.js').Comparison;
    expect(tr).toBeTruthy();
    // Same pages, same facts that are not words: ids, slugs, dates, sources, table shape, plans.
    expect(tr!.profiles.map((p) => [p.id, p.slug, p.updated, p.sources, p.glance.length, p.features.length, p.signup.length, p.faq.length, p.plans?.length ?? 0, p.plans?.map((x) => x.price)]))
      .toEqual(enProfiles.map((p) => [p.id, p.slug, p.updated, p.sources, p.glance.length, p.features.length, p.signup.length, p.faq.length, p.plans?.length ?? 0, p.plans?.map((x) => x.price)]));
    const c = tr!.comparison;
    expect([c.slug, c.category, c.updated, c.sources, c.columns.length, c.rows.map((r) => [r.id, r.url, r.cells.length]), c.sections.length, c.faq.length])
      .toEqual([enCmp.slug, enCmp.category, enCmp.updated, enCmp.sources, enCmp.columns.length, enCmp.rows.map((r) => [r.id, r.url, r.cells.length]), enCmp.sections.length, enCmp.faq.length]);
    // Actually translated (not a copy of the English).
    expect(tr!.profiles.map((p) => p.lead)).not.toEqual(enProfiles.map((p) => p.lead));
    expect(c.lead).not.toBe(enCmp.lead);
  });

  it('partner pages', async () => {
    const { PARTNER_PAGE_PATHS, partnerSubPage } = await import('./partner-pages.js');
    const { PARTNERS, PARTNER_CATEGORIES } = await import('./partners.js');
    const { PARTNERS_ES, CATEGORIES_ES } = await import('./partners.es.js');
    const { PARTNERS_RU, CATEGORIES_RU } = await import('./partners.ru.js');
    const [p, c] = lang === 'es' ? [PARTNERS_ES, CATEGORIES_ES] : [PARTNERS_RU, CATEGORIES_RU];
    expect(p && Object.keys(p).sort()).toEqual(PARTNERS.map((x) => x.id).sort());
    expect(c && Object.keys(c).sort()).toEqual(PARTNER_CATEGORIES.map((x) => x.id).sort());
    await check(() => PARTNER_PAGE_PATHS.map((x) => partnerSubPage(x, lang)!));
  });
});

import { describe, expect, it } from 'vitest';
import { censusToCompanies } from './companies.sync.js';
import { slug, titleCase } from './companies.store.js';
import { FEATURES, featurePage } from './features.js';
import { kindsOf } from './companies.pages.js';
import { sitePage } from './router.js';
import { indexNowBody, INDEXNOW_KEY } from './indexnow.service.js';
import { existsSync, readFileSync } from 'node:fs';
import { PLANS } from './pricing.js';

describe('public site', () => {
  it('turns a census record into one company per MC, without contact details', () => {
    const rows = censusToCompanies({
      dot_number: '3550347', legal_name: 'UZLAND  LLC', dba_name: '', phy_city: 'COLUMBUS', phy_state: 'oh', power_units: '12', total_drivers: '14',
      carship: 'C,B', carrier_operation: 'A', add_date: '20210115', mcs150_date: '20250301', docket1prefix: 'MC', docket1: '1188808',
      docket2prefix: 'FF', docket2: '55', crgo_genfreight: 'X', crgo_coldfood: 'X', phone: '5551234567', email_address: 'x@y.com',
    });
    expect(rows).toEqual([{
      mc: 1188808, dot: 3550347, name: 'UZLAND LLC', dba: '', city: 'COLUMBUS', state: 'OH', kinds: 'C,B', operation: 'A', powerUnits: 12, drivers: 14,
      cargo: ['General Freight', 'Refrigerated Food'], addedOn: '2021-01-15', mcs150On: '2025-03-01',
    }]);
    expect(JSON.stringify(rows)).not.toContain('555');
    expect(kindsOf(rows[0])).toEqual(['Carrier', 'Broker']);
    expect(censusToCompanies({ dot_number: '1', legal_name: 'NO MC', docket1prefix: 'MX', docket1: '9' })).toEqual([]);
  });

  it('makes city slugs and readable names', () => {
    expect(slug('SALT LAKE CITY')).toBe('salt-lake-city');
    expect(slug("COEUR D'ALENE")).toBe('coeur-d-alene');
    expect(titleCase('SALT LAKE CITY')).toBe('Salt Lake City');
  });

  it('renders every feature page with its title, FAQ schema and a sign-up link', async () => {
    for (const path of Object.keys(FEATURES)) {
      const html = featurePage(path)!;
      expect(html).toContain(`<title>${FEATURES[path].title.replace(/&/g, '&amp;')}</title>`);
      expect(html).toContain('"@type":"FAQPage"');
      expect(html).toContain('href="/#/crm?signup"');
      expect(html).toContain(`<link rel="canonical" href="https://haulpanel.com${path}">`);
      expect((await sitePage(path, {}))?.status).toBe(200);
    }
    expect(await sitePage('/somewhere-else', {})).toBeNull();
    expect(await sitePage('/mc/MC-0123', {})).toMatchObject({ status: 301, redirect: '/mc/123' });
  });

  it('lists the feature pages in the pages sitemap', async () => {
    const r = await sitePage('/sitemap-pages.xml', {});
    expect(r?.type).toBe('xml');
    for (const p of Object.keys(FEATURES)) expect(r?.body).toContain(`<loc>https://haulpanel.com${p}</loc>`);
    expect(r?.body).toContain('<loc>https://haulpanel.com/mc-number-lookup</loc>');
  });

  it('sends IndexNow with our host and the key file that is on the site', () => {
    expect(indexNowBody(['/mc/109', '/freight-broker-tms'])).toEqual({
      host: 'haulpanel.com', key: INDEXNOW_KEY, keyLocation: `https://haulpanel.com/${INDEXNOW_KEY}.txt`,
      urlList: ['https://haulpanel.com/mc/109', 'https://haulpanel.com/freight-broker-tms'],
    });
    const file = new URL(`../../../frontend/public/${INDEXNOW_KEY}.txt`, import.meta.url);
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, 'utf8')).toBe(INDEXNOW_KEY);
  });

  it('writes each place page from its own numbers, counting a company with two MCs once', async () => {
    const { placeSummary } = await import('./companies.pages.js');
    const co = (mc: number, dot: number, nm: string, trucks: number) => ({ mc, dot, name: nm, dba: '', city: 'DALLAS', state: 'TX', kinds: 'C', operation: 'A', powerUnits: trucks, drivers: trucks, cargo: [], addedOn: '2026-10-01', mcs150On: null });
    const s = placeSummary('Dallas, TX', { total: 10, carriers: 8, brokers: 2, trucks: 40, drivers: 45, solo: 5, small: 4, mid: 1, large: 0, newYear: 3, interstate: 9,
      cargo: [{ name: 'General Freight', n: 8 }], newest: [co(5, 50, 'NEW ROAD LLC', 1)] }, [co(1, 10, 'BIG FLEET INC', 20), co(2, 10, 'BIG FLEET INC', 20), co(3, 30, 'MID TRUCKING LLC', 9)], '');
    expect(s.lead).toContain('10 trucking companies are based in Dallas, TX');
    expect(s.lead).toContain('50% are one-truck owner-operators');
    expect(s.lead).toContain('Big Fleet INC (20 trucks), followed by Mid Trucking LLC (9 trucks).');
    expect(s.description).toMatch(/^List of 10 trucking companies in Dallas, TX: 8 carriers and 2 freight brokers running 40 trucks\. 3 new this year\./);
    expect(s.more).toContain('href="/mc/5"');
    expect(s.faqLd.mainEntity[0].name).toBe('How many trucking companies are in Dallas, TX?');
  });

  it('serves every free tool and guide with its own title, FAQ schema and working script, and lists them in the sitemap', async () => {
    const { FREE, freePage } = await import('./free.js');
    const { sitePage } = await import('./router.js');
    const { Script } = await import('node:vm');
    for (const p of Object.keys(FREE)) {
      const html = freePage(p)!;
      expect(html).toContain(`<link rel="canonical" href="https://haulpanel.com${p}">`);
      expect(html).toContain('"@type":"FAQPage"');
      const js = /<script>([\s\S]*?)<\/script>/.exec(html.slice(html.indexOf('<main>')))?.[1];
      if (FREE[p].kind === 'tool') expect(() => new Script(js!)).not.toThrow(); // the page's own code at least parses
    }
    expect(freePage('/free-trucking-tools')).toContain('href="/rate-per-mile-calculator"');
    // The server hands these addresses to the site pages (a missing one would answer 404).
    const { SITE_PATHS } = await import('./router.js');
    for (const p of ['/free-trucking-tools', '/truck-dispatch-software', ...Object.keys(FREE)]) expect(SITE_PATHS.has(p)).toBe(true);
    const map = await sitePage('/sitemap-pages.xml', {});
    for (const p of ['/free-trucking-tools', ...Object.keys(FREE)]) expect(map!.body).toContain(`https://haulpanel.com${p}</loc>`);
  });

  it('recommends partners through /api/go — the referral link when one is set, the partner’s site until then', async () => {
    const { partnerTarget, resetPartnerLinks } = await import('./partners.js');
    const { freePage } = await import('./free.js');
    resetPartnerLinks();
    expect(partnerTarget('otr')).toBe('https://otrsolutions.com');
    process.env.PARTNER_LINKS = JSON.stringify({ otr: 'https://otrsolutions.com/?ref=haulpanel', ecapital: 'javascript:alert(1)' });
    resetPartnerLinks();
    expect(partnerTarget('otr')).toBe('https://otrsolutions.com/?ref=haulpanel');
    expect(partnerTarget('ecapital')).toBe('https://ecapital.com/transportation/'); // only https links are taken
    expect(partnerTarget('nobody')).toBeNull();
    delete process.env.PARTNER_LINKS; resetPartnerLinks();
    const guide = freePage('/factoring-vs-quick-pay')!;
    expect(guide).toContain('href="/api/go/otr?from=factoring-vs-quick-pay"');
    expect(guide).toContain('rel="sponsored nofollow noopener"');
    expect(guide).toContain('referral links');
    expect(freePage('/trucking-services')).toContain('href="/api/go/truckstop?from=trucking-services"');
  });

  it('has a page for every recommended company and the comparisons, with sources, FAQ and the counted partner link', async () => {
    const { PARTNER_PAGE_PATHS, partnerSubPage } = await import('./partner-pages.js');
    const { PROFILES, COMPARISONS } = await import('./partner-profiles.js');
    const { PARTNERS } = await import('./partners.js');
    const { SITE_PATHS } = await import('./router.js');
    expect(Object.keys(PROFILES).sort()).toEqual(PARTNERS.map((p) => p.id).sort()); // every partner has a page
    expect(Object.keys(COMPARISONS)).toHaveLength(4);
    for (const path of PARTNER_PAGE_PATHS) {
      const html = partnerSubPage(path)!;
      expect(html, path).toContain(`<link rel="canonical" href="https://haulpanel.com${path}">`);
      expect(html, path).toContain('"@type":"FAQPage"');
      expect(html, path).toContain('Sources');
      expect(SITE_PATHS.has(path)).toBe(true);
    }
    const otr = partnerSubPage('/trucking-services/otr-solutions')!;
    expect(otr).toContain('href="/api/go/otr?from=otr-solutions-hero"');
    expect(otr).toContain('rel="sponsored nofollow noopener"');
    expect(otr).toContain('href="/trucking-services/best-factoring-companies"');
    expect(partnerSubPage('/trucking-services/nobody')).toBeNull();
  });

  it('keeps /pricing hidden until PRICING_PAGE=1, with a noindex preview for the team', async () => {
    delete process.env.PRICING_PAGE;
    expect(await sitePage('/pricing', {})).toBeNull();
    const preview = (await sitePage('/pricing', { preview: '1' }))!;
    expect(preview.body).toContain('<meta name="robots" content="noindex">');
    expect(preview.body).not.toContain('href="/pricing">Pricing</a>');
    for (const p of PLANS) expect(preview.body).toContain(`data-m="${p.monthly}"`);
    process.env.PRICING_PAGE = '1';
    try {
      const live = (await sitePage('/pricing', {}))!;
      expect(live.body).toContain('<link rel="canonical" href="https://haulpanel.com/pricing">');
      expect(live.body).toContain('href="/pricing">Pricing</a>');
      expect(live.body).toContain('"@type":"SoftwareApplication"');
    } finally { delete process.env.PRICING_PAGE; }
  });

  it('puts the usage tracker on every site page, sharing the app visitor id, with buttons into the app marked', async () => {
    const { TRACKER } = await import('./layout.js');
    const { Script } = await import('node:vm');
    const js = /<script>([\s\S]*)<\/script>/.exec(TRACKER)![1];
    expect(() => new Script(js)).not.toThrow();
    expect(js).toContain("'mcScanner.visitor'");
    expect(js).toContain(String.raw`/\s+/g`); // a real whitespace class, not a lost escape
    const html = featurePage(Object.keys(FEATURES)[0])!;
    expect(html).toContain(TRACKER);
    expect(html).toContain('href="/#/crm?signup" data-t="signup"');
  });
});

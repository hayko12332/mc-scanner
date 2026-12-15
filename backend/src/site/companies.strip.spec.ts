import { describe, expect, it, vi } from 'vitest';

// Company pages send dispatchers and brokers to the TMS pages with plain links (Google follows them too).
vi.mock('./companies.store.js', async (orig) => {
  const actual = await orig<typeof import('./companies.store.js')>();
  const co = (mc: number, kinds: string) => ({
    mc, dot: mc + 7, name: `CO ${mc} LLC`, dba: '', city: 'DALLAS', state: 'TX', kinds, operation: 'A', powerUnits: 3, drivers: 3,
    cargo: ['General Freight'], addedOn: '2024-01-01', mcs150On: '2025-01-01',
  });
  return { ...actual, companiesStore: { byMc: async (mc: number) => (mc === 11 ? co(11, 'C') : mc === 12 ? co(12, 'B') : null), neighbors: async () => [] } };
});

const { companyPage } = await import('./companies.pages.js');

describe('company page → TMS pages', () => {
  it('a carrier’s page links dispatchers to the dispatch software and dispatcher CRM pages', async () => {
    const { html } = await companyPage(11);
    expect(html).toContain('<p class="tms-strip"><b>Truck dispatcher?</b> <a href="/truck-dispatch-software" data-t="tms">Free truck dispatch software</a> with an AI assistant — and a way to <a href="/dispatcher-crm" data-t="tms">find new carriers to dispatch</a>.</p>');
    // Right under the name, before the FAQ (visible on phones too).
    expect(html.indexOf('tms-strip')).toBeLessThan(html.indexOf('class="faq"'));
  });

  it('a broker’s page links to the freight broker TMS page, in the page’s language', async () => {
    expect((await companyPage(12)).html).toContain('<a href="/freight-broker-tms" data-t="tms">A free freight broker TMS</a>');
    expect((await companyPage(11, 'es')).html).toContain('href="/es/truck-dispatch-software" data-t="tms">Software de despacho de camiones gratis</a>');
  });
});

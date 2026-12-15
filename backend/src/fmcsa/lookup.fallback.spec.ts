import { describe, expect, it, vi } from 'vitest';
import type { CarriersService } from './carriers.service.js';
import { parseLookupQuery } from './lookup.query.js';
import { LookupService } from './lookup.service.js';
import type { SocrataClient } from './socrata.client.js';

vi.mock('../db.js', () => ({ db: () => null }));
// Our own weekly copy of the census: one active company.
vi.mock('../site/companies.store.js', () => ({
  companiesStore: {
    byMc: async (mc: number) => (mc === 1568745 ? {
      mc: 1568745, dot: 4123456, name: 'BLUE RIDGE FREIGHT LLC', dba: '', city: 'Dallas', state: 'TX', kinds: 'C', operation: 'A',
      powerUnits: 3, drivers: 3, cargo: ['General Freight'], addedOn: '2024-05-01', mcs150On: '2025-05-01',
    } : null),
    mcOfDot: async (dot: number) => (dot === 4123456 ? 1568745 : null),
  },
}));

function service(authorities: () => Promise<Map<number, unknown>>) {
  const socrata = { query: vi.fn(async () => { throw new Error('Open data data.transportation.gov (az4n-8mr2): HTTP 429'); }) } as unknown as SocrataClient;
  const carriers = { authorities: vi.fn(authorities) } as unknown as CarriersService;
  return new LookupService(socrata, carriers);
}

describe('lookup when FMCSA is throttling us', () => {
  it('answers an MC search from our own copy, marked limited, with authority when that source answers', async () => {
    const svc = service(async () => new Map([[1568745, { common: 'A' }]]));
    const r = await svc.lookup('1568745', parseLookupQuery('1568745', 'auto')!);
    expect(r.limited).toBe(true);
    expect(r.profiles).toHaveLength(1);
    expect(r.profiles[0]).toMatchObject({ mc: 1568745, dot: '4123456', legalName: 'BLUE RIDGE FREIGHT LLC', operation: 'Interstate', phone: '', email: '', authority: { common: 'A' } });
  });

  it('still answers when the authority source is down too, and a USDOT search finds the company', async () => {
    const svc = service(async () => { throw new Error('HTTP 429'); });
    const r = await svc.lookup('USDOT 4123456', parseLookupQuery('USDOT 4123456', 'auto')!);
    expect(r.limited).toBe(true);
    expect(r.profiles[0]).toMatchObject({ mc: 1568745, authority: null });
  });

  it('a company we do not have still gets the error', async () => {
    const svc = service(async () => new Map());
    await expect(svc.lookup('999999', parseLookupQuery('999999', 'auto')!)).rejects.toThrow('HTTP 429');
  });
});

import { Injectable } from '@nestjs/common';
import { CarriersService } from './carriers.service.js';
import { CENSUS_FIELDS, censusCompany, mcDockets, OPERATION } from './census.mapper.js';
import { companiesStore, type PublicCompany } from '../site/companies.store.js';
import type { CarrierProfile, LookupKind, LookupResult } from './fmcsa.types.js';
import { LookupCache, type SavedLookup } from './lookup.cache.js';
import type { ParsedQuery } from './lookup.query.js';
import { DATASETS, soqlString, SocrataClient, type Row } from './socrata.client.js';
import { withoutContacts } from './suppression.js';

/** A phone or email can be shared by many companies; that alone is worth knowing, but cap the list. */
const MAX_PROFILES = 25;
/** How long a saved result is served without asking FMCSA again. */
export const LOOKUP_FRESH_MS = 6 * 60 * 60_000;
/** Nothing found may just mean a brand-new MC that FMCSA has not published yet: ask again sooner. */
const EMPTY_FRESH_MS = 30 * 60_000;

function censusWhere(kind: LookupKind, value: string): string {
  switch (kind) {
    case 'mc':
      return [1, 2, 3].map((i) => `(docket${i}prefix='MC' AND docket${i}=${soqlString(value)})`).join(' OR ');
    case 'dot':
      return `dot_number=${parseInt(value, 10)}`;
    case 'email':
      return `upper(email_address)=${soqlString(value)}`;
    case 'phone':
      return `phone=${soqlString(value)} OR cell_phone=${soqlString(value)}`;
  }
}

@Injectable()
export class LookupService {
  private readonly cache = new LookupCache();
  /** Searches already waiting on FMCSA: the same search asked again (a page reload) joins it instead of starting over. */
  private readonly inflight = new Map<string, Promise<LookupResult>>();

  constructor(
    private readonly socrata: SocrataClient,
    private readonly carriers: CarriersService,
  ) {}

  /**
   * Every census record matching the query, any entity type and status, with its authority when it has one.
   * Served from the saved copy when it is younger than `maxAgeMs`; when FMCSA fails, any saved copy is served.
   */
  async lookup(raw: string, query: ParsedQuery, { maxAgeMs = LOOKUP_FRESH_MS }: { maxAgeMs?: number } = {}): Promise<LookupResult> {
    const key = `${query.kinds.join('+')}|${query.value}`;
    // Companies that opted out keep their authority check but lose their contact details, saved copies included.
    const asked = (r: LookupResult): LookupResult => ({ ...r, query: raw.trim(), profiles: r.profiles.map(withoutContacts) });
    const saved = await this.cache.get(key);
    if (saved && this.isFresh(saved, maxAgeMs)) return asked(saved.result);

    let pending = this.inflight.get(key);
    if (!pending) {
      pending = this.fetch(query).then(async (r) => {
        if (!r.limited) await this.cache.put(key, r);
        return r;
      }).finally(() => this.inflight.delete(key));
      this.inflight.set(key, pending);
    }
    try {
      const r = await pending;
      // A full answer saved earlier beats the limited one from our own copy.
      return asked(r.limited && saved ? saved.result : r);
    } catch (e) {
      if (saved) return asked(saved.result);
      throw e;
    }
  }

  private isFresh(saved: SavedLookup, maxAgeMs: number) {
    const age = Date.now() - saved.at;
    return age < (saved.result.profiles.length ? maxAgeMs : Math.min(maxAgeMs, EMPTY_FRESH_MS));
  }

  private async fetch(query: ParsedQuery): Promise<LookupResult> {
    let census: Row[];
    try {
      census = await this.socrata.query(DATASETS.census, {
        $select: CENSUS_FIELDS.join(','),
        $where: query.kinds.map((k) => `(${censusWhere(k, query.value)})`).join(' OR '),
        $order: 'dot_number',
        $limit: String(MAX_PROFILES + 1),
      });
    } catch (e) {
      // FMCSA is throttling us or down: answer an MC / USDOT search from our own copy rather than with an error.
      const local = await this.fromOwnCopy(query).catch(() => null);
      if (local) return local;
      throw e;
    }
    return this.build(query, census);
  }

  /** The search answered from HaulPanel's weekly copy of the census (active companies with an MC); null when not there. */
  private async fromOwnCopy(query: ParsedQuery): Promise<LookupResult | null> {
    const n = parseInt(query.value, 10);
    if (!Number.isFinite(n)) return null;
    const found: PublicCompany[] = [];
    if (query.kinds.includes('mc')) { const c = await companiesStore.byMc(n); if (c) found.push(c); }
    if (query.kinds.includes('dot')) {
      const mc = await companiesStore.mcOfDot(n);
      const c = mc != null && !found.some((f) => f.mc === mc) ? await companiesStore.byMc(mc) : null;
      if (c) found.push(c);
    }
    if (!found.length) return null;
    const authority = await this.carriers.authorities(found.map((c) => c.mc), 'any').catch(() => new Map());
    return {
      query: query.value, kinds: query.kinds, truncated: false, limited: true,
      profiles: found.map((c) => ({
        mc: c.mc, mcNumbers: [c.mc], dot: String(c.dot), legalName: c.name, dbaName: c.dba, phone: '', cellPhone: '', fax: '', email: '',
        usdotStatus: 'A', entityTypes: c.kinds.replace(/,/g, ';'), operation: OPERATION[c.operation] ?? c.operation, state: c.state,
        powerUnits: c.powerUnits, trucks: null, drivers: c.drivers, cdlDrivers: null, addedOn: c.addedOn, officers: [],
        physicalAddress: [c.city, c.state].filter(Boolean).join(', '), mailingAddress: '', mcs150Date: c.mcs150On, mileage: null, mileageYear: '',
        safetyRating: '', safetyRatingDate: null, hazmat: false, cargo: c.cargo, authority: authority.get(c.mc) ?? null,
      })),
    };
  }

  private async build(query: ParsedQuery, census: Row[]): Promise<LookupResult> {
    const records = census.slice(0, MAX_PROFILES);
    const searchedMc = query.kinds.includes('mc') ? parseInt(query.value, 10) : null;

    const profiles: Omit<CarrierProfile, 'authority'>[] = records.map((rec) => {
      const mcNumbers = mcDockets(rec);
      const mc = searchedMc != null && mcNumbers.includes(searchedMc) ? searchedMc : (mcNumbers[0] ?? null);
      return { ...censusCompany(rec), mc, mcNumbers };
    });
    const mcs = profiles.map((p) => p.mc).filter((mc): mc is number => mc != null);
    const authority = mcs.length ? await this.carriers.authorities(mcs, 'any') : new Map();

    return {
      query: query.value,
      kinds: query.kinds,
      truncated: census.length > MAX_PROFILES,
      profiles: profiles.map((p) => ({ ...p, authority: (p.mc != null && authority.get(p.mc)) || null })),
    };
  }
}

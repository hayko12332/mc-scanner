import { describe, expect, it } from 'vitest';
import { LeadsDigestService } from './leads-digest.service.js';
import type { Carrier } from '../fmcsa/fmcsa.types.js';

const carrier = (over: Partial<Carrier>): Carrier => ({
  mc: 1234567, dot: '9999999', legalName: 'ACME TRANSPORT LLC', dbaName: '', phone: '', cellPhone: '', fax: '', email: '',
  usdotStatus: 'A', entityTypes: 'C', operation: '', state: 'TX', powerUnits: 1, trucks: 1, drivers: 1, cdlDrivers: 1,
  addedOn: null, officers: [], physicalAddress: '', mailingAddress: '', mcs150Date: null, mileage: null, mileageYear: '',
  safetyRating: '', safetyRatingDate: null, hazmat: false, cargo: [], authority: {} as Carrier['authority'], grantedOn: null,
  ...over,
});

describe('LeadsDigestService.content', () => {
  const svc = new LeadsDigestService({} as never);

  it('summarises the count, pluralises, and lists up to five carriers with their state', () => {
    const carriers = [
      carrier({ legalName: 'ACME TRANSPORT LLC', state: 'TX' }),
      carrier({ legalName: 'BLUE SKY FREIGHT', dbaName: 'Blue Sky', state: 'CA' }),
      carrier({ legalName: 'C D E HAULERS', state: '' }),
      carrier({ legalName: '4', state: 'FL' }),
      carrier({ legalName: '5', state: 'GA' }),
      carrier({ legalName: 'SIXTH DROPPED', state: 'NV' }),
    ];
    const { subject, text, htmlBody } = svc.content(carriers, '2026-12-02');
    expect(subject).toBe('6 new motor carriers got authority (December 2) — HaulPanel');
    expect(text).toContain('6 new motor carriers were granted FMCSA operating authority on December 2');
    expect(text).toContain('• ACME TRANSPORT LLC, TX');
    expect(text).toContain('• Blue Sky, CA'); // DBA preferred over legal name
    expect(text).toContain('• C D E HAULERS'); // no state → no trailing comma
    expect(text).not.toContain('SIXTH DROPPED'); // only the first five
    expect(htmlBody).toContain('<li>ACME TRANSPORT LLC, TX</li>');
  });

  it('uses the singular for a single carrier and escapes HTML in names', () => {
    const { subject, htmlBody } = svc.content([carrier({ legalName: 'A & B <Trucking>', state: 'OH' })], '2026-12-01');
    expect(subject).toBe('1 new motor carrier got authority (December 1) — HaulPanel');
    expect(htmlBody).toContain('A &amp; B &lt;Trucking&gt;, OH');
  });
});
